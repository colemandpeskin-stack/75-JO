import type { Workout } from "./api/types";

/** Side squads (e.g. a hometown group): open-ended points leaderboard. Mirrors public.points_calc(). */
export const POINT_RULES = [
  { key: "fitness", emoji: "💪", label: "Fitness", rule: "1 pt per 10 min of any workout", max: 12 },
  { key: "work", emoji: "🧠", label: "Productive work", rule: "1 pt per 15 min", max: 12 },
  { key: "reading", emoji: "📖", label: "Reading", rule: "1 pt per 5 pages", max: 6 },
  { key: "bed", emoji: "🛏️", label: "Bed made", rule: "3 pts with a photo", max: 3 },
  { key: "nutrition", emoji: "🥗", label: "Nutrition", rule: "Rate your eating 1–5, that's your points", max: 5 },
] as const;
export const DAILY_MAX = POINT_RULES.reduce((a, r) => a + r.max, 0); // 38

export type PointKey = (typeof POINT_RULES)[number]["key"];
export type Points = Record<PointKey, number> & { total: number };

export function dayPoints(input: {
  workouts: Pick<Workout, "duration_min">[];
  study_min: number;
  pages: number;
  bedWithPhoto: boolean;
  nutritionRating: number | null;
}): Points {
  const mins = input.workouts.reduce((a, w) => a + w.duration_min, 0);
  const fitness = Math.min(12, Math.floor(mins / 10));
  const work = Math.min(12, Math.floor((input.study_min || 0) / 15));
  const reading = Math.min(6, Math.floor((input.pages || 0) / 5));
  const bed = input.bedWithPhoto ? 3 : 0;
  const nutrition = Math.max(0, Math.min(5, input.nutritionRating ?? 0));
  return { fitness, work, reading, bed, nutrition, total: fitness + work + reading + bed + nutrition };
}

export const NUTRITION_LABELS = ["", "Rough", "Meh", "Okay", "Good", "Dialed in"];

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function weekStart(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}
