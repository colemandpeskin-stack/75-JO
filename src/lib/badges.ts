import { CHALLENGE_DAYS, computeMemberStats, endDate } from "./challenge";
import { addDays, diffDays } from "./dates";
import type { Crown, DayStat } from "./api/types";

export type Tier = "bronze" | "silver" | "gold" | "legend";

export interface BadgeDef {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  tier: Tier;
  /** Target for the progress bar (earned when value >= goal). */
  goal: number;
  value: (c: BadgeCtx) => number;
}

export interface BadgeCtx {
  days: DayStat[]; // this member's days inside their challenge, oldest first
  start: string;
  today: string;
  crowns: Crown[]; // this member's crowns
  longestStreak: number;
  fullDays: number;
  workouts: number;
  minutes: number;
  pages: number;
  isMvp: boolean;
}

export interface BadgeResult {
  def: BadgeDef;
  earned: boolean;
  value: number;
  progress: number; // 0..1
}

function longestRun(days: DayStat[], start: string, today: string, ok: (d: DayStat) => boolean) {
  const map = new Map(days.map((d) => [d.log_date, d]));
  const last = today > endDate(start) ? endDate(start) : today;
  let run = 0;
  let best = 0;
  for (let d = start; d <= last; d = addDays(d, 1)) {
    const s = map.get(d);
    if (s && ok(s)) run++;
    else if (s?.excused) continue;
    else if (d !== today) run = 0;
    best = Math.max(best, run);
  }
  return best;
}

function missedDays(c: BadgeCtx) {
  const map = new Map(c.days.map((d) => [d.log_date, d]));
  const last = c.today > endDate(c.start) ? endDate(c.start) : addDays(c.today, -1);
  const missed: string[] = [];
  for (let d = c.start; d <= last; d = addDays(d, 1)) {
    const s = map.get(d);
    if (!s?.core_complete && !s?.excused) missed.push(d);
  }
  return missed;
}

const perfect = (d: DayStat) => Number(d.completion) >= 100;

export const BADGES: BadgeDef[] = [
  // getting started
  { id: "day1", emoji: "🌱", name: "Day One", desc: "Complete your first full day", tier: "bronze", goal: 1, value: (c) => c.fullDays },
  { id: "perfect1", emoji: "💯", name: "Perfectionist", desc: "Hit 100%: every core and lifestyle box", tier: "bronze", goal: 1, value: (c) => c.days.filter(perfect).length },
  { id: "crown1", emoji: "👑", name: "Crowned", desc: "Be first in the squad to finish lift, cardio and an hour of work", tier: "silver", goal: 1, value: (c) => c.crowns.length },

  // streaks
  { id: "streak3", emoji: "🔥", name: "Warmed Up", desc: "3-day streak", tier: "bronze", goal: 3, value: (c) => c.longestStreak },
  { id: "streak7", emoji: "⚡", name: "On Fire", desc: "7-day streak", tier: "silver", goal: 7, value: (c) => c.longestStreak },
  { id: "streak14", emoji: "🔒", name: "Locked In", desc: "14-day streak", tier: "silver", goal: 14, value: (c) => c.longestStreak },
  { id: "streak30", emoji: "🤖", name: "Machine", desc: "30-day streak", tier: "gold", goal: 30, value: (c) => c.longestStreak },
  { id: "streak50", emoji: "🚀", name: "Unstoppable", desc: "50-day streak", tier: "gold", goal: 50, value: (c) => c.longestStreak },
  { id: "finisher", emoji: "🏆", name: "Legend", desc: `Complete all ${CHALLENGE_DAYS} days`, tier: "legend", goal: CHALLENGE_DAYS, value: (c) => c.fullDays },

  // perfection
  { id: "perfect7", emoji: "💎", name: "Flawless Week", desc: "7 days of 100% in a row", tier: "gold", goal: 7, value: (c) => longestRun(c.days, c.start, c.today, perfect) },
  { id: "perfect25", emoji: "🧹", name: "Clean Sweep", desc: "25 days at 100%", tier: "gold", goal: 25, value: (c) => c.days.filter(perfect).length },

  // crowns
  { id: "crown5", emoji: "🫅", name: "Royalty", desc: "Win the daily crown 5 times", tier: "gold", goal: 5, value: (c) => c.crowns.length },
  { id: "crown15", emoji: "🏰", name: "Dynasty", desc: "Win the daily crown 15 times", tier: "legend", goal: 15, value: (c) => c.crowns.length },
  {
    id: "earlybird", emoji: "🌅", name: "Early Riser", desc: "Win a crown finishing before 9 AM your time", tier: "silver", goal: 1,
    value: (c) => c.crowns.filter((x) => x.local_sec < 9 * 3600).length,
  },

  // training
  { id: "work50", emoji: "💪", name: "Iron Will", desc: "Log 50 workouts", tier: "silver", goal: 50, value: (c) => c.workouts },
  { id: "work120", emoji: "🦍", name: "Gym Rat", desc: "Log 120 workouts", tier: "gold", goal: 120, value: (c) => c.workouts },
  { id: "minutes", emoji: "⏱️", name: "Grinder", desc: "5,000 total workout minutes", tier: "gold", goal: 5000, value: (c) => c.minutes },
  { id: "overtime", emoji: "🥵", name: "Overtime", desc: "150+ workout minutes in one day", tier: "bronze", goal: 1, value: (c) => c.days.filter((d) => d.workout_minutes >= 150).length },

  // mind
  { id: "pages250", emoji: "📚", name: "Bookworm", desc: "Read 250 pages", tier: "silver", goal: 250, value: (c) => c.pages },
  { id: "pages800", emoji: "🎓", name: "Scholar", desc: "Read 800 pages", tier: "gold", goal: 800, value: (c) => c.pages },

  // grit
  { id: "halfway", emoji: "⛰️", name: "Halfway Hero", desc: `${CHALLENGE_DAYS / 2} full days`, tier: "gold", goal: CHALLENGE_DAYS / 2, value: (c) => c.fullDays },
  {
    id: "comeback", emoji: "🦅", name: "Comeback Kid", desc: "Miss a day, then lock in the very next one", tier: "bronze", goal: 1,
    value: (c) => {
      const done = new Set(c.days.filter((d) => d.core_complete).map((d) => d.log_date));
      return missedDays(c).filter((d) => done.has(addDays(d, 1))).length;
    },
  },
  {
    id: "nodaysoff", emoji: "🧊", name: "No Days Off", desc: "14+ days in without missing a single one", tier: "gold", goal: 14,
    value: (c) => (missedDays(c).length ? 0 : Math.max(0, diffDays(c.today > endDate(c.start) ? endDate(c.start) : c.today, c.start))),
  },
  { id: "mvp", emoji: "🥇", name: "Squad MVP", desc: "Hold the best overall score in the squad (live)", tier: "legend", goal: 1, value: (c) => (c.isMvp ? 1 : 0) },
];

