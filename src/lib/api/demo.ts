"use client";
// DEMO MODE — a local, in-browser implementation of the API seeded with
// fictional data. Nothing here touches Supabase or real accounts. Every demo
// profile has is_demo = true and the UI shows a persistent DEMO banner.

import { addDays, ageOn, detectTimeZone, todayInTz, zonedToIso } from "../dates";
import { PERK_KEYS, STUDY_TARGET, bonusFor, evaluateDay, isCardio, isLift, workoutChecks } from "../challenge";
import { wheelSpinDay, weekStanding } from "../wheel";
import { dayXp } from "../points";
import { generateSplit } from "../coach";
import { blobToDataUrl, compressImage } from "../image";
import { uid } from "../utils";
import type {
  Api,
  AppNotification,
  Challenge,
  Chirp,
  Split,
  Comment,
  DailyLog,
  DayStat,
  Group,
  Journal,
  NutritionEntry,
  Photo,
  Profile,
  Reaction,
  RushPass,
  Settings,
  Task,
  Workout,
  PostKind,
  Crown,
  CrownSpin,
} from "./types";

const KEY = "lockin-demo-db-v10";
export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

interface RawPost {
  id: string;
  group_id: string;
  user_id: string;
  kind: PostKind;
  body: string;
  media_path: string | null;
  photo_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

interface DemoDB {
  version: 1;
  seededOn: string;
  profiles: Profile[];
  settings: Settings;
  challenges: Challenge[];
  group: Group | null;
  members: { user_id: string; role: "admin" | "member"; joined_at: string }[];
  tasks: Task[];
  logs: DailyLog[];
  friendStats: DayStat[];
  workouts: Workout[];
  nutrition: NutritionEntry[];
  journals: Journal[];
  photos: Photo[];
  media: Record<string, string>;
  rush: RushPass[];
  posts: RawPost[];
  comments: Omit<Comment, "author">[];
  reactions: { post_id: string; user_id: string; emoji: Reaction }[];
  notifications: AppNotification[];
  chirps: Chirp[];
  split: Split | null;
  /** friends' crown finish times (seconds after local midnight) */
  trio: { user_id: string; log_date: string; local_sec: number }[];
  spins: CrownSpin[];
}

// deterministic PRNG so the demo looks the same on every load
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function demoPhoto(day: number, hue: number, pose: "relaxed" | "flexed" = "relaxed") {
  // the silhouette leans out a little over the challenge so the transformation slider has something to show
  const k = Math.max(0.68, 1 - day * 0.013);
  const v = Math.min(1.25, 1 + day * 0.01);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue},25%,22%)"/><stop offset="1" stop-color="hsl(${hue},20%,8%)"/></linearGradient></defs>
<rect width="600" height="800" fill="url(#g)"/>
<circle cx="300" cy="230" r="80" fill="hsl(${hue},10%,32%)"/>
<path d="M${300 - 150 * k} 760 C${300 - 140 * k} 520 ${300 - 110 * v} 360 300 360 C${300 + 110 * v} 360 ${300 + 140 * k} 520 ${300 + 150 * k} 760 Z" fill="hsl(${hue},10%,30%)"/>
<text x="40" y="70" font-family="Arial Black,Arial" font-weight="900" font-size="44" fill="#2CF58B">DAY ${day}</text>
${pose === "flexed" ? `<path d="M${300 - 120 * v} 400 L${300 - 230 * v} 330 L${300 - 210 * v} 220" stroke="hsl(${hue},10%,30%)" stroke-width="46" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M${300 + 120 * v} 400 L${300 + 230 * v} 330 L${300 + 210 * v} 220" stroke="hsl(${hue},10%,30%)" stroke-width="46" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` : ""}
<text x="40" y="110" font-family="Arial" font-size="22" fill="#9a9a9a">DEMO PHOTO · ${pose.toUpperCase()}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function demoLift(i: number): Workout["exercises"] {
  const bump = Math.floor(i / 4) * 5; // progressive overload
  const days = [
    [["Barbell bench press", 4, 8, 185], ["Incline dumbbell press", 3, 10, 60], ["Cable fly", 3, 12, 40]],
    [["Back squat", 5, 5, 245], ["Romanian deadlift", 3, 8, 185], ["Walking lunges", 3, 12, 40]],
    [["Pull-ups", 4, 8, 0], ["Barbell row", 4, 8, 155], ["Hammer curl", 3, 12, 35]],
  ] as const;
  return days[i % 3]!.map(([name, sets, reps, w]) => ({ name, sets, reps, weight: w ? w + bump : 0 }));
}

const FRIENDS: { id: string; username: string; name: string; p: number }[] = [
  { id: "00000000-0000-4000-8000-000000000002", username: "jake_m", name: "Jake Morrison", p: 0.95 },
  { id: "00000000-0000-4000-8000-000000000003", username: "mayachen", name: "Maya Chen", p: 0.9 },
  { id: "00000000-0000-4000-8000-000000000004", username: "tbrooks", name: "Tyler Brooks", p: 0.7 },
  { id: "00000000-0000-4000-8000-000000000005", username: "sofi.r", name: "Sofia Ramirez", p: 0.82 },
  { id: "00000000-0000-4000-8000-000000000006", username: "epark", name: "Ethan Park", p: 0.6 },
];

