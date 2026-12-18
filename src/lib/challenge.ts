import { addDays, diffDays } from "./dates";
import type { DailyLog, DayStat, Group, LifestyleKey, Settings, Task, Workout, WorkoutType } from "./api/types";

export const CHALLENGE_DAYS = 75;
export const RUSH_PASSES = 5;
export const MIN_WORKOUT = 45;
export const STUDY_TARGET = 60;

/** Workout #1 must be a lift; workout #2 must be cardio. */
export const LIFT_TYPES: readonly WorkoutType[] = ["lifting", "calisthenics"];
export const CARDIO_TYPES: readonly WorkoutType[] = ["cardio", "running", "walking", "cycling", "swimming", "hockey", "surfing", "sports", "other"];
export const isLift = (t: WorkoutType) => LIFT_TYPES.includes(t);
export const isCardio = (t: WorkoutType) => CARDIO_TYPES.includes(t);

/** Crown wheel: the daily crown winner spins one of these and hands it to a squad member. Mirrors the SQL. */
export interface Bonus {
  lift: number;
  cardio: number;
  pages: number;
  water: number;
  study: number;
  protein: number;
}
export const NO_BONUS: Bonus = { lift: 0, cardio: 0, pages: 0, water: 0, study: 0, protein: 0 };

export const PERKS: Record<string, { label: string; short: string; emoji: string; color: string; bonus: Partial<Bonus> }> = {
  cardio5: { label: "+5 min cardio", short: "+5 cardio", emoji: "🏃", color: "#ff6b1a", bonus: { cardio: 5 } },
  gym10: { label: "+10 min lift", short: "+10 lift", emoji: "🏋️", color: "#2cf58b", bonus: { lift: 10 } },
  pages5: { label: "+5 pages", short: "+5 pages", emoji: "📖", color: "#a78bfa", bonus: { pages: 5 } },
  water16: { label: "+16 oz water", short: "+16 oz", emoji: "💧", color: "#60a5fa", bonus: { water: 16 } },
  cardio10: { label: "+10 min cardio", short: "+10 cardio", emoji: "🚴", color: "#ff8a3d", bonus: { cardio: 10 } },
  study15: { label: "+15 min work", short: "+15 work", emoji: "🧠", color: "#f472b6", bonus: { study: 15 } },
  gym5: { label: "+5 min lift", short: "+5 lift", emoji: "💪", color: "#34d399", bonus: { lift: 5 } },
  protein15: { label: "+15 g protein", short: "+15 g", emoji: "🥩", color: "#f87171", bonus: { protein: 15 } },
  cardio15: { label: "+15 min cardio", short: "+15 cardio", emoji: "🔥", color: "#fb923c", bonus: { cardio: 15 } },
  pages10: { label: "+10 pages", short: "+10 pages", emoji: "📚", color: "#8b5cf6", bonus: { pages: 10 } },
  water32: { label: "+32 oz water", short: "+32 oz", emoji: "🌊", color: "#3b82f6", bonus: { water: 32 } },
  gym15: { label: "+15 min lift", short: "+15 lift", emoji: "🦍", color: "#22c55e", bonus: { lift: 15 } },
  study30: { label: "+30 min work", short: "+30 work", emoji: "📝", color: "#ec4899", bonus: { study: 30 } },
  protein25: { label: "+25 g protein", short: "+25 g", emoji: "🍗", color: "#ef4444", bonus: { protein: 25 } },
};
export const PERK_KEYS = Object.keys(PERKS);

export function bonusFor(perks: string[]): Bonus {
  const b = { ...NO_BONUS };
  for (const p of perks) for (const [k, v] of Object.entries(PERKS[p]?.bonus ?? {})) b[k as keyof Bonus] += v ?? 0;
  return b;
}

export type TaskGroup = "core" | "lifestyle";
export type TaskInput = "toggle" | "auto" | "numeric";

export interface TaskStatus {
  key: string;
  label: string;
  detail: string;
  group: TaskGroup;
  input: TaskInput;
  done: boolean;
  progress: number; // 0..1
  anchor?: string; // section id on Today
  proof?: ProofKey; // needs a photo to count
}

