// Coach: split generator, weight suggestions and training insights.
// Pure functions, rule-based and deterministic, so it works offline and
// costs nothing. Built for the daily 45-min lift (cardio is the second session): every day has a
// session; lifting days add a strength session.

import { addDays, diffDays } from "./dates";
import type { Exercise, SplitDay, SplitExercise, Workout } from "./api/types";

export type Muscle = "chest" | "back" | "shoulders" | "biceps" | "triceps" | "quads" | "hamstrings" | "glutes" | "calves" | "core";
export type Equipment = "gym" | "dumbbells" | "bodyweight";
export type Goal = "strength" | "muscle" | "lean" | "athletic";
export type Level = "beginner" | "intermediate" | "advanced";

export const MUSCLES: { key: Muscle; label: string }[] = [
  { key: "chest", label: "Chest" },
  { key: "back", label: "Back" },
  { key: "shoulders", label: "Shoulders" },
  { key: "biceps", label: "Biceps" },
  { key: "triceps", label: "Triceps" },
  { key: "quads", label: "Quads" },
  { key: "hamstrings", label: "Hamstrings" },
  { key: "glutes", label: "Glutes" },
  { key: "calves", label: "Calves" },
  { key: "core", label: "Core" },
];

export const GOALS: { key: Goal; label: string; blurb: string }[] = [
  { key: "muscle", label: "Build muscle", blurb: "Moderate weight, 6–12 reps" },
  { key: "strength", label: "Get stronger", blurb: "Heavy compounds, 3–6 reps" },
  { key: "lean", label: "Lean out", blurb: "Higher reps, short rest" },
  { key: "athletic", label: "Athletic", blurb: "Power, speed, sport carryover" },
];

interface Lift {
  name: string;
  muscle: Muscle;
  compound: boolean;
  equip: Equipment[]; // where it can be done
  lower?: boolean;
  easy?: boolean; // beginner friendly
}

const G: Equipment[] = ["gym"];
const GD: Equipment[] = ["gym", "dumbbells"];
const ALL: Equipment[] = ["gym", "dumbbells", "bodyweight"];