export const TIER_STYLE: Record<Tier, { ring: string; bg: string; label: string }> = {
  bronze: { ring: "from-[#c98b5a] via-[#f1c39b] to-[#8a5a35]", bg: "from-[#3a2516] to-[#1d130b]", label: "Bronze" },
  silver: { ring: "from-[#9aa4b2] via-[#f4f7fb] to-[#6b7380]", bg: "from-[#262a31] to-[#14161a]", label: "Silver" },
  gold: { ring: "from-[#d9a400] via-[#ffe680] to-[#a37400]", bg: "from-[#3a2e05] to-[#1c1603]", label: "Gold" },
  legend: { ring: "from-[#2cf58b] via-[#a78bfa] to-[#ff6b1a]", bg: "from-[#16202a] to-[#0d0f14]", label: "Legendary" },
};

export interface MemberAwards {
  userId: string;
  results: BadgeResult[];
  earned: BadgeResult[];
  crowns: number;
}

/** Badges for every member of the squad, computed from data everyone can already see. */
export function computeAwards(members: { user_id: string; start_date: string | null }[], stats: DayStat[], crowns: Crown[], groupStart: string, today: string): MemberAwards[] {
  const base = members.map((m) => {
    const start = m.start_date ?? groupStart;
    const s = computeMemberStats(m.user_id, stats, start, today);
    return { m, start, s };
  });
  const eligible = base.filter((b) => b.s.elapsed >= 3);
  const best = eligible.length >= 2 ? Math.max(...eligible.map((b) => b.s.overall)) : Infinity;

  return base.map(({ m, start, s }) => {
    const days = stats
      .filter((d) => d.user_id === m.user_id && d.log_date >= start && d.log_date <= endDate(start))
      .sort((a, b) => a.log_date.localeCompare(b.log_date));
    const mine = crowns.filter((c) => c.user_id === m.user_id);
    const ctx: BadgeCtx = {
      days, start, today, crowns: mine,
      longestStreak: s.longestStreak, fullDays: s.fullDays, workouts: s.workouts, minutes: s.workoutMinutes, pages: s.pages,
      isMvp: s.elapsed >= 3 && s.overall > 0 && s.overall === best,
    };
    const results = BADGES.map((def) => {
      const value = def.value(ctx);
      return { def, value, earned: value >= def.goal, progress: Math.min(1, value / def.goal) };
    });
    return { userId: m.user_id, results, earned: results.filter((r) => r.earned), crowns: mine.length };
  });
}