function emptyLog(userId: string, date: string): DailyLog {
  return {
    user_id: userId,
    log_date: date,
    diet_ok: false,
    water_oz: 0,
    pages_read: 0,
    study_min: 0,
    jo_count: 0,
    trio_local_sec: null,
    sleep_hours: null,
    creatine: false,
    bed_made: false,
    no_social_am: false,
    clean_ok: false,
    proofs: {},
    weight: null,
    custom: {},
    status: "normal",
    excuse_note: null,
    rush_used: false,
    protein_g: 0,
    workout_count: 0,
    workout_minutes: 0,
    has_photo: false,
    has_journal: false,
    tasks_done: 0,
    tasks_total: 14,
    completion: 0,
    core_complete: false,
    updated_at: new Date().toISOString(),
  };
}

/** Same rule as the server's crown_leaders: earliest local finish per day. */
function demoCrowns(db: DemoDB): Crown[] {
  const today = todayInTz(db.settings.timezone);
  const all = [
    ...(db.trio ?? []).filter((t) => db.members.some((m) => m.user_id === t.user_id)),
    ...db.logs.filter((l) => l.trio_local_sec != null && l.status === "normal").map((l) => ({ user_id: DEMO_USER_ID, log_date: l.log_date, local_sec: l.trio_local_sec! })),
  ];
  const byDate = new Map<string, typeof all>();
  for (const t of all) byDate.set(t.log_date, [...(byDate.get(t.log_date) ?? []), t]);
  return [...byDate]
    .map(([date, list]) => {
      const lead = [...list].sort((a, b) => a.local_sec - b.local_sec)[0]!;
      // in the demo everyone shares a zone; today stays "leading" until the whole squad has finished
      const final = date < today || list.length >= db.members.length;
      return { log_date: date, user_id: lead.user_id, local_sec: lead.local_sec, final };
    })
    .sort((a, b) => a.log_date.localeCompare(b.log_date));
}

function recompute(db: DemoDB, date: string) {
  let log = db.logs.find((l) => l.log_date === date);
  if (!log) {
    log = emptyLog(DEMO_USER_ID, date);
    db.logs.push(log);
  }
  const workouts = db.workouts.filter((w) => w.log_date === date);
  const protein = db.nutrition.filter((n) => n.log_date === date).reduce((a, n) => a + n.protein_g, 0);
  const journal = db.journals.find((j) => j.log_date === date);
  const hasJournal = !!journal && (journal.body.trim().length > 0 || Object.keys(journal.prompts).length > 0);
  const hasPhoto = db.photos.some((p) => p.log_date === date);
  const perks = (db.spins ?? []).filter((x) => x.applies_on === date && x.target_id === DEMO_USER_ID).map((x) => x.perk);
  const ev = evaluateDay({ log, workouts, protein, hasPhoto, hasJournal, settings: db.settings, group: db.group, tasks: db.tasks, bonus: bonusFor(perks), skip: [...(db.challenges.find((c) => c.user_id === DEMO_USER_ID)?.skip_tasks ?? []), ...(db.group?.skip_tasks ?? [])], allRequired: !!db.group?.flex });
  Object.assign(log, {
    protein_g: protein,
    workout_count: workouts.length,
    workout_minutes: workouts.reduce((a, w) => a + w.duration_min, 0),
    has_photo: hasPhoto,
    has_journal: hasJournal,
    tasks_done: ev.done,
    tasks_total: ev.total,
    completion: ev.completion,
    core_complete: ev.coreComplete,
    updated_at: new Date().toISOString(),
  });
  // crown timing, same rule as the server: when the lift and cardio were finished
  // (entered start time + duration), once the hour of work is logged too
  const bonus = bonusFor(perks);
  const w = workoutChecks(workouts, bonus);
  const trio = w.lift && w.cardio && log.study_min >= STUDY_TARGET + bonus.study;
  if (!trio) log.trio_local_sec = null;
  else {
    const end = (ok: (x: Workout) => boolean) => Math.min(...workouts.filter(ok).map((x) => new Date(x.started_at).getTime() + x.duration_min * 60000));
    const finish = Math.max(end((x) => isLift(x.type) && x.duration_min >= w.liftMin), end((x) => isCardio(x.type) && x.duration_min >= w.cardioMin));
    log.trio_local_sec = Math.max(0, Math.floor((finish - new Date(zonedToIso(date, "00:00", db.settings.timezone)).getTime()) / 1000));
  }
  return log;
}

const DEMO_PROOF = `${DEMO_USER_ID}/proof-demo.svg`;
const DEMO_PROOF_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#1b1b1b"/><rect x="80" y="380" width="440" height="220" rx="24" fill="#2a2f3a"/><rect x="80" y="320" width="440" height="90" rx="20" fill="#e7e5e4"/><rect x="110" y="300" width="150" height="60" rx="18" fill="#f5f5f4"/><rect x="340" y="300" width="150" height="60" rx="18" fill="#f5f5f4"/><text x="300" y="700" fill="#8f8f8f" font-family="sans-serif" font-size="28" text-anchor="middle">DEMO PROOF PHOTO</text></svg>',
  );

