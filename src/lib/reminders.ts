import type { NotificationPrefs, ReminderKey, ReminderPref } from "./api/types";

export const REMINDERS: { key: ReminderKey; label: string; description: string; default: ReminderPref }[] = [
  { key: "morning", label: "Morning routine", description: "Water, bed, no-scroll start.", default: { on: true, time: "07:00" } },
  { key: "workout", label: "Workouts", description: "Nudge to get session #2 in.", default: { on: true, time: "12:00" } },
  { key: "reading", label: "Reading", description: "10 pages before the night gets away.", default: { on: false, time: "19:00" } },
  { key: "unfinished", label: "Unfinished tasks", description: "Only if your day isn't locked in yet.", default: { on: true, time: "20:30" } },
  { key: "journal", label: "Evening journal", description: "Reflect before bed.", default: { on: true, time: "21:30" } },
  { key: "milestones", label: "Friend milestones", description: "When your squad hits big numbers.", default: { on: true, time: "00:00" } },
];

export const REMINDER_COPY: Record<ReminderKey, { title: string; body: string }> = {
  morning: { title: "Rise and lock in", body: "Make the bed, start your water, and stay off social for 30 minutes." },
  workout: { title: "Workout check", body: "Two 45s, one outside, 3 hours apart. Where are you at?" },
  reading: { title: "10 pages", body: "Nonfiction. Real pages. Knock it out now." },
  unfinished: { title: "Your day isn't locked in yet", body: "Open 80 HARD and close it out." },
  journal: { title: "Journal time", body: "A few honest lines before bed." },
  milestones: { title: "Squad update", body: "Someone in your squad just hit a milestone." },
};

export function resolvePrefs(prefs: NotificationPrefs | undefined): Record<ReminderKey, ReminderPref> {
  const out = {} as Record<ReminderKey, ReminderPref>;
  for (const r of REMINDERS) out[r.key] = { ...r.default, ...(prefs?.reminders?.[r.key] ?? {}) };
  return out;
}