export const LIBRARY: Lift[] = [
  // chest
  { name: "Barbell bench press", muscle: "chest", compound: true, equip: G },
  { name: "Incline dumbbell press", muscle: "chest", compound: true, equip: GD, easy: true },
  { name: "Dumbbell bench press", muscle: "chest", compound: true, equip: GD, easy: true },
  { name: "Machine chest press", muscle: "chest", compound: true, equip: G, easy: true },
  { name: "Push-ups", muscle: "chest", compound: true, equip: ALL, easy: true },
  { name: "Weighted dips", muscle: "chest", compound: true, equip: G },
  { name: "Cable fly", muscle: "chest", compound: false, equip: G, easy: true },
  { name: "Dumbbell fly", muscle: "chest", compound: false, equip: GD },
  { name: "Deficit push-ups", muscle: "chest", compound: false, equip: ALL },
  // back
  { name: "Pull-ups", muscle: "back", compound: true, equip: ALL },
  { name: "Lat pulldown", muscle: "back", compound: true, equip: G, easy: true },
  { name: "Barbell row", muscle: "back", compound: true, equip: G },
  { name: "Chest-supported row", muscle: "back", compound: true, equip: G, easy: true },
  { name: "One-arm dumbbell row", muscle: "back", compound: true, equip: GD, easy: true },
  { name: "Seated cable row", muscle: "back", compound: true, equip: G, easy: true },
  { name: "Inverted rows", muscle: "back", compound: true, equip: ALL, easy: true },
  { name: "Straight-arm pulldown", muscle: "back", compound: false, equip: G },
  { name: "Dumbbell pullover", muscle: "back", compound: false, equip: GD },
  // shoulders
  { name: "Overhead press", muscle: "shoulders", compound: true, equip: G },
  { name: "Seated dumbbell press", muscle: "shoulders", compound: true, equip: GD, easy: true },
  { name: "Pike push-ups", muscle: "shoulders", compound: true, equip: ALL },
  { name: "Lateral raise", muscle: "shoulders", compound: false, equip: GD, easy: true },
  { name: "Cable lateral raise", muscle: "shoulders", compound: false, equip: G },
  { name: "Rear delt fly", muscle: "shoulders", compound: false, equip: GD, easy: true },
  { name: "Face pulls", muscle: "shoulders", compound: false, equip: G, easy: true },
  // arms
  { name: "Barbell curl", muscle: "biceps", compound: false, equip: G },
  { name: "Dumbbell curl", muscle: "biceps", compound: false, equip: GD, easy: true },
  { name: "Hammer curl", muscle: "biceps", compound: false, equip: GD, easy: true },
  { name: "Incline dumbbell curl", muscle: "biceps", compound: false, equip: GD },
  { name: "Chin-ups", muscle: "biceps", compound: true, equip: ALL },
  { name: "Triceps pushdown", muscle: "triceps", compound: false, equip: G, easy: true },
  { name: "Overhead triceps extension", muscle: "triceps", compound: false, equip: GD, easy: true },
  { name: "Skull crushers", muscle: "triceps", compound: false, equip: GD },
  { name: "Close-grip bench press", muscle: "triceps", compound: true, equip: G },
  { name: "Diamond push-ups", muscle: "triceps", compound: false, equip: ALL, easy: true },
  { name: "Bench dips", muscle: "triceps", compound: false, equip: ALL, easy: true },
  // legs
  { name: "Back squat", muscle: "quads", compound: true, equip: G, lower: true },
  { name: "Front squat", muscle: "quads", compound: true, equip: G, lower: true },
  { name: "Leg press", muscle: "quads", compound: true, equip: G, lower: true, easy: true },
  { name: "Goblet squat", muscle: "quads", compound: true, equip: GD, lower: true, easy: true },
  { name: "Bulgarian split squat", muscle: "quads", compound: true, equip: ALL, lower: true },
  { name: "Walking lunges", muscle: "quads", compound: true, equip: ALL, lower: true, easy: true },
  { name: "Leg extension", muscle: "quads", compound: false, equip: G, lower: true, easy: true },
  { name: "Jump squats", muscle: "quads", compound: false, equip: ALL, lower: true },
  { name: "Romanian deadlift", muscle: "hamstrings", compound: true, equip: GD, lower: true },
  { name: "Deadlift", muscle: "hamstrings", compound: true, equip: G, lower: true },
  { name: "Lying leg curl", muscle: "hamstrings", compound: false, equip: G, lower: true, easy: true },
  { name: "Single-leg RDL", muscle: "hamstrings", compound: false, equip: ALL, lower: true },
  { name: "Nordic curls", muscle: "hamstrings", compound: false, equip: ALL, lower: true },
  { name: "Hip thrust", muscle: "glutes", compound: true, equip: GD, lower: true, easy: true },
  { name: "Glute bridge", muscle: "glutes", compound: false, equip: ALL, lower: true, easy: true },
  { name: "Cable kickback", muscle: "glutes", compound: false, equip: G, lower: true },
  { name: "Standing calf raise", muscle: "calves", compound: false, equip: ALL, lower: true, easy: true },
  { name: "Seated calf raise", muscle: "calves", compound: false, equip: G, lower: true },
  // core
  { name: "Hanging leg raise", muscle: "core", compound: false, equip: ALL },
  { name: "Cable crunch", muscle: "core", compound: false, equip: G, easy: true },
  { name: "Plank", muscle: "core", compound: false, equip: ALL, easy: true },
  { name: "Ab wheel rollout", muscle: "core", compound: false, equip: ALL },
];

export const EXERCISE_NAMES = LIBRARY.map((l) => l.name);