function seed(): DemoDB {
  const tz = detectTimeZone();
  const today = todayInTz(tz);
  const start = addDays(today, -23);
  const r = rng(80);
  const me: Profile = { id: DEMO_USER_ID, username: "demo_athlete", display_name: "Demo Athlete", avatar_url: null, is_demo: true };
  const profiles: Profile[] = [me, ...FRIENDS.map((f) => ({ id: f.id, username: f.username, display_name: f.name, avatar_url: null, is_demo: true }))];
  const group: Group = {
    id: "00000000-0000-4000-8000-0000000000aa",
    name: "Dorm 4B Lock-In",
    avatar_url: null,
    invite_code: "DEMO8080",
    admin_id: DEMO_USER_ID,
    start_date: start,
    rush_dates: [addDays(start, 6), addDays(start, 20), addDays(start, 34), addDays(start, 48), addDays(start, 62)],
    disabled_tasks: [],
    chirp_code: "CHIRP808",
    chirps_enabled: true,
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  };
  const settings: Settings = {
    user_id: DEMO_USER_ID,
    timezone: tz,
    birthdate: "2003-04-12",
    start_weight: 182,
    fitness_goals: "Get to 12% body fat and run a sub-25 5K.",
    protein_target: 185,
    water_target_oz: 128,
    sleep_target: 8,
    pages_target: 10,
    creatine_enabled: true,
    notification_prefs: {},
    active_group_id: group.id,
    onboarded: true,
  };
  const db: DemoDB = {
    version: 1,
    seededOn: today,
    profiles,
    settings,
    challenges: [{ id: uid(), user_id: DEMO_USER_ID, group_id: group.id, start_date: start, end_date: addDays(start, 74) }, ...FRIENDS.map((f) => ({ id: uid(), user_id: f.id, group_id: group.id, start_date: start, end_date: addDays(start, 74) }))],
    group,
    members: [
      { user_id: DEMO_USER_ID, role: "admin", joined_at: group.created_at },
      ...FRIENDS.map((f, i) => ({ user_id: f.id, role: "member" as const, joined_at: new Date(Date.now() - (29 - i) * 86400000).toISOString() })),
    ],
    tasks: [],
    logs: [],
    friendStats: [],
    trio: [],
    spins: [],
    workouts: [],
    nutrition: [],
    journals: [],
    photos: [],
    media: { [DEMO_PROOF]: DEMO_PROOF_SVG },
    rush: [{ id: uid(), rush_date: addDays(start, 6), used_at: new Date().toISOString() }],
    posts: [],
    comments: [],
    reactions: [],
    notifications: [],
    chirps: [],
    split: {
      user_id: DEMO_USER_ID,
      ...generateSplit({ style: "ppl", goal: "muscle", level: "intermediate", equipment: "gym", minutes: 60, focus: ["chest"] }),
      goal: "muscle",
      started_on: addDays(today, -2),
      updated_at: new Date().toISOString(),
    },
  };

  const types: Workout["type"][] = ["lifting", "calisthenics", "lifting", "lifting", "lifting", "calisthenics", "lifting"];
  const outdoorTypes: Workout["type"][] = ["running", "cardio", "cycling", "running", "swimming"];
  for (let i = 0; i <= 23; i++) {
    const date = addDays(start, i);
    const isToday = date === today;
    const miss = i === 9 || i === 15; // two partial days
    const excused = i === 12;
    const log = emptyLog(DEMO_USER_ID, date);
    db.logs.push(log);
    if (excused) {
      log.status = "excused";
      log.excuse_note = "Fever — doctor said rest. Did light mobility only.";
      continue;
    }
    // morning cardio
    db.workouts.push({
      id: uid(), user_id: DEMO_USER_ID, log_date: date, type: outdoorTypes[i % outdoorTypes.length]!, duration_min: 45 + Math.floor(r() * 15), outdoor: true,
      started_at: zonedToIso(date, "06:45", tz), modified: false, notes: i % 4 === 0 ? "Cold one. Felt great after." : null, photo_path: null, exercises: [], created_at: new Date().toISOString(),
    });
    if (!isToday && !(miss && i === 15)) {
      db.workouts.push({
        id: uid(), user_id: DEMO_USER_ID, log_date: date, type: types[i % types.length]!, duration_min: 50 + Math.floor(r() * 30), outdoor: false,
        started_at: zonedToIso(date, "16:30", tz), modified: false, notes: null, photo_path: null, created_at: new Date().toISOString(),
        exercises: types[i % types.length] === "lifting" ? demoLift(i) : [],
      });
    }
    const meals: [string, number][] = isToday
      ? [["Eggs + Greek yogurt", 42], ["Protein shake", 40]]
      : [["Eggs + Greek yogurt", 42], ["Chicken & rice", 55], ["Protein shake", 40], ["Steak + potatoes", 52]];
    for (const [label, g] of meals) db.nutrition.push({ id: uid(), log_date: date, label, protein_g: g, created_at: new Date().toISOString() });
    Object.assign(log, {
      diet_ok: !(miss && i === 9),
      water_oz: isToday ? 48 : 128 + Math.floor(r() * 3) * 8,
      pages_read: isToday ? 0 : 10 + Math.floor(r() * 15),
      study_min: isToday ? 25 : 60 + Math.floor(r() * 5) * 15,
      sleep_hours: isToday ? 7.5 : Math.round((6.5 + r() * 2) * 2) / 2,
      creatine: true,
      bed_made: true,
      no_social_am: r() > 0.1 || isToday,
      clean_ok: !isToday,
      proofs: isToday ? {} : { bed: DEMO_PROOF, reading: DEMO_PROOF },
      weight: i % 3 === 0 ? Math.round((182 - i * 0.28 + (r() - 0.5) * 1.2) * 10) / 10 : null,
      rush_used: date === addDays(start, 6),
    });
    if (!isToday) {
      db.journals.push({
        log_date: date,
        prompts: { accomplished: "Hit both sessions and all my water.", grateful: "My squad keeping me honest." },
        body: i % 2 ? "Locked in. Tomorrow: earlier bedtime." : "Tough lift but finished strong.",
        discipline: 7 + Math.floor(r() * 4),
      });
      if (i !== 9) {
        const pid = uid();
        const path = `${DEMO_USER_ID}/${date}-${pid}.svg`;
        db.media[path] = demoPhoto(i + 1, 140 + i * 3);
        db.photos.push({ id: pid, user_id: DEMO_USER_ID, log_date: date, storage_path: path, shared: false, pose: "relaxed", created_at: new Date(Date.now() - 3600000).toISOString() });
        if (i % 4 === 0) {
          // some days also get a flexing shot, so the pose picker has something to sort
          const fid = uid();
          const fpath = `${DEMO_USER_ID}/${date}-${fid}.svg`;
          db.media[fpath] = demoPhoto(i + 1, 140 + i * 3, "flexed");
          db.photos.push({ id: fid, user_id: DEMO_USER_ID, log_date: date, storage_path: fpath, shared: false, pose: "flexed", created_at: new Date().toISOString() });
        }
      }
    }
    recompute(db, date);
  }

  // Friends' aggregate stats (what the leaderboard RPC returns)
  FRIENDS.forEach((f, fi) => {
    const fr = rng(100 + fi);
    for (let i = 0; i <= 23; i++) {
      const date = addDays(start, i);
      const isToday = date === today;
      const done = !isToday && fr() < f.p;
      const completion = isToday ? Math.round(30 + fr() * 60) : done ? 100 : Math.round(45 + fr() * 45);
      db.friendStats.push({
        user_id: f.id,
        log_date: date,
        completion,
        core_complete: done || (isToday && fi === 0),
        excused: false,
        workouts: done ? 2 : fr() > 0.5 ? 2 : 1,
        workout_minutes: done ? 100 + Math.floor(fr() * 40) : 50,
        pages: done ? 10 + Math.floor(fr() * 20) : Math.floor(fr() * 10),
        jo: fr() < 0.2 ? 1 : 0,
      });
      // when they finished lift + cardio + work that day
      if (done || (isToday && fi === 0)) db.trio.push({ user_id: f.id, log_date: date, local_sec: Math.round((5.5 + fr() * 9) * 3600) });
    }
  });

  // the demo athlete's past crown finish times
  const cr = rng(777);
  for (const l of db.logs) if (l.log_date < today && l.core_complete) l.trio_local_sec = Math.round((6 + cr() * 8) * 3600);

  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
  const post = (user: string, kind: PostKind, body: string, h: number, meta: Record<string, unknown> = {}): string => {
    const id = uid();
    db.posts.push({ id, group_id: group.id, user_id: user, kind, body, media_path: null, photo_id: null, meta, created_at: hoursAgo(h) });
    return id;
  };
  const [jake, maya, tyler, sofia, ethan] = FRIENDS.map((f) => f.id) as [string, string, string, string, string];
  const p1 = post(jake, "workout", "6am outdoor 5 miles in the rain. Workout #1 ✅", 3, { type: "running", duration: 52, outdoor: true });
  const p2 = post(maya, "day_complete", "Day 23 locked in. Every box checked.", 14, { day: 23 });
  const p3 = post(tyler, "motivation", "Almost skipped my second workout. Then I remembered we're doing this together. Got it done.", 20);
  const p4 = post(sofia, "meal", "Steak, sweet potato, broccoli. 62g protein. Animal-based doesn't have to be boring.", 26);
  // friends who chose to share a progress photo
  for (const [fid, day, hue, caption, h] of [
    [jake, 22, 200, "3 weeks in. Abs are starting to show up 👀", 8],
    [sofia, 21, 330, "Day 21 vs day 1 — slow and steady.", 30],
  ] as const) {
    const pid = uid();
    const path = `${fid}/shared-${pid}.svg`;
    db.media[path] = demoPhoto(day, hue);
    db.photos.push({ id: pid, user_id: fid, log_date: addDays(start, day - 1), storage_path: path, shared: true, created_at: hoursAgo(h) });
    db.posts.push({ id: uid(), group_id: group.id, user_id: fid, kind: "photo", body: caption, media_path: null, photo_id: pid, meta: { day }, created_at: hoursAgo(h) });
  }
  post(ethan, "milestone", "3 weeks without soda. Didn't think I could do it.", 40);
  post(DEMO_USER_ID, "achievement", "New PR on bench — 225 x 3 💪", 50);
  const react = (pid: string, users: string[], emoji: Reaction) => users.forEach((u) => db.reactions.push({ post_id: pid, user_id: u, emoji }));
  react(p1, [maya, tyler, DEMO_USER_ID], "🔥");
  react(p2, [jake, sofia, ethan], "💯");
  react(p3, [jake, maya, sofia, DEMO_USER_ID], "💪");
  react(p4, [maya], "🙌");
  db.comments.push(
    { id: uid(), post_id: p1, user_id: tyler, body: "Rain runs hit different. Respect.", created_at: hoursAgo(2.5) },
    { id: uid(), post_id: p3, user_id: maya, body: "That's the whole point. Proud of you 🙌", created_at: hoursAgo(19) },
  );
  // fictional roasts from friends who aren't doing the challenge
  for (const [author, body, target, h] of [
    ["Big Steve (roommate)", "Bro ate a whole sleeve of Oreos at 2am last week and now he's 'animal-based' 💀", DEMO_USER_ID, 1.5],
    ["Aunt Linda", "I give this group until day 30. Prove me wrong.", null, 6],
    ["Marcus", "Jake ran in the rain for content. Admit it.", jake, 9],
    ["Priya", "Tyler reading 10 pages a day is the biggest plot twist of 2026", tyler, 22],
  ] as [string, string, string | null, number][]) {
    db.chirps.push({ id: uid(), group_id: group.id, target_id: target, author_name: author, body, created_at: hoursAgo(h) });
  }
  db.notifications.push(
    { id: uid(), kind: "chirp", title: "Big Steve (roommate) chirped you 🐦", body: "Bro ate a whole sleeve of Oreos at 2am…", link: "/feed?tab=chirps", read: false, created_at: hoursAgo(1.5) },
    { id: uid(), kind: "milestone", title: "Maya Chen hit 21 locked-in days", body: "Send some encouragement.", link: "/feed", read: false, created_at: hoursAgo(14) },
    { id: uid(), kind: "reaction", title: "Jake Morrison reacted 🔥", body: "to your post", link: "/feed", read: false, created_at: hoursAgo(30) },
    { id: uid(), kind: "comment", title: "Sofia Ramirez commented", body: "Big lift! What's next, 245?", link: "/feed", read: true, created_at: hoursAgo(48) },
  );
  return db;
}

