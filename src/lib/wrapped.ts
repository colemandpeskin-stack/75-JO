import { addDays, diffDays } from "./dates";
import type { Crown, DayStat, Member } from "./api/types";

export interface WeekLine {
  userId: string;
  name: string;
  avatar: string | null;
  avg: number; // average completion over the 7 days (missing days count as 0)
  fullDays: number;
  perfectDays: number;
  minutes: number;
  workouts: number;
  pages: number;
  crowns: number;
  crownRun: number; // longest back-to-back crowns inside the week
  jo: number;
  prevAvg: number | null;
}

export interface WeekWrapped {
  week: number;
  start: string;
  end: string;
  lines: WeekLine[]; // ranked by avg
  squadAvg: number;
  fullDays: number;
  possibleDays: number;
  totalMinutes: number;
  totalPages: number;
  totalCrowns: number;
  totalJo: number;
}

/** Number of fully finished challenge weeks (week 1 = days 1–7). */
export function completedWeeks(groupStart: string, today: string, totalDays: number) {
  if (today <= groupStart) return 0;
  const elapsed = Math.min(diffDays(today, groupStart), totalDays); // days fully behind us
  return Math.floor(elapsed / 7);
}

function avgOver(stats: DayStat[], userId: string, from: string) {
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    const s = stats.find((x) => x.user_id === userId && x.log_date === d);
    sum += s ? Number(s.completion) : 0;
  }
  return sum / 7;
}

export function buildWeek(week: number, groupStart: string, members: Member[], stats: DayStat[], crowns: Crown[]): WeekWrapped {
  const start = addDays(groupStart, (week - 1) * 7);
  const end = addDays(start, 6);
  const inWeek = (d: string) => d >= start && d <= end;

  const lines = members.map((m): WeekLine => {
    const days = stats.filter((s) => s.user_id === m.user_id && inWeek(s.log_date));
    const myCrowns = crowns.filter((c) => c.user_id === m.user_id && inWeek(c.log_date)).map((c) => c.log_date);
    let run = 0;
    let best = 0;
    for (let i = 0; i < 7; i++) {
      if (myCrowns.includes(addDays(start, i))) best = Math.max(best, ++run);
      else run = 0;
    }
    return {
      userId: m.user_id,
      name: m.profile.display_name ?? m.profile.username ?? "Squad member",
      avatar: m.profile.avatar_url,
      avg: avgOver(stats, m.user_id, start),
      fullDays: days.filter((d) => d.core_complete).length,
      perfectDays: days.filter((d) => Number(d.completion) >= 100).length,
      minutes: days.reduce((a, d) => a + d.workout_minutes, 0),
      workouts: days.reduce((a, d) => a + d.workouts, 0),
      pages: days.reduce((a, d) => a + d.pages, 0),
      crowns: myCrowns.length,
      crownRun: best,
      jo: days.reduce((a, d) => a + (d.jo ?? 0), 0),
      prevAvg: week > 1 ? avgOver(stats, m.user_id, addDays(start, -7)) : null,
    };
  });
  lines.sort((a, b) => b.avg - a.avg || b.fullDays - a.fullDays);

  return {
    week, start, end, lines,
    squadAvg: lines.length ? lines.reduce((a, l) => a + l.avg, 0) / lines.length : 0,
    fullDays: lines.reduce((a, l) => a + l.fullDays, 0),
    possibleDays: lines.length * 7,
    totalMinutes: lines.reduce((a, l) => a + l.minutes, 0),
    totalPages: lines.reduce((a, l) => a + l.pages, 0),
    totalCrowns: lines.reduce((a, l) => a + l.crowns, 0),
    totalJo: lines.reduce((a, l) => a + l.jo, 0),
  };
}

export const topBy = <T,>(list: T[], key: (x: T) => number) => [...list].sort((a, b) => key(b) - key(a))[0];