/** Best-effort muscle for any exercise name, including ones typed by hand. */
export function muscleOf(name: string): Muscle | null {
  const n = name.trim().toLowerCase();
  const hit = LIBRARY.find((l) => l.name.toLowerCase() === n);
  if (hit) return hit.muscle;
  const rules: [RegExp, Muscle][] = [
    [/calf/, "calves"],
    [/curl/, n.includes("leg") || n.includes("nordic") || n.includes("hamstring") ? "hamstrings" : "biceps"],
    [/tricep|pushdown|skull|extension(?!.*leg)|dip/, "triceps"],
    [/bench|chest|fly|push-?up|pec/, "chest"],
    [/pull-?up|chin|row|pulldown|lat\b|lats/, "back"],
    [/overhead|ohp|shoulder|lateral|delt|military|face pull|arnold/, "shoulders"],
    [/rdl|romanian|deadlift|hamstring|good morning/, "hamstrings"],
    [/hip thrust|glute|bridge|kickback/, "glutes"],
    [/squat|lunge|leg press|leg extension|step-?up|quad/, "quads"],
    [/ab\b|abs|crunch|plank|core|leg raise|rollout|oblique/, "core"],
  ];
  for (const [re, m] of rules) if (re.test(n)) return m;
  return null;
}

const isLower = (name: string) => {
  const m = muscleOf(name);
  return m === "quads" || m === "hamstrings" || m === "glutes" || m === "calves";
};

// ---------------------------------------------------------------------
// Split generator
// ---------------------------------------------------------------------
export interface SplitPrefs {
  style: SplitStyle;
  goal: Goal;
  level: Level;
  equipment: Equipment;
  minutes: 45 | 60 | 75;
  focus: Muscle[];
}

type Slot = { muscle: Muscle; compound: boolean };
type Template = { name: string; focus: string; slots: Slot[] };

const C = (muscle: Muscle): Slot => ({ muscle, compound: true });
const I = (muscle: Muscle): Slot => ({ muscle, compound: false });

const T: Record<string, Template> = {
  full: { name: "Full body", focus: "Legs · push · pull", slots: [C("quads"), C("chest"), C("back"), C("hamstrings"), I("shoulders"), I("biceps"), I("triceps"), I("core")] },
  upper: { name: "Upper", focus: "Chest · back · shoulders · arms", slots: [C("chest"), C("back"), C("shoulders"), C("back"), I("chest"), I("biceps"), I("triceps")] },
  lower: { name: "Lower", focus: "Quads · hamstrings · glutes · core", slots: [C("quads"), C("hamstrings"), C("glutes"), I("quads"), I("hamstrings"), I("calves"), I("core")] },
  push: { name: "Push", focus: "Chest · shoulders · triceps", slots: [C("chest"), C("shoulders"), C("chest"), I("shoulders"), I("triceps"), I("chest"), I("triceps")] },
  pull: { name: "Pull", focus: "Back · rear delts · biceps", slots: [C("back"), C("back"), I("shoulders"), I("biceps"), I("back"), I("biceps"), I("core")] },
  legs: { name: "Legs", focus: "Quads · hamstrings · glutes · calves", slots: [C("quads"), C("hamstrings"), C("quads"), C("glutes"), I("hamstrings"), I("calves"), I("core")] },
};

// The challenge is every day, so you lift every day. Most splits are 7 days with
// a lighter full-body day 7; the 5-day rotation just keeps cycling with no light day.
export type SplitStyle = "ppl" | "bodypart" | "upperlower" | "rotation5";

export const SPLIT_STYLES: { key: SplitStyle; label: string; sub: string }[] = [
  { key: "ppl", label: "Push / Pull / Legs+", sub: "PPL, arms & shoulders, upper, lower, light full body" },
  { key: "bodypart", label: "Body part", sub: "Chest, back, legs, shoulders, arms, glutes & hams, light full body" },
  { key: "upperlower", label: "Upper / Lower", sub: "Upper, lower ×3, then a light full body" },
  { key: "rotation5", label: "5-day rotation", sub: "Chest, back, arms, shoulders, legs, then straight back to chest" },
];