function load(): DemoDB {
  const raw = typeof window !== "undefined" ? localStorage.getItem(KEY) : null;
  if (raw) {
    try {
      const db = JSON.parse(raw) as DemoDB;
      if (db.version === 1) {
        // older saved demos predate chirps
        db.chirps ??= [];
        db.split ??= null;
        if (db.group) {
          db.group.chirp_code ??= "CHIRP808";
          db.group.chirps_enabled ??= true;
        }
        return db;
      }
    } catch {
      /* reseed */
    }
  }
  const db = seed();
  save(db);
  return db;
}

function save(db: DemoDB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw new Error("Demo storage is full — reset the demo from the Me tab.");
  }
}

export function resetDemo() {
  localStorage.removeItem(KEY);
}

const tick = () => new Promise((r) => setTimeout(r, 60));

export function createDemoApi(): Api {
  let db = load();
  const mutate = async <T,>(fn: (d: DemoDB) => T): Promise<T> => {
    await tick();
    const out = fn(db);
    save(db);
    return out;
  };
  const read = async <T,>(fn: (d: DemoDB) => T): Promise<T> => {
    await tick();
    return structuredClone(fn(db));
  };
  const today = () => todayInTz(db.settings.timezone);
  const myChallenge = () => db.challenges.find((c) => c.user_id === DEMO_USER_ID) ?? null;
  const assertDate = (date: string) => {
    const c = myChallenge();
    if (!c) throw new Error("Join a challenge before logging");
    if (date < c.start_date || date > c.end_date) throw new Error(`Date ${date} is outside your 75-day challenge`);
    if (date > today()) throw new Error("You cannot log future days");
  };
  const profile = (id: string) => db.profiles.find((p) => p.id === id)!;

  return {
    mode: "demo",
    async getSession() {
      return { userId: DEMO_USER_ID, email: "demo@80hard.app" };
    },
    async signUp() {
      return { needsConfirmation: false };
    },
    async signIn() {},
    async resetPassword() {},
    async signOut() {},

    getMe: () =>
      read((d) => ({
        profile: profile(DEMO_USER_ID),
        settings: d.settings,
        challenge: myChallenge(),
        group: d.group,
        tasks: d.tasks,
        groups: d.group ? [d.group] : [],
        extraTasks: [],
        home: { group: d.group, tasks: d.tasks },
      })),
    setActiveGroup: (groupId) =>
      mutate((d) => {
        d.settings.active_group_id = groupId;
      }),
    updateProfile: (patch) => mutate((d) => void Object.assign(d.profiles.find((p) => p.id === DEMO_USER_ID)!, patch)),
    usernameAvailable: async (name) => !db.profiles.some((p) => p.username === name.toLowerCase() && p.id !== DEMO_USER_ID),
    updateSettings: (patch) => mutate((d) => void Object.assign(d.settings, patch)),
    updateChallengeStart: (date) =>
      mutate((d) => {
        const c = d.challenges.find((x) => x.user_id === DEMO_USER_ID);
        if (c) Object.assign(c, { start_date: date, end_date: addDays(date, 74) });
      }),
    updatePlan: (skip) =>
      mutate((d) => {
        const c = d.challenges.find((x) => x.user_id === DEMO_USER_ID);
        if (!c) return;
        const today = todayInTz(d.settings.timezone ?? detectTimeZone());
        if (d.settings.onboarded && c.start_date <= today && JSON.stringify(c.skip_tasks ?? []) !== JSON.stringify(skip)) {
          throw new Error("Your plan is locked — your challenge has already started");
        }
        c.skip_tasks = [...skip];
        recompute(d, today);
      }),
    async uploadAvatar(file) {
      return blobToDataUrl(await compressImage(file, 256, 0.8));
    },

    createGroup: (input) =>
      mutate((d) => {
        const g: Group = {
          id: uid(), name: input.name, avatar_url: null, invite_code: "DEMO" + Math.floor(1000 + Math.random() * 8999), admin_id: DEMO_USER_ID,
          start_date: input.start_date, rush_dates: input.rush_dates ?? [], disabled_tasks: input.disabled_tasks ?? [],
          chirp_code: "CHIRP" + Math.floor(100 + Math.random() * 899), chirps_enabled: true, created_at: new Date().toISOString(),
        };
        d.group = g;
        d.members = [{ user_id: DEMO_USER_ID, role: "admin", joined_at: g.created_at }];
        d.settings.active_group_id = g.id;
        return g;
      }),
    previewGroup: async (code) =>
      db.group && code.toUpperCase() === db.group.invite_code
        ? { id: db.group.id, name: db.group.name, avatar_url: db.group.avatar_url, start_date: db.group.start_date, member_count: db.members.length }
        : null,
    async joinGroup(code) {
      if (!db.group || code.toUpperCase() !== db.group.invite_code) throw new Error("Invite code not found (demo code: DEMO8080)");
      return db.group.id;
    },
    updateGroup: (_id, patch) => mutate((d) => void (d.group && Object.assign(d.group, patch))),
    async uploadGroupAvatar(_gid, file) {
      return blobToDataUrl(await compressImage(file, 256, 0.8));
    },
    regenerateInvite: () =>
      mutate((d) => {
        const code = "DEMO" + Math.floor(1000 + Math.random() * 8999);
        if (d.group) d.group.invite_code = code;
        return code;
      }),
    getMembers: () =>
      read((d) =>
        d.members.map((m) => ({ ...m, profile: profile(m.user_id), start_date: d.challenges.find((c) => c.user_id === m.user_id)?.start_date ?? null, skip_tasks: d.challenges.find((c) => c.user_id === m.user_id)?.skip_tasks ?? [] })),
      ),
    removeMember: (_g, userId) => mutate((d) => void (d.members = d.members.filter((m) => m.user_id !== userId))),
    transferAdmin: (_g, userId) =>
      mutate((d) => {
        if (!d.group) return;
        d.group.admin_id = userId;
        d.members.forEach((m) => (m.role = m.user_id === userId ? "admin" : "member"));
      }),
    leaveGroup: () =>
      mutate(() => {
        throw new Error("Leaving the group is disabled in demo mode");
      }),
    addTask: (groupId, label) =>
      mutate((d) => {
        if (d.group && !d.group.flex && d.group.start_date <= today()) throw new Error("The challenge has started — goals are locked");
        d.tasks.push({ id: uid(), group_id: groupId, label, sort: d.tasks.length });
      }),
    deleteTask: (id) => mutate((d) => void (d.tasks = d.tasks.filter((t) => t.id !== id))),
    groupPoints: () =>
      read((d) => [
        ...d.friendStats
          .filter((s) => d.members.some((m) => m.user_id === s.user_id))
          .map((s) => {
            const f = s.completion / 100;
            const lift = Math.round(s.workout_minutes * 0.6);
            const cardio = s.workout_minutes - lift;
            const work = Math.round(f * 45);
            const reading = s.pages * 2;
            const bed = f > 0.6 ? 25 : 0;
            const nutrition = Math.max(1, Math.round(f * 5)) * 10;
            const sleep = Math.round(f * 8) * 10;
            return { user_id: s.user_id, log_date: s.log_date, lift, cardio, work, reading, bed, nutrition, sleep, total: lift + cardio + work + reading + bed + nutrition + sleep };
          }),
        ...d.logs.map((l) => ({
          user_id: DEMO_USER_ID,
          log_date: l.log_date,
          ...dayXp({
            workouts: d.workouts.filter((w) => w.log_date === l.log_date),
            study_min: l.study_min,
            pages: l.pages_read,
            bedWithPhoto: l.bed_made && !!l.proofs?.bed,
            nutritionRating: l.nutrition_rating ?? null,
            sleepHours: l.sleep_hours,
            bedtime: l.bedtime,
            wake: l.wake_time,
          }),
        })),
      ]),
    groupDayStats: () =>
      read((d) => [
        ...d.friendStats.filter((s) => d.members.some((m) => m.user_id === s.user_id)),
        ...d.logs.map((l) => ({
          user_id: DEMO_USER_ID, log_date: l.log_date, completion: l.completion, core_complete: l.core_complete, excused: l.status === "excused",
          workouts: l.workout_count, workout_minutes: l.workout_minutes, pages: l.pages_read, jo: l.jo_count ?? 0,
        })),
      ]),

    getLog: (date) => read((d) => d.logs.find((l) => l.log_date === date) ?? null),
    getLogs: (from, to) => read((d) => d.logs.filter((l) => l.log_date >= from && l.log_date <= to).sort((a, b) => a.log_date.localeCompare(b.log_date))),
    saveLog: (date, patch) =>
      mutate((d) => {
        assertDate(date);
        let log = d.logs.find((l) => l.log_date === date);
        if (!log) {
          log = emptyLog(DEMO_USER_ID, date);
          d.logs.push(log);
        }
        Object.assign(log, patch);
        return structuredClone(recompute(d, date));
      }),
    getWorkouts: (from, to) => read((d) => d.workouts.filter((w) => w.log_date >= from && w.log_date <= to).sort((a, b) => a.started_at.localeCompare(b.started_at))),
    addWorkout: (input) =>
      mutate((d) => {
        assertDate(input.log_date);
        if (new Date(input.started_at).getTime() > Date.now() + 5 * 60000) throw new Error("Workout cannot start in the future");
        const w: Workout = { id: uid(), user_id: DEMO_USER_ID, notes: null, photo_path: null, exercises: [], created_at: new Date().toISOString(), ...input };
        d.workouts.push(w);
        recompute(d, input.log_date);
        return w;
      }),
    deleteWorkout: (id) =>
      mutate((d) => {
        const w = d.workouts.find((x) => x.id === id);
        d.workouts = d.workouts.filter((x) => x.id !== id);
        if (w) recompute(d, w.log_date);
      }),
    getNutrition: (date) => read((d) => d.nutrition.filter((n) => n.log_date === date)),
    addNutrition: (date, label, protein) =>
      mutate((d) => {
        assertDate(date);
        if (protein < 1 || protein > 300) throw new Error("Protein must be between 1 and 300 g");
        d.nutrition.push({ id: uid(), log_date: date, label, protein_g: protein, created_at: new Date().toISOString() });
        recompute(d, date);
      }),
    deleteNutrition: (id) =>
      mutate((d) => {
        const n = d.nutrition.find((x) => x.id === id);
        d.nutrition = d.nutrition.filter((x) => x.id !== id);
        if (n) recompute(d, n.log_date);
      }),
    getJournal: (date) => read((d) => d.journals.find((j) => j.log_date === date) ?? null),
    saveJournal: (entry) =>
      mutate((d) => {
        assertDate(entry.log_date);
        d.journals = [...d.journals.filter((j) => j.log_date !== entry.log_date), entry];
        recompute(d, entry.log_date);
      }),

    listPhotos: () => read((d) => d.photos.filter((p) => p.user_id === DEMO_USER_ID).sort((a, b) => a.log_date.localeCompare(b.log_date))),
    async uploadPhoto(date, file) {
      assertDate(date);
      const dataUrl = await blobToDataUrl(await compressImage(file, 700, 0.7));
      return mutate((d) => {
        const id = uid();
        const path = `${DEMO_USER_ID}/${date}-${id}.jpg`;
        d.media[path] = dataUrl;
        const p: Photo = { id, user_id: DEMO_USER_ID, log_date: date, storage_path: path, shared: false, created_at: new Date().toISOString() };
        d.photos.push(p);
        recompute(d, date);
        return p;
      });
    },
    deletePhoto: (photo) =>
      mutate((d) => {
        d.photos = d.photos.filter((p) => p.id !== photo.id);
        delete d.media[photo.storage_path];
        recompute(d, photo.log_date);
      }),
    setPhotoShared: (id, shared) => mutate((d) => void Object.assign(d.photos.find((p) => p.id === id) ?? {}, { shared })),
    setPhotoPose: (id, pose) => mutate((d) => void Object.assign(d.photos.find((p) => p.id === id) ?? {}, { pose })),
    photoUrls: async (paths) => Object.fromEntries(paths.filter((p) => db.media[p]).map((p) => [p, db.media[p]!])),
    async uploadMedia(file) {
      const dataUrl = await blobToDataUrl(await compressImage(file, 900, 0.7));
      return mutate((d) => {
        const path = `${DEMO_USER_ID}/${uid()}.jpg`;
        d.media[path] = dataUrl;
        return path;
      });
    },
    mediaUrls: async (paths) => Object.fromEntries(paths.filter((p) => db.media[p]).map((p) => [p, db.media[p]!])),

    getRushPasses: () => read((d) => d.rush),
    useRushPass: (date) =>
      mutate((d) => {
        const s = d.settings;
        if (!s.birthdate || ageOn(s.birthdate, today()) < 21) throw new Error("Rush passes are only available to members of legal drinking age (21+)");
        if (!d.group?.rush_dates.includes(date)) throw new Error("Passes can only be used on designated rush dates");
        if (date > today()) throw new Error("You can only activate a pass on the rush date itself");
        if (d.rush.length >= 5) throw new Error("All 5 rush passes have been used");
        if (d.rush.some((r) => r.rush_date === date)) throw new Error("You already used a pass on this date");
        assertDate(date);
        d.rush.push({ id: uid(), rush_date: date, used_at: new Date().toISOString() });
        let log = d.logs.find((l) => l.log_date === date);
        if (!log) {
          log = emptyLog(DEMO_USER_ID, date);
          d.logs.push(log);
        }
        log.rush_used = true;
        recompute(d, date);
      }),

    getFeed: (_gid, before, limit = 30) =>
      read((d) =>
        d.posts
          .filter((p) => !before || p.created_at < before)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .slice(0, limit)
          .map((p) => ({
            ...p,
            photo_path: p.photo_id ? d.photos.find((x) => x.id === p.photo_id)?.storage_path ?? null : null,
            author: profile(p.user_id),
            reactions: d.reactions.filter((r) => r.post_id === p.id).map(({ emoji, user_id }) => ({ emoji, user_id })),
            comment_count: d.comments.filter((c) => c.post_id === p.id).length,
          })),
      ),
    createPost: (input) =>
      mutate((d) => {
        if (!input.body.trim() && !input.media_path && !input.photo_id) throw new Error("Write something first");
        d.posts.push({
          id: uid(), group_id: input.group_id, user_id: DEMO_USER_ID, kind: input.kind, body: input.body, media_path: input.media_path ?? null,
          photo_id: input.photo_id ?? null, meta: input.meta ?? {}, created_at: new Date().toISOString(),
        });
      }),
    async uploadProof(_date, key, file) {
      const dataUrl = await blobToDataUrl(await compressImage(file, 900, 0.7));
      return mutate((d) => {
        const path = `${DEMO_USER_ID}/proof-${key}-${uid()}.jpg`;
        d.media[path] = dataUrl;
        return path;
      });
    },
    getSplit: () => read((d) => d.split),
    saveSplit: (input) =>
      mutate((d) => {
        d.split = { user_id: DEMO_USER_ID, ...input, updated_at: new Date().toISOString() };
        return structuredClone(d.split);
      }),
    deleteSplit: () => mutate((d) => void (d.split = null)),
    getSpins: () => read((d) => [...(d.spins ?? [])]),
    getMySpins: (date) => read((d) => (d.spins ?? []).filter((s) => s.target_id === DEMO_USER_ID && s.applies_on === date)),
    getCrowns: () => read((d) => demoCrowns(d)),
    spinCrownWheel: (week) =>
      mutate((d) => {
        if (!d.group) throw new Error("Join a squad first");
        d.spins ??= [];
        const existing = d.spins.find((x) => x.week === week && x.user_id === DEMO_USER_ID);
        if (existing) return existing.perk;
        const today = todayInTz(d.settings.timezone);
        if (today < wheelSpinDay(d.group.start_date, week)) throw new Error(`The wheel opens on day ${7 * week}`);
        const st = weekStanding(demoCrowns(d), d.group.start_date, week);
        if (!st.settled) throw new Error("Still waiting for this week's last crown to lock in");
        if (!st.winners.includes(DEMO_USER_ID)) throw new Error("Only the person with the most crowns this week spins the wheel");
        const perk = PERK_KEYS[Math.floor(Math.random() * PERK_KEYS.length)]!;
        d.spins.push({ group_id: d.group.id, week, user_id: DEMO_USER_ID, perk, target_id: null, applies_on: null });
        return perk;
      }),
    giveCrownPerk: (week, targetId) =>
      mutate((d) => {
        const s = (d.spins ?? []).find((x) => x.week === week && x.user_id === DEMO_USER_ID);
        if (!s || !d.group) throw new Error("Spin the wheel first");
        if (s.target_id) throw new Error("You already handed this one out");
        if (targetId === DEMO_USER_ID) throw new Error("Pick someone else in the squad");
        if (!d.members.some((m) => m.user_id === targetId)) throw new Error("That person isn't in your squad");
        const today = todayInTz(d.settings.timezone);
        const next = addDays(d.group.start_date, 7 * week);
        const day = next > addDays(today, 1) ? next : addDays(today, 1);
        s.target_id = targetId;
        s.applies_on = day;
        return day;
      }),
    getChirps: (_gid, before, limit = 50) =>
      read((d) => d.chirps.filter((c) => !before || c.created_at < before).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit)),
    deleteChirp: (id) => mutate((d) => void (d.chirps = d.chirps.filter((c) => c.id !== id))),
    chirpPreview: async (code) => {
      const g = db.group;
      if (!g || code.toUpperCase() !== g.chirp_code) return null;
      const name = (id: string | null) => (id ? profile(id).display_name ?? null : null);
      return {
        name: g.name,
        avatar_url: g.avatar_url,
        enabled: g.chirps_enabled,
        members: db.members.map((m) => ({ id: m.user_id, display_name: profile(m.user_id).display_name ?? "Member", avatar_url: profile(m.user_id).avatar_url })),
        chirps: g.chirps_enabled
          ? [...db.chirps]
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .slice(0, 30)
              .map((c) => ({ id: c.id, author_name: c.author_name, body: c.body, target_name: name(c.target_id), created_at: c.created_at }))
          : [],
      };
    },
    postChirp: (code, name, body, targetId) =>
      mutate((d) => {
        if (!d.group || code.toUpperCase() !== d.group.chirp_code) throw new Error("Chirp link not found (demo code: CHIRP808)");
        if (!d.group.chirps_enabled) throw new Error("This squad has chirps turned off");
        const n = name.trim(), b = body.trim();
        if (n.length < 1 || n.length > 30) throw new Error("Name must be 1–30 characters");
        if (b.length < 1 || b.length > 280) throw new Error("Chirp must be 1–280 characters");
        d.chirps.push({ id: uid(), group_id: d.group.id, target_id: targetId, author_name: n, body: b, created_at: new Date().toISOString() });
        if (!targetId || targetId === DEMO_USER_ID) {
          d.notifications.unshift({ id: uid(), kind: "chirp", title: targetId ? `${n} chirped you 🐦` : `${n} chirped the squad 🐦`, body: b.slice(0, 140), link: "/feed?tab=chirps", read: false, created_at: new Date().toISOString() });
        }
      }),
    regenerateChirpCode: () =>
      mutate((d) => {
        const code = "CHIRP" + Math.floor(100 + Math.random() * 899);
        if (d.group) d.group.chirp_code = code;
        return code;
      }),
    deletePost: (id) => mutate((d) => void (d.posts = d.posts.filter((p) => p.id !== id))),
    setReaction: (postId, emoji, on) =>
      mutate((d) => {
        d.reactions = d.reactions.filter((r) => !(r.post_id === postId && r.user_id === DEMO_USER_ID && r.emoji === emoji));
        if (on) d.reactions.push({ post_id: postId, user_id: DEMO_USER_ID, emoji });
      }),
    getComments: (postId) => read((d) => d.comments.filter((c) => c.post_id === postId).map((c) => ({ ...c, author: profile(c.user_id) }))),
    addComment: (postId, body) =>
      mutate((d) => {
        if (!body.trim()) throw new Error("Comment is empty");
        d.comments.push({ id: uid(), post_id: postId, user_id: DEMO_USER_ID, body: body.trim().slice(0, 500), created_at: new Date().toISOString() });
      }),
    deleteComment: (id) => mutate((d) => void (d.comments = d.comments.filter((c) => c.id !== id))),

    getNotifications: () => read((d) => d.notifications.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))),
    markNotificationsRead: () => mutate((d) => d.notifications.forEach((n) => (n.read = true))),
    async savePushSubscription() {},

    exportData: () => read((d) => ({ exported_at: new Date().toISOString(), demo: true, ...d, media: Object.keys(d.media) })),
    async deleteAccount() {
      resetDemo();
      db = load();
    },
  };
}
