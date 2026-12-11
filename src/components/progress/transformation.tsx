"use client";
import * as React from "react";
import { Check, ChevronsLeftRight, Pause, Play, RefreshCw } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/app/app-provider";
import { Segmented } from "@/components/ui/misc";
import { diffDays, formatDate } from "@/lib/dates";
import type { Photo, Pose, SliderPrefs } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";

export type Frame = { date: string; url: string };

const byTime = (a: Photo, b: Photo) => a.log_date.localeCompare(b.log_date) || a.created_at.localeCompare(b.created_at);

/** Photos limited to one pose (if any are tagged with it), oldest first. */
export function posePool(photos: Photo[], pose?: Pose | null) {
  const all = [...photos].sort(byTime);
  if (!pose) return all;
  const tagged = all.filter((p) => p.pose === pose);
  return tagged.length ? tagged : all;
}

/** The two photos the slider should use, from the saved picks (falls back to first vs. latest). */
export function resolvePair(photos: Photo[], prefs?: SliderPrefs | null): { before: Photo; after: Photo } | null {
  const pool = posePool(photos, prefs?.pose);
  const find = (id?: string | null) => (id ? photos.find((p) => p.id === id) : undefined);
  const before = find(prefs?.before) ?? pool[0];
  const after = find(prefs?.after) ?? pool[pool.length - 1];
  if (!before || !after || before.id === after.id) return null;
  return { before, after };
}

