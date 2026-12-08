"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { Flame } from "lucide-react";
import { useApp } from "./app-provider";
import { CHALLENGE_DAYS } from "@/lib/challenge";
import { diffDays, formatDate } from "@/lib/dates";

const SEEN_KEY = "lockin-quote-day";

export const QUOTES = [
  "Win the morning, win the day.",
  "Discipline is choosing what you want most over what you want now.",
  "Nobody's coming to do it for you. Get up.",
  "You don't have to feel like it. You just have to do it.",
  "Motivation gets you started. Habits keep you going.",
  "The version of you that finishes this is built today.",
  "Small reps, every day, for 80 days. That's the whole secret.",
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
  "They'll call it luck. You'll know it was 80 days of this.",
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

/** Full-screen quote the first time the app is opened each day. */
export function DailyQuote() {
  const { today, phase, day, me } = useApp();
  const [open, setOpen] = React.useState(false);
  const [quote, setQuote] = React.useState("");

  React.useEffect(() => {
    if (localStorage.getItem(SEEN_KEY) === today) return;
    localStorage.setItem(SEEN_KEY, today);
    setQuote(QUOTES[Math.floor(Math.random() * QUOTES.length)]!);
    setOpen(true);
  }, [today]);

  const start = me.challenge?.start_date ?? me.group?.start_date ?? null;
  const headline =
    phase === "upcoming" && start
      ? `${diffDays(start, today)} day${diffDays(start, today) === 1 ? "" : "s"} until lock-in`
      : phase === "finished"
        ? "80 days done"
        : `Day ${day} of ${CHALLENGE_DAYS}`;

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md data-[state=open]:animate-[rise_0.3s_ease-out]" />
        <D.Content
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden px-8 text-center outline-none"
          onClick={() => setOpen(false)}
        >
          <div className="pointer-events-none absolute left-1/2 top-1/3 size-[36rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(44,245,139,0.22),transparent)] animate-[glow_4s_ease-in-out_infinite]" />
          <div className="relative max-w-md animate-rise">
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.25em] text-volt">
              <Flame className="size-4 text-flame" /> {headline}
            </p>
            <p className="mt-1 text-xs text-muted">{formatDate(today, { weekday: "long", month: "long", day: "numeric" })}</p>
            <D.Title className="mt-8 font-display text-[2.6rem] font-black italic uppercase leading-[0.95] tracking-tight sm:text-6xl">
              {`“${quote}”`.split(" ").map((w, i) => (
                <span key={i} className="inline-block animate-[word_0.55s_cubic-bezier(0.2,0.8,0.2,1)_both]" style={{ animationDelay: `${0.25 + i * 0.07}s` }}>
                  {w}&nbsp;
                </span>
              ))}
            </D.Title>
            <D.Description className="sr-only">Daily motivation</D.Description>
            <button
              onClick={() => setOpen(false)}
              className="mt-10 inline-flex h-14 items-center justify-center rounded-full bg-volt px-10 font-bold text-black shadow-[0_0_40px_rgba(44,245,139,0.35)] transition active:scale-95"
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
