"use client";
import * as React from "react";
import { ChevronsLeftRight, Pause, Play } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/misc";
import { diffDays, formatDate } from "@/lib/dates";
import type { Photo } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export type Frame = { date: string; url: string };

/** One frame per day (the last photo taken that day), oldest first. */
export function framesFrom(photos: Photo[], urls: Record<string, string>): Frame[] {
  const byDay = new Map<string, string>();
  for (const p of [...photos].sort((a, b) => a.log_date.localeCompare(b.log_date) || a.created_at.localeCompare(b.created_at))) {
    const url = urls[p.storage_path];
    if (url) byDay.set(p.log_date, url);
  }
  return [...byDay.entries()].map(([date, url]) => ({ date, url }));
}

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/**
 * Drag-to-reveal before/after. `intro` plays a one-time wipe from before → after.
 * Vertical swipes still scroll the page; horizontal drags move the divider.
 */
export function BeforeAfter({
  before,
  after,
  beforeLabel,
  afterLabel,
  intro,
  className,
}: {
  before: string;
  after: string;
  beforeLabel: string;
  afterLabel: string;
  intro?: boolean;
  className?: string;
}) {
  const [pos, setPos] = React.useState(intro ? 100 : 50);
  const ref = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);
  const anim = React.useRef<number | null>(null);

  const stop = () => {
    if (anim.current) cancelAnimationFrame(anim.current);
    anim.current = null;
  };

  React.useEffect(() => {
    if (!intro) return;
    // hold on "before", wipe to "after", settle in the middle
    const keys = [
      { t: 0, v: 100 },
      { t: 900, v: 100 },
      { t: 2300, v: 0 },
      { t: 2900, v: 0 },
      { t: 3700, v: 50 },
    ];
    const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
    let t0: number | null = null;
    const tick = (now: number) => {
      t0 ??= now;
      const t = now - t0;
      const i = keys.findIndex((k) => k.t > t);
      if (i === -1) {
        setPos(50);
        anim.current = null;
        return;
      }
      const a = keys[i - 1]!;
      const b = keys[i]!;
      setPos(a.v + (b.v - a.v) * ease((t - a.t) / (b.t - a.t)));
      anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
    return stop;
  }, [intro]);

  const move = (x: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos(clamp(((x - r.left) / r.width) * 100));
  };

  return (
    <div
      ref={ref}
      className={cn("relative aspect-[3/4] cursor-ew-resize select-none overflow-hidden rounded-2xl bg-surface-2", className)}
      style={{ touchAction: "pan-y" }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        stop();
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && move(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt={afterLabel} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={before}
        alt={beforeLabel}
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      />
      <span className={cn("absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-opacity", pos < 15 && "opacity-0")}>
        {beforeLabel}
      </span>
      <span className={cn("absolute right-2 top-2 rounded-full bg-volt px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-black transition-opacity", pos > 85 && "opacity-0")}>
        {afterLabel}
      </span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_12px_rgba(0,0,0,0.6)]" style={{ left: `${pos}%` }}>
        <span className="absolute top-1/2 left-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black shadow-lg">
          <ChevronsLeftRight className="size-5" />
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(pos)}
        onChange={(e) => {
          stop();
          setPos(Number(e.target.value));
        }}
        className="sr-only"
        aria-label={`Compare ${beforeLabel} and ${afterLabel}`}
      />
    </div>
  );
}

/** Scrub (or play) through every day that has a photo. */
export function DayScrubber({ frames, start }: { frames: Frame[]; start: string }) {
  const [i, setI] = React.useState(frames.length - 1);
  const [playing, setPlaying] = React.useState(false);
  const idx = Math.min(i, frames.length - 1);

  React.useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setI((n) => {
        if (n >= frames.length - 1) {
          setPlaying(false);
          return n;
        }
        return n + 1;
      });
    }, 450);
    return () => clearInterval(t);
  }, [playing, frames.length]);

  const f = frames[idx]!;
  return (
    <div>
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface-2">
        {frames.map((fr, n) => (
          // all frames stay mounted so scrubbing is instant
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={fr.date}
            src={fr.url}
            alt={`Day ${diffDays(fr.date, start) + 1}`}
            className={cn("absolute inset-0 h-full w-full object-cover transition-opacity duration-150", n === idx ? "opacity-100" : "opacity-0")}
          />
        ))}
        <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
          Day {diffDays(f.date, start) + 1} · {formatDate(f.date)}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={() => {
            if (!playing && idx >= frames.length - 1) setI(0);
            setPlaying((p) => !p);
          }}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-volt text-black active:scale-95"
          aria-label={playing ? "Pause" : "Play time-lapse"}
        >
          {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </button>
        <input
          type="range"
          min={0}
          max={frames.length - 1}
          value={idx}
          onChange={(e) => {
            setPlaying(false);
            setI(Number(e.target.value));
          }}
          className="h-2 w-full cursor-pointer accent-[var(--color-volt,#2cf58b)]"
          aria-label="Choose a day"
        />
      </div>
      <div className="mt-1 flex justify-between pl-14 text-[10px] font-semibold uppercase tracking-wider text-dim">
        <span>Day {diffDays(frames[0]!.date, start) + 1}</span>
        <span>
          {idx + 1} / {frames.length} photos
        </span>
        <span>Day {diffDays(frames[frames.length - 1]!.date, start) + 1}</span>
      </div>
    </div>
  );
}

/** Progress → Photos: before/after slider + day-by-day scrubber. */
export function TransformationCard({ photos, urls, start }: { photos: Photo[]; urls: Record<string, string> ; start: string }) {
  const frames = React.useMemo(() => framesFrom(photos, urls), [photos, urls]);
  const [mode, setMode] = React.useState<"slide" | "days">("slide");
  const [a, setA] = React.useState(0);
  const [b, setB] = React.useState(-1);
  const dayOf = (f: Frame) => diffDays(f.date, start) + 1;

  if (frames.length < 2) {
    return (
      <Card id="transformation" className="p-4">
        <SectionTitle>Transformation</SectionTitle>
        <p className="text-sm text-muted">Add progress photos on at least two different days to slide between them.</p>
      </Card>
    );
  }
  const before = frames[Math.min(a, frames.length - 1)]!;
  const after = frames[b < 0 ? frames.length - 1 : Math.min(b, frames.length - 1)]!;

  return (
    <Card id="transformation" className="p-4">
      <SectionTitle>Transformation</SectionTitle>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "slide", label: "Before / After" },
          { value: "days", label: "Day by day" },
        ]}
      />
      <div className="mt-3">
        {mode === "slide" ? (
          <>
            <BeforeAfter before={before.url} after={after.url} beforeLabel={`Day ${dayOf(before)}`} afterLabel={`Day ${dayOf(after)}`} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: "Before", value: frames.indexOf(before), set: setA },
                { label: "After", value: frames.indexOf(after), set: setB },
              ].map((s) => (
                <select
                  key={s.label}
                  value={s.value}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm"
                  aria-label={`${s.label} photo`}
                >
                  {frames.map((f, n) => (
                    <option key={f.date} value={n}>
                      {s.label}: Day {dayOf(f)}
                    </option>
                  ))}
                </select>
              ))}
            </div>
            <p className="mt-2 text-xs text-dim">Drag the line. Starts with your first photo vs. your latest.</p>
          </>
        ) : (
          <DayScrubber frames={frames} start={start} />
        )}
      </div>
    </Card>
  );
}