export const LIFESTYLE_GOALS: { key: LifestyleKey; label: string; description: string }[] = [
  { key: "creatine", label: "5g creatine", description: "If appropriate for you — skip it in settings otherwise." },
  { key: "sleep", label: "8 hours of sleep", description: "Target is configurable per person." },
  { key: "bed", label: "Bed made, room clean", description: "Start and end the day in order." },
  { key: "no_social", label: "No social media first 30 min", description: "Own the first half hour after waking." },
];

export const CORE_KEYS = ["diet", "workout1", "workout2", "clean", "water", "reading", "study", "photo", "protein", "journal"] as const;
export type CoreKey = (typeof CORE_KEYS)[number];
export type PlanKey = CoreKey | LifestyleKey;

export const CORE_RULES: { key: CoreKey; title: string; body: string }[] = [
  { key: "diet", title: "Modified animal-based diet", body: "Whole foods from the approved list. No fast food, candy, soda or cheat meals." },
  { key: "workout1", title: "45-minute lift", body: "Workout #1: at least 45 minutes of lifting (weights or calisthenics)." },
  { key: "workout2", title: "45-minute cardio", body: "Workout #2: at least 45 minutes of cardio. Run, bike, swim, walk, stairs, sports. Indoors or out, any time of day." },
  { key: "clean", title: "No booze, smoking or nicotine", body: "No alcohol, cigarettes, vapes, pouches or weed. The only exception: alcohol on a rush date with a rush pass." },
  { key: "water", title: "Drink your water", body: "Work toward one gallon (128 oz), where medically appropriate. Adjust your target if needed." },
  { key: "reading", title: "Read 10 pages", body: "Nonfiction, physical or e-book. Audiobooks do not count. Snap a photo of the page you got to." },
  { key: "study", title: "1 hour of productive work", body: "60 focused minutes of studying or real work. No phone, no scrolling." },
  { key: "photo", title: "Daily progress photo", body: "Private by default. You choose if any are ever shared." },
  { key: "protein", title: "Hit your protein", body: "180–200 g by default; set an individual target that fits your body." },
  { key: "journal", title: "Journal every night", body: "A few honest lines. Prompts are there if you need them." },
];

export interface EvalInput {
  log: Partial<DailyLog> | null;
  workouts: Pick<Workout, "type" | "duration_min">[];
  protein: number;
  hasPhoto: boolean;
  hasJournal: boolean;
  settings: Pick<Settings, "water_target_oz" | "pages_target" | "protein_target" | "sleep_target" | "creatine_enabled">;
  group: Pick<Group, "disabled_tasks"> | null;
  tasks: Pick<Task, "id" | "label">[];
  bonus?: Bonus;
  /** Tasks this person chose not to track (their personal plan). */
  skip?: readonly string[];
  /** Side squads: every goal is required (there is no core standard). */
  allRequired?: boolean;
}

/** Short labels for the plan picker. */
export const PLAN_LABELS: Record<PlanKey, { label: string; emoji: string }> = {
  diet: { label: "Clean diet", emoji: "🥩" },
  workout1: { label: "45-min lift", emoji: "🏋️" },
  workout2: { label: "45-min cardio", emoji: "🏃" },
  clean: { label: "No booze or nicotine", emoji: "🚭" },
  water: { label: "Water", emoji: "💧" },
  reading: { label: "Read 10 pages", emoji: "📖" },
  study: { label: "1 hr productive work", emoji: "🧠" },
  photo: { label: "Progress photo", emoji: "📸" },
  protein: { label: "Protein", emoji: "🍗" },
  journal: { label: "Nightly journal", emoji: "📝" },
  creatine: { label: "Creatine", emoji: "💊" },
  sleep: { label: "Sleep", emoji: "😴" },
  bed: { label: "Bed made", emoji: "🛏️" },
  no_social: { label: "No social first 30 min", emoji: "📵" },
};

/** Is this task part of the person's plan? */
export const tracks = (skip: readonly string[] | null | undefined, key: string) => !skip?.includes(key);
/** Is this the full challenge (nothing skipped)? */
export const isFullPlan = (skip: readonly string[] | null | undefined) => !skip?.length;