/** One frame per day (the last photo that day, matching the pose if tagged), oldest first. */
export function framesFrom(photos: Photo[], urls: Record<string, string>, pose?: Pose | null): Frame[] {
  const byDay = new Map<string, string>();
  for (const p of posePool(photos, pose)) {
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

export const POSES: { value: Pose; label: string; emoji: string }[] = [
  { value: "relaxed", label: "Relaxed", emoji: "🧍" },
  { value: "flexed", label: "Flexed", emoji: "💪" },
];

/** Progress → Photos: before/after slider (your picks are saved) + day-by-day scrubber. */
export function TransformationCard({ photos, urls, start }: { photos: Photo[]; urls: Record<string, string>; start: string }) {
  const { api, me, refresh } = useApp();
  const toast = useToast();
  const [prefs, setPrefs] = React.useState<SliderPrefs>(me.settings.slider ?? {});
  const [mode, setMode] = React.useState<"slide" | "days">("slide");
  const [picking, setPicking] = React.useState<"before" | "after" | null>(null);
  const frames = React.useMemo(() => framesFrom(photos, urls, prefs.pose), [photos, urls, prefs.pose]);
  const dayOf = (date: string) => diffDays(date, start) + 1;

  async function save(next: SliderPrefs) {
    const prev = prefs;
    setPrefs(next);
    try {
      await api.updateSettings({ slider: next });
      await refresh();
    } catch (e) {
      setPrefs(prev);
      toast(errorMessage(e), "error");
    }
  }

  const days = new Set(photos.map((p) => p.log_date)).size;
  if (photos.length < 2) {
    return (
      <Card id="transformation" className="p-4">
        <SectionTitle>Transformation</SectionTitle>
        <p className="text-sm text-muted">Add at least two progress photos to slide between them.</p>
      </Card>
    );
  }
  const pair = resolvePair(photos, prefs);
  const tagged = photos.some((p) => p.pose);

  return (
    <Card id="transformation" className="scroll-mt-24 p-4">
      <SectionTitle>Transformation</SectionTitle>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "slide", label: "Before / After" },
          { value: "days", label: "Day by day" },
        ]}
      />

      <div className="mt-3 flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Pose</span>
        {[{ value: null, label: "Any", emoji: "" }, ...POSES].map((o) => (
          <button
            key={o.label}
            onClick={() => save({ pose: o.value, before: null, after: null })}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition active:scale-95",
              (prefs.pose ?? null) === o.value ? "border-volt bg-volt/15 text-volt" : "border-line text-muted hover:text-fg",
            )}
          >
            {o.emoji} {o.label}
          </button>
        ))}
      </div>
      {!tagged && <p className="mt-1.5 text-[11px] text-dim">Tip: tap a photo in the gallery to tag it Relaxed or Flexed.</p>}

      <div className="mt-3">
        {mode === "slide" ? (
          pair && urls[pair.before.storage_path] && urls[pair.after.storage_path] ? (
            <>
              <BeforeAfter
                before={urls[pair.before.storage_path]!}
                after={urls[pair.after.storage_path]!}
                beforeLabel={`Day ${dayOf(pair.before.log_date)}`}
                afterLabel={`Day ${dayOf(pair.after.log_date)}`}
              />
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(["before", "after"] as const).map((side) => {
                  const p = pair[side];
                  return (
                    <button
                      key={side}
                      onClick={() => setPicking(side)}
                      className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-1.5 text-left transition hover:border-volt/50 active:scale-[0.98]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={urls[p.storage_path]} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
                      <span className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">{side}</span>
                        <span className="block truncate text-sm font-semibold">
                          Day {dayOf(p.log_date)}
                          {side === "after" && !prefs.after ? " · latest" : ""}
                        </span>
                        <span className="text-[11px] text-volt">Change</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-dim">Drag the line. Your picks are saved and used for the daily pop-up too.</p>
            </>
          ) : (
            <p className="text-sm text-muted">Pick two different photos to compare.</p>
          )
        ) : frames.length >= 2 ? (
          <DayScrubber key={prefs.pose ?? "any"} frames={frames} start={start} />
        ) : (
          <p className="text-sm text-muted">
            {days < 2 ? "Add photos on at least two different days to scrub through them." : "Tag photos on at least two days with this pose, or choose Any."}
          </p>
        )}
      </div>

      <PhotoPicker
        side={picking}
        photos={photos}
        urls={urls}
        start={start}
        prefs={prefs}
        onClose={() => setPicking(null)}
        onPick={(id) => {
          if (!picking) return;
          save({ ...prefs, [picking]: id });
          setPicking(null);
        }}
      />
    </Card>
  );
}

function PhotoPicker({
  side,
  photos,
  urls,
  start,
  prefs,
  onClose,
  onPick,
}: {
  side: "before" | "after" | null;
  photos: Photo[];
  urls: Record<string, string>;
  start: string;
  prefs: SliderPrefs;
  onClose: () => void;
  onPick: (id: string | null) => void;
}) {
  const [all, setAll] = React.useState(false);
  if (!side) return null;
  const pool = all || !prefs.pose ? [...photos].sort(byTime) : posePool(photos, prefs.pose);
  const current = resolvePair(photos, prefs)?.[side]?.id ?? prefs[side];
  const groups = new Map<string, Photo[]>();
  for (const p of pool) groups.set(p.log_date, [...(groups.get(p.log_date) ?? []), p]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={side === "before" ? "Pick your Before" : "Pick your After"} description="Tap the photo you want on this side of the slider.">
        {side === "after" && (
          <button
            onClick={() => onPick(null)}
            className={cn(
              "mb-4 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold",
              !prefs.after ? "border-volt bg-volt/10 text-volt" : "border-line hover:border-volt/50",
            )}
          >
            <span className="flex items-center gap-2">
              <RefreshCw className="size-4" /> Always use my latest photo
            </span>
            {!prefs.after && <Check className="size-4" />}
          </button>
        )}
        {prefs.pose && (
          <button onClick={() => setAll((a) => !a)} className="mb-3 text-xs font-semibold text-volt">
            {all ? `Only ${prefs.pose} photos` : "Show all photos"}
          </button>
        )}
        <div className="space-y-4">
          {[...groups.entries()].map(([date, list]) => (
            <div key={date}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                Day {diffDays(date, start) + 1} · {formatDate(date)}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {list.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onPick(p.id)}
                    className={cn(
                      "relative aspect-[3/4] overflow-hidden rounded-xl bg-surface-2 ring-offset-2 ring-offset-surface",
                      current === p.id && (side !== "after" || prefs.after) && "ring-2 ring-volt",
                    )}
                    aria-label={`Day ${diffDays(date, start) + 1} photo`}
                  >
                    {urls[p.storage_path] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={urls[p.storage_path]} alt="" className="h-full w-full object-cover" loading="lazy" />
                    )}
                    {p.pose && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold">
                        {POSES.find((x) => x.value === p.pose)?.emoji} {p.pose}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
