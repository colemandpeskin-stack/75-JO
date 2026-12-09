import { addDays, diffDays } from "./dates";
import type { Crown } from "./api/types";

/**
 * Weekly crown wheel. Week k's wheel opens on challenge day 7k and counts the
 * crowns from the days before it: week 1 = days 1–6, week 2 = days 7–13, ...
 * (day 7's crown counts toward week 2). Mirrors spin_crown_wheel in SQL.
 */
export const wheelSpinDay = (start: string, week: number) => addDays(start, 7 * week - 1);

export function wheelWindow(start: string, week: number) {
  const spin = wheelSpinDay(start, week);
  return { from: week === 1 ? start : addDays(spin, -7), to: addDays(spin, -1), spin };
}

/** The wheel week whose spin day is today or most recently passed (0 = none yet). */
export function latestWheelWeek(start: string, today: string, totalDays: number) {
  const dayNum = diffDays(today, start) + 1;
  const w = Math.floor(dayNum / 7);
  return w >= 1 && 7 * w <= totalDays ? w : 0;
}

/** The week whose crowns are being raced for right now. */
export function raceWeek(start: string, today: string) {
  const dayNum = diffDays(today, start) + 1;
  return Math.max(1, Math.floor(dayNum / 7) + 1);
}

export function weekStanding(crowns: Crown[], start: string, week: number) {
  const { from, to, spin } = wheelWindow(start, week);
  const inWin = crowns.filter((c) => c.log_date >= from && c.log_date <= to);
  const counts = new Map<string, number>();
  for (const c of inWin) counts.set(c.user_id, (counts.get(c.user_id) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  const winners = max > 0 ? [...counts].filter(([, n]) => n === max).map(([u]) => u) : [];
  return { from, to, spin, counts, max, winners, settled: inWin.every((c) => c.final) };
}

/** "6:42 AM" from seconds after local midnight (their own clock). */
export function localClock(sec: number) {
  if (sec >= 86400) return "after midnight";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