export function workoutChecks(workouts: EvalInput["workouts"], bonus: Bonus = NO_BONUS) {
  return {
    lift: workouts.some((w) => isLift(w.type) && w.duration_min >= MIN_WORKOUT + bonus.lift),
    cardio: workouts.some((w) => isCardio(w.type) && w.duration_min >= MIN_WORKOUT + bonus.cardio),
    liftMin: MIN_WORKOUT + bonus.lift,
    cardioMin: MIN_WORKOUT + bonus.cardio,
  };
}

/** Checklist items that only count once a photo is attached. */
export const PROOF_ITEMS = {
  bed: { label: "Bed made", prompt: "Snap a photo of your made bed" },
  reading: { label: "Reading", prompt: "Snap a photo of the page you got to" },
} as const;
export type ProofKey = keyof typeof PROOF_ITEMS;

/** Mirrors public.daily_logs_compute() in the database. */
export function evaluateDay(input: EvalInput) {
  const { log, group } = input;
  const bonus = input.bonus ?? NO_BONUS;
  const tax = (n: number) => (n ? ` · 👑 +${n}` : "");
  // crown-wheel extras raise today's targets
  const settings = {
    ...input.settings,
    water_target_oz: input.settings.water_target_oz + bonus.water,
    pages_target: input.settings.pages_target + bonus.pages,
    protein_target: input.settings.protein_target + bonus.protein,
  };
  const studyTarget = STUDY_TARGET + bonus.study;
  const w = workoutChecks(input.workouts, bonus);
  const disabled = new Set(group?.disabled_tasks ?? []);
  const water = log?.water_oz ?? 0;
  const pages = log?.pages_read ?? 0;
  const sleep = log?.sleep_hours ?? 0;
  const proofs = log?.proofs ?? {};
  const study = log?.study_min ?? 0;

  const tasks: TaskStatus[] = [
    { key: "diet", label: "Animal-based diet", detail: "Clean all day", group: "core", input: "toggle", done: !!log?.diet_ok, progress: log?.diet_ok ? 1 : 0, anchor: "diet" },
    { key: "workout1", label: "Lift", detail: `${w.liftMin}+ min of lifting${tax(bonus.lift)}`, group: "core", input: "auto", done: w.lift, progress: w.lift ? 1 : 0, anchor: "workouts" },
    { key: "workout2", label: "Cardio", detail: `${w.cardioMin}+ min of cardio${tax(bonus.cardio)}`, group: "core", input: "auto", done: w.cardio, progress: w.cardio ? 1 : 0, anchor: "workouts" },
    { key: "clean", label: "No booze, smoking or nicotine", detail: log?.rush_used ? "Rush pass: alcohol OK today, still no nicotine" : "Alcohol, cigs, vapes, pouches", group: "core", input: "toggle", done: !!log?.clean_ok, progress: log?.clean_ok ? 1 : 0 },
    { key: "water", label: "Water", detail: `${water} / ${settings.water_target_oz} oz${tax(bonus.water)}`, group: "core", input: "numeric", done: water >= settings.water_target_oz, progress: Math.min(1, water / settings.water_target_oz), anchor: "water" },
    {
      key: "reading", label: "Read nonfiction",
      detail: `${pages} / ${settings.pages_target} pages${tax(bonus.pages)}${proofs.reading ? " · 📸" : " · needs page photo"}`,
      group: "core", input: "numeric", done: pages >= settings.pages_target && !!proofs.reading,
      progress: Math.min(1, pages / settings.pages_target) * (proofs.reading ? 1 : 0.9), anchor: "reading", proof: "reading",
    },
    { key: "study", label: "Productive work", detail: `${study} / ${studyTarget} min studying or working${tax(bonus.study)}`, group: "core", input: "numeric", done: study >= studyTarget, progress: Math.min(1, study / studyTarget), anchor: "study" },
    { key: "photo", label: "Progress photo", detail: "Private by default", group: "core", input: "auto", done: input.hasPhoto, progress: input.hasPhoto ? 1 : 0, anchor: "photo" },
    { key: "protein", label: "Protein", detail: `${input.protein} / ${settings.protein_target} g${tax(bonus.protein)}`, group: "core", input: "numeric", done: input.protein >= settings.protein_target, progress: Math.min(1, input.protein / settings.protein_target), anchor: "protein" },
    { key: "journal", label: "Nightly journal", detail: "Reflect and plan", group: "core", input: "auto", done: input.hasJournal, progress: input.hasJournal ? 1 : 0, anchor: "journal" },
  ];

  if (settings.creatine_enabled && !disabled.has("creatine")) {
    tasks.push({ key: "creatine", label: "5g creatine", detail: "If appropriate", group: "lifestyle", input: "toggle", done: !!log?.creatine, progress: log?.creatine ? 1 : 0 });
  }
  if (!disabled.has("sleep")) {
    tasks.push({ key: "sleep", label: "Sleep", detail: `${sleep || 0} / ${settings.sleep_target} hrs`, group: "lifestyle", input: "numeric", done: sleep >= settings.sleep_target, progress: Math.min(1, sleep / settings.sleep_target), anchor: "sleep" });
  }
  if (!disabled.has("bed")) {
    const bed = !!log?.bed_made && !!proofs.bed;
    tasks.push({ key: "bed", label: "Bed made, room clean", detail: bed ? "📸 Proof added" : "Tap to snap a photo of your bed", group: "lifestyle", input: "toggle", done: bed, progress: bed ? 1 : 0, proof: "bed" });
  }
  if (!disabled.has("no_social")) {
    tasks.push({ key: "no_social", label: "No social first 30 min", detail: "After waking", group: "lifestyle", input: "toggle", done: !!log?.no_social_am, progress: log?.no_social_am ? 1 : 0 });
  }
  for (const t of input.tasks) {
    const done = !!log?.custom?.[t.id];
    tasks.push({ key: `custom:${t.id}`, label: t.label, detail: "Squad goal", group: "lifestyle", input: "toggle", done, progress: done ? 1 : 0 });
  }

  const skip = new Set(input.skip ?? []);
  if (skip.size) {
    for (let i = tasks.length - 1; i >= 0; i--) if (skip.has(tasks[i].key)) tasks.splice(i, 1);
  }
  const done = tasks.filter((t) => t.done).length;
  const core = tasks.filter((t) => t.group === "core");
  const allDone = tasks.length > 0 && done === tasks.length;
  const coreComplete = input.allRequired || !core.length ? allDone : core.every((t) => t.done);
  return {
    tasks,
    done,
    total: tasks.length,
    completion: tasks.length ? Math.round((10000 * done) / tasks.length) / 100 : 0,
    coreComplete,
    allRequired: !!input.allRequired,
  };
}

