"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { Flame, Trophy } from "lucide-react";
import { CHALLENGE_DAYS } from "@/lib/challenge";
import { CountFromZero, fireConfetti, haptic } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

const MILESTONES: Record<number, string> = {
  1: "Day one done. The hardest part is starting.",
  7: "One week in. Most people never make it here.",
  10: "Double digits.",
  25: "A quarter of the way. This is a habit now.",
  40: "Halfway there. Don't look back.",
  50: "Fifty days. You're not the same person.",
  60: "Sixty. The finish line can see you.",
  75: "Seventy-five days. Generational.",
  80: "80 days. No days off. You did it.",
};

/**
 * Full-screen moment when the day's core standard flips to complete.
 * Milestone days get a bigger show.
 */
export function LockInCelebration({
  open, onClose, day, streak, perfect,
}: { open: boolean; onClose: () => void; day: number; streak: number; perfect: boolean }) {
  const milestone = MILESTONES[day];

  React.useEffect(() => {
    if (!open) return;
    haptic([20, 40, 30]);
    fireConfetti({ count: milestone ? 260 : 170, origin: { x: 0.5, y: 0.42 } });
    const extra = milestone
      ? [
          setTimeout(() => fireConfetti({ count: 120, origin: { x: 0.15, y: 0.6 }, spread: 0.7 }), 350),
          setTimeout(() => fireConfetti({ count: 120, origin: { x: 0.85, y: 0.6 }, spread: 0.7 }), 650),
        ]
      : [];
    return () => extra.forEach(clearTimeout);
  }, [open, milestone]);

  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-lg data-[state=open]:animate-[rise_0.25s_ease-out]" />
        <D.Content className="fixed inset-0 z-[80] flex flex-col items-center justify-center px-8 text-center outline-none" onClick={onClose}>
          <div className="pointer-events-none absolute left-1/2 top-[42%] size-[30rem] rounded-full bg-[radial-gradient(closest-side,rgba(44,245,139,0.3),transparent)] animate-[glow_3s_ease-in-out_infinite]" />

          {/* animated check badge */}
          <div className="relative animate-zoom">
            <span className="absolute inset-0 rounded-full border-4 border-volt animate-burst" />
            <span className="absolute inset-0 rounded-full border-2 border-volt/60 animate-burst [animation-delay:0.2s]" />
            <div className="grid size-28 place-items-center rounded-full bg-volt shadow-[0_0_60px_rgba(44,245,139,0.6)]">
              <svg viewBox="0 0 24 24" className="size-14" fill="none" stroke="#0a0a0a" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" strokeDasharray={48} className="animate-draw" />
              </svg>
            </div>
          </div>

          <p className="relative mt-8 text-[11px] font-semibold uppercase tracking-[0.3em] text-volt animate-rise [animation-delay:0.25s]">
            {milestone ? "Milestone unlocked" : perfect ? "Perfect day" : "Core standard complete"}
          </p>
          <D.Title className="relative mt-2 font-display text-6xl font-black italic leading-[0.9] animate-rise [animation-delay:0.35s]">
            Day {day}
            <br />
            <span className="text-volt">locked in.</span>
          </D.Title>
          <D.Description className="relative mt-4 max-w-xs text-muted animate-rise [animation-delay:0.45s]">
            {milestone ?? (perfect ? "Every single box. Core and lifestyle." : "Every core standard done. That's how it's built.")}
          </D.Description>

          <div className="relative mt-8 grid w-full max-w-xs grid-cols-2 gap-3 animate-rise [animation-delay:0.55s]">
            <div className="rounded-2xl border border-flame/30 bg-flame/10 py-3">
              <Flame className="mx-auto size-5 text-flame animate-float" />
              <p className="mt-1 font-display text-4xl font-black text-flame tabular">
                <CountFromZero value={streak} />
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Day streak</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface py-3">
              <Trophy className="mx-auto size-5 text-volt animate-float [animation-delay:0.4s]" />
              <p className="mt-1 font-display text-4xl font-black tabular">
                <CountFromZero value={Math.max(0, CHALLENGE_DAYS - day)} />
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Days to go</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className={cn(
              "relative mt-10 h-14 overflow-hidden rounded-full bg-volt px-10 font-bold text-black shadow-[0_0_40px_rgba(44,245,139,0.4)] transition active:scale-95 animate-rise [animation-delay:0.7s]",
            )}
          >
            <span className="relative z-10">Keep stacking →</span>
            <span className="absolute inset-y-0 left-0 w-1/3 bg-white/40 blur-md animate-shine" />
          </button>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
