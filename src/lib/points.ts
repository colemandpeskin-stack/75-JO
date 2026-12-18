import type { Workout } from "./api/types";

/** Level Up mode (side squads, e.g. a hometown group): every point is XP. Mirrors public.points_calc(). */
export const POINT_RULES = [
  { key: "fitness", emoji: "💪", label: "Fitness", rule: "1 XP per 10 min of any workout", max: 12 },
  { key: "work", emoji: "🧠", label: "Productive work", rule: "1 XP per 15 min", max: 12 },
  { key: "reading", emoji: "📖", label: "Reading", rule: "1 XP per 5 pages", max: 6 },
  { key: "sleep", emoji: "😴", label: "Sleep", rule: "Bed by 10pm / 11pm / midnight: 3 / 2 / 1 · up by 6 / 7 / 8am: 3 / 2 / 1 · 7+ hrs: 2", max: 8 },
  { key: "bed", emoji: "🛏️", label: "Bed made", rule: "3 XP with a photo", max: 3 },
  { key: "nutrition", emoji: "🥗", label: "Nutrition", rule: "Rate your eating 1–5, that's your XP", max: 5 },
] as const;
export const DAILY_MAX = POINT_RULES.reduce((a, r) => a + r.max, 0); // 46

export type PointKey = (typeof POINT_RULES)[number]["key"];
export type Points = Record<PointKey, number> & { total: number };

export function dayPoints(input: {
  workouts: Pick<Workout, "duration_min">[];
  study_min: number;
  pages: number;
  bedWithPhoto: boolean;
  nutritionRating: number | null;
  sleepHours?: number | null;
  bedtime?: string | null;
  wake?: string | null;
}): Points {
  const mins = input.workouts.reduce((a, w) => a + w.duration_min, 0);
  const fitness = Math.min(12, Math.floor(mins / 10));
  const work = Math.min(12, Math.floor((input.study_min || 0) / 15));
  const reading = Math.min(6, Math.floor((input.pages || 0) / 5));
  const bed = input.bedWithPhoto ? 3 : 0;
  const nutrition = Math.max(0, Math.min(5, input.nutritionRating ?? 0));
  const sleep = sleepXp(input.bedtime, input.wake, input.sleepHours);
  return { fitness, work, reading, bed, nutrition, sleep, total: fitness + work + reading + bed + nutrition + sleep };
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** Earlier to bed and earlier up = more XP. Bedtime is the night before. */
export function sleepXp(bedtime?: string | null, wake?: string | null, hours?: number | null) {
  let xp = 0;
  if (bedtime) {
    const bm = (toMin(bedtime) - 720 + 1440) % 1440; // minutes after noon
    xp += bm <= 600 ? 3 : bm <= 660 ? 2 : bm <= 720 ? 1 : 0;
  }
  if (wake) {
    const wm = toMin(wake);
    xp += wm <= 360 ? 3 : wm <= 420 ? 2 : wm <= 480 ? 1 : 0;
  }
  if ((hours ?? 0) >= 7) xp += 2;
  return xp;
}

/** Hours between bedtime and wake time (wraps past midnight), to the nearest quarter hour. */
export function hoursBetween(bedtime: string, wake: string) {
  const d = (toMin(wake) - toMin(bedtime) + 1440) % 1440;
  return Math.round((d / 60) * 4) / 4;
}

/** XP needed to reach a level: L2 at 50, L3 at 150, L4 at 300, … each level takes 50 more than the last. */
export const xpForLevel = (level: number) => (50 * level * (level - 1)) / 2;

const TITLES = ["Rookie", "Rookie", "Grinder", "Grinder", "Locked In", "Locked In", "Machine", "Machine", "Elite", "Elite", "Legend"];
export const levelTitle = (level: number) => TITLES[Math.min(level, TITLES.length - 1)];

/** Everyone starts at Level 1. */
export function levelFor(xp: number) {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const at = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, title: levelTitle(level), into: xp - at, need: next - at, toNext: next - xp, nextAt: next };
}

export const NUTRITION_LABELS = ["", "Rough", "Meh", "Okay", "Good", "Dialed in"];

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function weekStart(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}
