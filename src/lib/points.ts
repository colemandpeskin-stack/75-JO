import type { Workout } from "./api/types";
import { isLift } from "./challenge";

/**
 * Level Up mode (side squads, e.g. a hometown group): a game, not a challenge.
 * No caps and no daily goal: everything you log is XP. Mirrors public.points_calc().
 */
export const XP_RULES = [
  { key: "lift", emoji: "🏋️", label: "Lifts", rule: "1 XP per minute" },
  { key: "cardio", emoji: "🏃", label: "Cardio & sports", rule: "1 XP per minute" },
  { key: "work", emoji: "🧠", label: "Productivity", rule: "1 XP per 2 minutes of focused work" },
  { key: "reading", emoji: "📖", label: "Reading", rule: "2 XP per page" },
  { key: "bed", emoji: "🛏️", label: "Bed made", rule: "25 XP with a photo" },
  { key: "nutrition", emoji: "🥗", label: "Nutrition", rule: "Rate your eating: 10 XP per star" },
  { key: "sleep", emoji: "😴", label: "Sleep", rule: "Bed by 10pm / 11pm / midnight: 30 / 20 / 10 · up by 6 / 7 / 8am: 30 / 20 / 10 · 7+ hrs: 20" },
] as const;

export type XpKey = (typeof XP_RULES)[number]["key"];
export type Xp = Record<XpKey, number> & { total: number };

export const emptyXp = (): Xp => ({ lift: 0, cardio: 0, work: 0, reading: 0, bed: 0, nutrition: 0, sleep: 0, total: 0 });

export function dayXp(input: {
  workouts: Pick<Workout, "duration_min" | "type">[];
  study_min: number;
  pages: number;
  bedWithPhoto: boolean;
  nutritionRating: number | null;
  sleepHours?: number | null;
  bedtime?: string | null;
  wake?: string | null;
}): Xp {
  const lift = input.workouts.filter((w) => isLift(w.type)).reduce((a, w) => a + w.duration_min, 0);
  const cardio = input.workouts.filter((w) => !isLift(w.type)).reduce((a, w) => a + w.duration_min, 0);
  const work = Math.floor(Math.max(0, input.study_min || 0) / 2);
  const reading = Math.max(0, input.pages || 0) * 2;
  const bed = input.bedWithPhoto ? 25 : 0;
  const nutrition = Math.max(0, Math.min(5, input.nutritionRating ?? 0)) * 10;
  const sleep = sleepXp(input.bedtime, input.wake, input.sleepHours);
  return { lift, cardio, work, reading, bed, nutrition, sleep, total: lift + cardio + work + reading + bed + nutrition + sleep };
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
    xp += bm <= 600 ? 30 : bm <= 660 ? 20 : bm <= 720 ? 10 : 0;
  }
  if (wake) {
    const wm = toMin(wake);
    xp += wm <= 360 ? 30 : wm <= 420 ? 20 : wm <= 480 ? 10 : 0;
  }
  if ((hours ?? 0) >= 7) xp += 20;
  return xp;
}

/** Hours between bedtime and wake time (wraps past midnight), to the nearest quarter hour. */
export function hoursBetween(bedtime: string, wake: string) {
  const d = (toMin(wake) - toMin(bedtime) + 1440) % 1440;
  return Math.round((d / 60) * 4) / 4;
}

/** Total XP needed to reach a level: L2 at 500, L3 at 1,500, L4 at 3,000 … each level takes 500 more than the last. */
export const xpForLevel = (level: number) => 250 * level * (level - 1);

const TITLES = ["Rookie", "Rookie", "Rookie", "Grinder", "Grinder", "Locked In", "Locked In", "Machine", "Machine", "Elite", "Elite", "Legend"];
export const levelTitle = (level: number) => (level >= 20 ? "Mythic" : TITLES[Math.min(level, TITLES.length - 1)]);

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