// ---------------------------------------------------------------------
// Challenge timeline & stats
// ---------------------------------------------------------------------
export function endDate(start: string) {
  return addDays(start, CHALLENGE_DAYS - 1);
}

export type Phase = "upcoming" | "active" | "finished";

export function challengePhase(start: string, today: string): Phase {
  if (today < start) return "upcoming";
  if (today > endDate(start)) return "finished";
  return "active";
}

/** 1..75 while active; 0 before start; 75 after. */
export function dayNumber(start: string, today: string) {
  const n = diffDays(today, start) + 1;
  return Math.max(0, Math.min(CHALLENGE_DAYS, n));
}

export interface DayLite {
  log_date: string;
  completion: number;
  core_complete: boolean;
  excused: boolean;
}

export interface Streaks {
  current: number;
  longest: number;
}

/**
 * Streak = consecutive fully completed days. Health-excused days pause the
 * streak (neither break nor extend it). Today only breaks the streak once it
 * is over, so an unfinished "today" doesn't reset you to zero.
 */
export function computeStreaks(days: DayLite[], start: string, today: string): Streaks {
  const map = new Map(days.map((d) => [d.log_date, d]));
  const last = today > endDate(start) ? endDate(start) : today;
  let longest = 0;
  let run = 0;
  let current = 0;
  for (let d = start; d <= last; d = addDays(d, 1)) {
    const day = map.get(d);
    if (day?.core_complete) {
      run++;
    } else if (day?.excused) {
      // paused
    } else if (d === today) {
      // today still in progress
    } else {
      run = 0;
    }
    longest = Math.max(longest, run);
    current = run;
  }
  return { current, longest };
}

export interface MemberStats {
  user_id: string;
  overall: number; // avg completion over elapsed days
  weekly: number; // avg over last 7 elapsed days
  todayCompletion: number;
  todayComplete: boolean;
  fullDays: number;
  currentStreak: number;
  longestStreak: number;
  workouts: number;
  workoutMinutes: number;
  pages: number;
  elapsed: number;
}

