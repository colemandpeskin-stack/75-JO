"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { Flame } from "lucide-react";
import { useApp } from "./app-provider";
import { CHALLENGE_DAYS } from "@/lib/challenge";
import { diffDays, formatDate } from "@/lib/dates";
import { BeforeAfter, resolvePair, type Frame } from "@/components/progress/transformation";

const SEEN_KEY = "lockin-quote-day";

export const QUOTES = [
  "Win the morning, win the day.",
  "Discipline is choosing what you want most over what you want now.",
  "Nobody's coming to do it for you. Get up.",
  "You don't have to feel like it. You just have to do it.",
  "Motivation gets you started. Habits keep you going.",
  "The version of you that finishes this is built today.",
  "Small reps, every day, for 75 days. That's the whole secret.",
  "Hard choices, easy life. Easy choices, hard life.",
  "Your squad is watching. Give them something to chase.",
  "Comfort is the enemy of progress.",
  "One day or day one. You already chose.",
  "Don't negotiate with the version of you that wants to quit.",
  "Be the one who shows up when it's raining.",
  "The work doesn't care how you feel. Do it anyway.",
  "Lock in now so you never have to start over.",
  "Pain is temporary. The streak is forever.",
  "You've survived 100% of your hardest days so far.",
  "Earn the sleep tonight.",
  "Every box you check is a promise you kept to yourself.",
  "Average is a choice. So is great.",
  "Stack the days. The results will follow.",
  "Do it tired. Do it sore. Do it anyway.",
  "The best time to quit was never.",
  "Be stronger than your excuses.",
  "Show up for the person you're becoming.",
  "It's not supposed to be easy. That's why it works.",
  "Make your future self proud before lunch.",
  "Outwork your doubts.",
  "Consistency beats intensity. Today, bring both.",
  "If it doesn't challenge you, it won't change you.",
  "They'll call it luck. You'll know it was 75 days of this.",
  "You're one workout away from a better mood.",
  "Drink the water. Read the pages. Make the bed. Be dangerous.",
  "Champions are made on the days nobody's watching.",
  "Fall in love with the process, not the outcome.",
  "Today's sweat is tomorrow's confidence.",
  "Keep the promise. Even the small ones. Especially the small ones.",
  "The hardest step is out the door. Take it.",
  "Prove the chirps wrong.",
  "You're not behind. You're building.",
];

/**
 * Full-screen quote the first time the app is opened each day. On some days
 * (every 7th, plus about 1 in 3 at random) it also shows your first progress
 * photo vs. your latest.
 */
export function DailyQuote() {
  const { api, today, phase, day, me } = useApp();
  const [open, setOpen] = React.useState(false);
  const [quote, setQuote] = React.useState("");
  const [glow, setGlow] = React.useState<{ first: Frame; last: Frame } | null>(null);
  const start = me.challenge?.start_date ?? me.group?.start_date ?? null;

  React.useEffect(() => {
    if (localStorage.getItem(SEEN_KEY) === today) return;
    localStorage.setItem(SEEN_KEY, today);
    setQuote(QUOTES[Math.floor(Math.random() * QUOTES.length)]!);
    setOpen(true);
    if (phase === "upcoming" || !me.challenge || (day % 7 !== 0 && Math.random() > 0.35)) return;
    (async () => {
      const photos = await api.listPhotos();
      if (photos.length < 2) return;
      const pair = resolvePair(photos, me.settings.slider);
      if (!pair) return;
      const urls = await api.photoUrls([pair.before.storage_path, pair.after.storage_path]);
      const first = urls[pair.before.storage_path];
      const last = urls[pair.after.storage_path];
      if (first && last) setGlow({ first: { date: pair.before.log_date, url: first }, last: { date: pair.after.log_date, url: last } });
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const headline =
    phase === "upcoming" && start
      ? `${diffDays(start, today)} day${diffDays(start, today) === 1 ? "" : "s"} until lock-in`
      : phase === "finished"
        ? "75 days done"
        : `Day ${day} of ${CHALLENGE_DAYS}`;

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md data-[state=open]:animate-[rise_0.3s_ease-out]" />
        <D.Content
          className="fixed inset-0 z-[70] flex flex-col items-center overflow-y-auto px-8 py-10 text-center outline-none"
          onClick={() => setOpen(false)}
        >
          <div className="pointer-events-none absolute left-1/2 top-1/3 size-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(44,245,139,0.22),transparent)] animate-[glow_4s_ease-in-out_infinite]" />
          <div className="relative my-auto max-w-md animate-rise">
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.25em] text-volt">
              <Flame className="size-4 text-flame" /> {headline}
            </p>
            <p className="mt-1 text-xs text-muted">{formatDate(today, { weekday: "long", month: "long", day: "numeric" })}</p>
            <D.Title
              className={
                glow
                  ? "mt-6 font-display text-[1.9rem] font-black italic uppercase leading-[0.95] tracking-tight sm:text-5xl"
                  : "mt-8 font-display text-[2.6rem] font-black italic uppercase leading-[0.95] tracking-tight sm:text-6xl"
              }
            >
              {`“${quote}”`.split(" ").map((w, i) => (
                <span key={i} className="inline-block animate-[word_0.55s_cubic-bezier(0.2,0.8,0.2,1)_both]" style={{ animationDelay: `${0.25 + i * 0.07}s` }}>
                  {w}&nbsp;
                </span>
              ))}
            </D.Title>
            <D.Description className="sr-only">Daily motivation</D.Description>
            {glow && start && (
              <div className="mx-auto mt-7 w-full max-w-[17rem] animate-[rise_0.6s_ease-out_both]" style={{ animationDelay: "0.9s" }}>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">
                  Day {diffDays(glow.first.date, start) + 1} <span className="text-volt">→</span> Day {diffDays(glow.last.date, start) + 1}
                </p>
                <BeforeAfter
                  intro
                  before={glow.first.url}
                  after={glow.last.url}
                  beforeLabel={`Day ${diffDays(glow.first.date, start) + 1}`}
                  afterLabel="Now"
                  className="border border-line shadow-[0_0_40px_rgba(44,245,139,0.15)]"
                />
                <p className="mt-2 text-[11px] text-dim">Look how far you&apos;ve come. Drag to compare.</p>
              </div>
            )}
            <button
              onClick={() => setOpen(false)}
              className="mt-8 inline-flex h-14 items-center justify-center rounded-full bg-volt px-10 font-bold text-black shadow-[0_0_40px_rgba(44,245,139,0.35)] transition active:scale-95"
              autoFocus
            >
              {phase === "upcoming" ? "Get ready" : "Win the day"} →
            </button>
            <p className="mt-4 text-[11px] text-dim">See you tomorrow with a new one.</p>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