const X: Record<string, Template> = {
  armsShoulders: { name: "Arms & shoulders", focus: "Delts · biceps · triceps", slots: [C("shoulders"), I("shoulders"), I("biceps"), I("triceps"), I("biceps"), I("triceps"), I("shoulders")] },
  chest: { name: "Chest", focus: "Chest · front delts", slots: [C("chest"), C("chest"), C("chest"), I("chest"), I("chest"), I("shoulders"), I("core")] },
  back: { name: "Back", focus: "Lats · upper back · rear delts", slots: [C("back"), C("back"), C("back"), I("back"), I("shoulders"), I("biceps"), I("core")] },
  shoulders: { name: "Shoulders", focus: "Front, side and rear delts", slots: [C("shoulders"), I("shoulders"), C("shoulders"), I("shoulders"), I("shoulders"), I("core")] },
  arms: { name: "Arms", focus: "Biceps · triceps", slots: [C("triceps"), I("biceps"), I("triceps"), I("biceps"), I("triceps"), I("biceps"), I("core")] },
  posterior: { name: "Glutes & hamstrings", focus: "Posterior chain · calves", slots: [C("hamstrings"), C("glutes"), I("hamstrings"), I("glutes"), I("calves"), I("core")] },
  quadLegs: { name: "Legs", focus: "Quads · glutes · calves", slots: [C("quads"), C("quads"), C("glutes"), I("quads"), I("calves"), I("core")] },
  light: { name: "Full body (light)", focus: "Lighter weights, crisp reps, recover for next week", slots: [C("quads"), C("chest"), C("back"), I("shoulders"), I("core")] },
};

const SCHEDULES: Record<SplitStyle, Template[]> = {
  ppl: [T.push!, T.pull!, T.legs!, X.armsShoulders!, T.upper!, T.lower!, X.light!],
  bodypart: [X.chest!, X.back!, X.quadLegs!, X.shoulders!, X.arms!, X.posterior!, X.light!],
  upperlower: [T.upper!, T.lower!, { ...T.upper!, name: "Upper B" }, { ...T.lower!, name: "Lower B" }, { ...T.upper!, name: "Upper C" }, { ...T.lower!, name: "Lower C" }, X.light!],
  rotation5: [X.chest!, X.back!, X.arms!, X.shoulders!, T.legs!],
};

const SPLIT_NAMES: Record<SplitStyle, string> = {
  ppl: "7-Day PPL+",
  bodypart: "7-Day Body Part",
  upperlower: "7-Day Upper / Lower",
  rotation5: "5-Day Rotation",
};

export const SPLIT_LENGTH = 7;

function scheme(goal: Goal, compound: boolean, level: Level, first: boolean): Omit<SplitExercise, "name"> {
  const base: Record<Goal, [number, string, number, string]> = {
    strength: [5, "3-5", 3, "6-8"],
    muscle: [4, "6-10", 3, "10-12"],
    lean: [3, "8-12", 3, "12-15"],
    athletic: [4, "4-6", 3, "8-10"],
  };
  const [cs, cr, is, ir] = base[goal];
  let sets = compound ? cs : is;
  if (level === "beginner") sets = Math.max(2, sets - 1);
  if (level === "advanced" && first) sets += 1;
  return { sets, reps: compound ? cr : ir };
}

function candidates(slot: Slot, prefs: SplitPrefs) {
  let list = LIBRARY.filter((l) => l.muscle === slot.muscle && l.equip.includes(prefs.equipment));
  const exact = list.filter((l) => l.compound === slot.compound);
  if (exact.length) list = exact;
  if (prefs.level === "beginner") {
    const easy = list.filter((l) => l.easy);
    if (easy.length) list = easy;
  }
  return list;
}

/** Builds a split with a lift every day for 2-a-days (7 days, or the 5-day rotation). */
export function generateSplit(prefs: SplitPrefs): { name: string; days: SplitDay[] } {
  const perSession = prefs.minutes === 45 ? 5 : prefs.minutes === 60 ? 6 : 7;
  const used = new Map<string, number>(); // spread variety across the week
  let variant = 0;

  const days = SCHEDULES[prefs.style].map((entry): SplitDay => {
    variant++;
    const light = entry === X.light;
    const slots = [...entry.slots];
    // focus muscles: add an extra isolation slot on days that already train them
    for (const m of prefs.focus) {
      if (slots.some((s) => s.muscle === m)) slots.splice(Math.min(slots.length, 3), 0, I(m));
    }
    // trim to session length, dropping non-focus isolation work first
    while (slots.length > perSession) {
      let idx = -1;
      for (let i = slots.length - 1; i >= 0; i--) {
        if (!slots[i]!.compound && !prefs.focus.includes(slots[i]!.muscle)) {
          idx = i;
          break;
        }
      }
      slots.splice(idx === -1 ? slots.length - 1 : idx, 1);
    }

    const chosen = new Set<string>();
    const exercises = slots.map((slot, i): SplitExercise => {
      const opts = candidates(slot, prefs).filter((l) => !chosen.has(l.name));
      const pool = opts.length ? opts : candidates(slot, prefs);
      // least-used first, offset by variant so B/C days differ
      const sorted = [...pool].sort((a, b) => (used.get(a.name) ?? 0) - (used.get(b.name) ?? 0));
      const pick = sorted[(variant - 1) % Math.max(1, Math.min(2, sorted.length))] ?? sorted[0]!;
      chosen.add(pick.name);
      used.set(pick.name, (used.get(pick.name) ?? 0) + 1);
      return { name: pick.name, ...scheme(prefs.goal, pick.compound, prefs.level, i === 0) };
    });

    const tuned = light ? exercises.map((e) => ({ ...e, sets: Math.max(2, e.sets - 1) })) : exercises;
    return { name: entry.name, focus: `${entry.focus} + 45 min cardio`, exercises: tuned };
  });

  return { name: SPLIT_NAMES[prefs.style], days };
}