export function computeMemberStats(userId: string, stats: DayStat[], start: string, today: string): MemberStats {
  const mine = stats.filter((s) => s.user_id === userId && s.log_date >= start && s.log_date <= endDate(start));
  const map = new Map(mine.map((s) => [s.log_date, s]));
  const last = today > endDate(start) ? endDate(start) : today;
  const elapsed = today < start ? 0 : diffDays(last, start) + 1;

  let sum = 0;
  let weekSum = 0;
  let weekDays = 0;
  for (let i = 0; i < elapsed; i++) {
    const d = addDays(start, i);
    const s = map.get(d);
    const c = s ? Number(s.completion) : 0;
    sum += c;
    if (diffDays(last, d) < 7) {
      weekSum += c;
      weekDays++;
    }
  }
  const streaks = computeStreaks(
    mine.map((s) => ({ log_date: s.log_date, completion: Number(s.completion), core_complete: s.core_complete, excused: s.excused })),
    start,
    today,
  );
  const t = map.get(today);
  return {
    user_id: userId,
    overall: elapsed ? sum / elapsed : 0,
    weekly: weekDays ? weekSum / weekDays : 0,
    todayCompletion: t ? Number(t.completion) : 0,
    todayComplete: !!t?.core_complete,
    fullDays: mine.filter((s) => s.core_complete).length,
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
    workouts: mine.reduce((a, s) => a + s.workouts, 0),
    workoutMinutes: mine.reduce((a, s) => a + s.workout_minutes, 0),
    pages: mine.reduce((a, s) => a + s.pages, 0),
    elapsed,
  };
}

export type DayState = "complete" | "partial" | "missed" | "today" | "future" | "excused" | "rush" | "outside";

export function dayState(date: string, log: DailyLog | undefined, start: string, today: string): DayState {
  if (date < start || date > endDate(start)) return "outside";
  if (date > today) return "future";
  if (log?.status === "excused") return "excused";
  if (log?.rush_used) return "rush";
  if (log?.core_complete) return "complete";
  if (date === today) return "today";
  if (log && log.completion > 0) return "partial";
  return "missed";
}

// ---------------------------------------------------------------------
// Motivation
// ---------------------------------------------------------------------
const MESSAGES = [
  "Discipline is choosing what you want most over what you want now.",
  "Nobody is coming. Lock in.",
  "The work doesn't care how you feel. Show up anyway.",
  "Small wins stacked daily become a different life.",
  "Your future self is watching. Make them proud.",
  "Motivation gets you started. Standards keep you going.",
  "Hard days are where the change happens.",
  "Win the morning, win the day.",
  "You don't rise to your goals. You fall to your systems.",
  "Be the friend who never skips.",
  "Comfort is the enemy of progress.",
  "Do it tired. Do it sore. Do it anyway.",
  "Every rep is a vote for who you're becoming.",
  "Consistency beats intensity. Every single time.",
  "The group is only as strong as its standards.",
  "Don't negotiate with yourself.",
  "Earn your sleep tonight.",
  "Cardio first, excuses never.",
  "Read like your future depends on it. It does.",
  "Protein first. Excuses never.",
  "Make the bed. Make the day.",
  "One gallon. Zero shortcuts.",
  "Pressure is a privilege.",
  "The lock-in is a lifestyle, not a phase.",
];

export function dailyMessage(date: string, day: number) {
  if (day === 1) return "Day one. The hardest part is starting — and you just did.";
  if (day === 40) return "Halfway. Everything you've built is real. Keep stacking.";
  if (day === 75) return "Day 75 — where most challenges end. Yours keeps going.";
  if (day === CHALLENGE_DAYS) return "Final day. Finish like you started: locked in.";
  let h = 0;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return MESSAGES[h % MESSAGES.length]!;
}

export const JOURNAL_PROMPTS: { key: string; label: string }[] = [
  { key: "accomplished", label: "What did I accomplish today?" },
  { key: "improve", label: "What could I improve tomorrow?" },
  { key: "grateful", label: "What am I grateful for?" },
  { key: "disciplined", label: "How disciplined was I today?" },
  { key: "goal", label: "What is my main goal tomorrow?" },
];