/** How a split of this many days repeats, for labels. */
export function splitCycle(length: number) {
  return length === 7 ? "repeats weekly" : `rotates every ${length} day${length === 1 ? "" : "s"}`;
}

/** Which split day is "today": rotates from the date the split started. */
export function splitDayIndex(startedOn: string, today: string, length: number) {
  const d = diffDays(today, startedOn);
  return ((d % length) + length) % length;
}

// ---------------------------------------------------------------------
// History & suggestions
// ---------------------------------------------------------------------
export interface LiftEntry {
  date: string;
  sets: number;
  reps: number;
  weight: number;
}

/** Every logged session per exercise (case-insensitive), oldest first. */
export function liftHistory(workouts: Workout[]): Map<string, { name: string; entries: LiftEntry[] }> {
  const map = new Map<string, { name: string; entries: LiftEntry[] }>();
  for (const w of [...workouts].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    for (const e of w.exercises ?? []) {
      const key = e.name.trim().toLowerCase();
      if (!key) continue;
      const cur = map.get(key) ?? { name: e.name.trim(), entries: [] };
      cur.entries.push({ date: w.log_date, sets: e.sets, reps: e.reps, weight: e.weight });
      map.set(key, cur);
    }
  }
  return map;
}

/** Estimated one-rep max (Epley). */
export const e1rm = (weight: number, reps: number) => (weight > 0 && reps > 0 ? Math.round(weight * (1 + reps / 30)) : 0);

function repRange(reps: string): [number, number] {
  const m = reps.match(/(\d+)\s*-\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const n = reps.match(/\d+/);
  return n ? [Number(n[0]), Number(n[0])] : [8, 12];
}

export interface Suggestion {
  weight: number | null;
  note: string;
  last?: LiftEntry;
}

/** Progressive overload: what to load next time for a planned exercise. */
export function suggestWeight(name: string, reps: string, history: ReturnType<typeof liftHistory>): Suggestion {
  const h = history.get(name.trim().toLowerCase());
  const entries = h?.entries.filter((e) => e.weight > 0) ?? [];
  const last = entries[entries.length - 1];
  if (!last) return { weight: null, note: "First time: pick a weight you could do 2 more reps with." };
  const [lo, hi] = repRange(reps);
  const step = isLower(name) ? 10 : 5;
  const recent = entries.slice(-3);
  const stalled = recent.length === 3 && recent.every((e) => e.weight === last.weight && e.reps <= recent[0]!.reps);
  if (last.reps >= hi) return { weight: last.weight + step, note: `Hit ${last.reps} reps last time. Go up ${step} lb.`, last };
  if (stalled && last.reps < lo) {
    const deload = Math.round((last.weight * 0.9) / 5) * 5;
    return { weight: deload, note: `Stuck at ${last.weight} for 3 sessions. Deload to ${deload} and build back up.`, last };
  }
  if (last.reps < lo) return { weight: last.weight, note: `Same weight. Aim for ${lo}+ reps.`, last };
  return { weight: last.weight, note: `Same weight. Beat ${last.reps} reps.`, last };
}

// ---------------------------------------------------------------------
// Insights
// ---------------------------------------------------------------------
export interface Insight {
  tone: "good" | "warn" | "info";
  title: string;
  body: string;
}

export function insights(workouts: Workout[], today: string, splitDays?: SplitDay[]): Insight[] {
  const out: Insight[] = [];
  const history = liftHistory(workouts);
  const lifts = workouts.filter((w) => (w.exercises ?? []).length > 0);

  if (!lifts.length) {
    out.push({ tone: "info", title: "Log your lifts to unlock coaching", body: "Add exercises with sets, reps and weight when you log a workout. Then the Coach can track progress and suggest weights." });
    return out;
  }

  // PRs this week
  const weekAgo = addDays(today, -6);
  for (const { name, entries } of history.values()) {
    const before = entries.filter((e) => e.date < weekAgo && e.weight > 0);
    const recent = entries.filter((e) => e.date >= weekAgo && e.weight > 0);
    if (!before.length || !recent.length) continue;
    const prev = Math.max(...before.map((e) => e1rm(e.weight, e.reps)));
    const now = Math.max(...recent.map((e) => e1rm(e.weight, e.reps)));
    if (now > prev) out.push({ tone: "good", title: `New PR: ${name}`, body: `Estimated max up ${now - prev} lb this week (${prev} → ${now} lb).` });
  }

  // stalls
  for (const { name, entries } of history.values()) {
    const w = entries.filter((e) => e.weight > 0).slice(-3);
    if (w.length === 3 && w.every((e) => e.weight === w[0]!.weight && e.reps <= w[0]!.reps)) {
      out.push({ tone: "warn", title: `${name} has stalled`, body: `${w[0]!.weight} lb for 3 sessions with no extra reps. Try a 10% deload, more sleep, or more protein.` });
    }
  }

  // neglected muscles (only ones your split or history actually trains)
  const trained = new Set<Muscle>();
  splitDays?.forEach((d) => d.exercises.forEach((e) => trained.add(muscleOf(e.name) ?? "core")));
  const last = new Map<Muscle, string>();
  for (const { name, entries } of history.values()) {
    const m = muscleOf(name);
    if (!m) continue;
    trained.add(m);
    const d = entries[entries.length - 1]!.date;
    if (!last.has(m) || last.get(m)! < d) last.set(m, d);
  }
  const majors: Muscle[] = ["chest", "back", "shoulders", "quads", "hamstrings"];
  for (const m of majors) {
    if (!trained.has(m)) continue;
    const d = last.get(m);
    const gap = d ? diffDays(today, d) : null;
    if (gap === null || gap >= 7) {
      const label = MUSCLES.find((x) => x.key === m)!.label;
      out.push({ tone: "warn", title: `${label} is overdue`, body: gap === null ? `No ${label.toLowerCase()} work logged yet.` : `Last trained ${gap} days ago. Get it in this week.` });
    }
  }

  if (!out.length) out.push({ tone: "good", title: "On track", body: "No stalls, no skipped muscle groups. Keep adding reps or weight every week." });
  return out.slice(0, 6);
}

/** Hard sets per muscle over the last 7 days. */
export function weeklySets(workouts: Workout[], today: string): { muscle: Muscle; label: string; sets: number }[] {
  const since = addDays(today, -6);
  const sets = new Map<Muscle, number>();
  for (const w of workouts) {
    if (w.log_date < since) continue;
    for (const e of w.exercises ?? []) {
      const m = muscleOf(e.name);
      if (m) sets.set(m, (sets.get(m) ?? 0) + (e.sets || 0));
    }
  }
  return MUSCLES.map((m) => ({ muscle: m.key, label: m.label, sets: sets.get(m.key) ?? 0 })).filter((x) => x.sets > 0);
}

/** Turns a planned split day into exercises for the workout logger. */
export function presetFromDay(day: SplitDay, history: ReturnType<typeof liftHistory>): Exercise[] {
  return day.exercises.map((e) => {
    const s = suggestWeight(e.name, e.reps, history);
    return { name: e.name, sets: e.sets, reps: repRange(e.reps)[0], weight: s.weight ?? 0 };
  });
}

export const PRESET_KEY = "lockin-workout-preset";
