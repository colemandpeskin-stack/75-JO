"use client";
import * as React from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card, SectionTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Segmented } from "@/components/ui/misc";
import { Bar } from "@/components/ui/ring";
import { DAILY_MAX, NUTRITION_LABELS, POINT_RULES, dayPoints, weekStart, type PointKey, type Points } from "@/lib/points";
import { useProofCapture } from "@/components/today/proof";
import type { Group, Member, PointRow } from "@/lib/api/types";
import type { DayData } from "@/components/today/use-day";
import { cn } from "@/lib/utils";

type Range = "today" | "week" | "all";
const KEYS = POINT_RULES.map((r) => r.key) as PointKey[];
const EMOJI = Object.fromEntries(POINT_RULES.map((r) => [r.key, r.emoji])) as Record<PointKey, string>;

/** My points for a day, from what's logged on Today. */
export function useMyPoints(day: DayData): Points {
  return dayPoints({
    workouts: day.workouts,
    study_min: day.log?.study_min ?? 0,
    pages: day.log?.pages_read ?? 0,
    bedWithPhoto: !!day.log?.bed_made && !!day.log?.proofs?.bed,
    nutritionRating: day.log?.nutrition_rating ?? null,
  });
}

/** Rate your eating today, 1–5 (that's your nutrition points). */
export function NutritionRating({ day }: { day: DayData }) {
  const v = day.log?.nutrition_rating ?? 0;
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">
        🥗 How did you eat today? <span className="font-normal text-muted">{v ? NUTRITION_LABELS[v] : "Tap to rate"}</span>
      </p>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`Rate nutrition ${n} of 5`}
            aria-pressed={v === n}
            onClick={() => day.patch({ nutrition_rating: v === n ? null : n })}
            className={cn("rounded-xl border py-2.5 font-display text-xl font-black tabular transition", n <= v ? "border-volt bg-volt/15 text-volt" : "border-line bg-surface-2 text-muted")}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Bed made, with a photo as proof (3 pts). */
export function BedProof({ day }: { day: DayData }) {
  const proof = useProofCapture(day, day.date);
  const done = !!day.log?.bed_made && !!day.log?.proofs?.bed;
  return (
    <>
      {proof.element}
      <button
        type="button"
        disabled={proof.busy === "bed"}
        onClick={() => (done ? day.patch({ bed_made: false }) : day.log?.proofs?.bed ? day.patch({ bed_made: true }) : proof.capture("bed", { bed_made: true }))}
        className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left", done ? "border-volt/40 bg-volt/10" : "border-line bg-surface-2")}
        aria-pressed={done}
      >
        <span className="text-xl">🛏️</span>
        <span className="flex-1">
          <span className="block text-sm font-semibold">Bed made</span>
          <span className="block text-xs text-muted">{done ? "📸 Proof added · +3" : proof.busy === "bed" ? "Uploading…" : "Tap to snap a photo of your bed"}</span>
        </span>
        <span className={cn("grid size-6 place-items-center rounded-full border", done ? "border-volt bg-volt text-black" : "border-line")}>{done && <Check className="size-3.5" strokeWidth={3} />}</span>
      </button>
    </>
  );
}

function sum(rows: PointRow[]) {
  const out: Points = { fitness: 0, work: 0, reading: 0, bed: 0, nutrition: 0, total: 0 };
  for (const r of rows) {
    for (const k of KEYS) out[k] += r[k];
    out.total += r.total;
  }
  return out;
}

function Breakdown({ p, className }: { p: Points; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {KEYS.map((k) => (
        <span key={k} className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold tabular", p[k] ? "border-line bg-surface-2" : "border-line/50 text-dim")}>
          {EMOJI[k]} {p[k]}
        </span>
      ))}
    </div>
  );
}

/** How the points work (side squads). */
export function HowPoints({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      {POINT_RULES.map((r) => (
        <div key={r.key} className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3">
          <span className="text-xl">{r.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{r.label}</p>
            <p className="text-xs text-muted">{r.rule}</p>
          </div>
          <span className="shrink-0 text-xs font-semibold text-muted">max {r.max}</span>
        </div>
      ))}
      <p className="text-xs text-muted">
        Up to {DAILY_MAX} points a day. Fitness and productive work have the same cap, so neither one dominates, and nobody can run up the score with just one thing.
      </p>
    </div>
  );
}

/** The leaderboard for a side squad. */
export function PointsBoard({ group }: { group: Group }) {
  const { api, today, session } = useApp();
  const [members, setMembers] = React.useState<Member[] | null>(null);
  const [rows, setRows] = React.useState<PointRow[]>([]);
  const [range, setRange] = React.useState<Range>("week");
  const [open, setOpen] = React.useState<string | null>(null);
  const [how, setHow] = React.useState(false);

  React.useEffect(() => {
    Promise.all([api.getMembers(group.id), api.groupPoints(group.id)])
      .then(([m, r]) => {
        setMembers(m);
        setRows(r);
      })
      .catch(() => setMembers([]));
  }, [api, group.id]);

  if (!members) return null;
  const from = range === "today" ? today : range === "week" ? weekStart(today) : "0000-00-00";
  const board = members
    .map((m) => ({ m, p: sum(rows.filter((r) => r.user_id === m.user_id && r.log_date >= from && r.log_date <= today)) }))
    .sort((a, b) => b.p.total - a.p.total);
  const top = Math.max(1, ...board.map((b) => b.p.total));

  return (
    <div>
      <SectionTitle>Points</SectionTitle>
      <Segmented
        value={range}
        onChange={setRange}
        options={[
          { value: "today", label: "Today" },
          { value: "week", label: "This week" },
          { value: "all", label: "All time" },
        ]}
        className="mb-3"
      />
      <Card className="p-0">
        <ol className="divide-y divide-line">
          {board.map(({ m, p }, i) => {
            const isMe = m.user_id === session.userId;
            const expanded = open === m.user_id;
            return (
              <li key={m.user_id}>
                <button onClick={() => setOpen(expanded ? null : m.user_id)} className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-left", isMe && "bg-volt/[0.04]")}>
                  <span className={cn("w-6 text-center font-display text-xl font-black tabular", i === 0 && p.total > 0 ? "text-volt" : i < 3 ? "text-fg" : "text-dim")}>{i + 1}</span>
                  <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={42} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {m.profile.display_name ?? m.profile.username}
                      {isMe && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
                    </p>
                    <Bar value={p.total / top} className="mt-1.5" />
                  </div>
                  <span className="font-display text-2xl font-black tabular">{p.total}</span>
                  <ChevronDown className={cn("size-4 shrink-0 text-dim transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <div className="px-4 pb-4 pl-[4.5rem]">
                    <Breakdown p={p} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Card>
      <button onClick={() => setHow(!how)} className="mt-3 flex items-center gap-1 text-sm font-semibold text-muted">
        How points work <ChevronDown className={cn("size-4 transition-transform", how && "rotate-180")} />
      </button>
      {how && <HowPoints className="mt-3" />}
    </div>
  );
}

/** Big points card for people whose home squad is a side squad (replaces the checklist). */
export function PointsToday({ day }: { day: DayData }) {
  const p = useMyPoints(day);
  return (
    <Card className="p-5" id="checklist">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Points today</p>
          <p className="font-display text-6xl font-black italic tabular leading-none">
            {p.total}
            <span className="text-xl text-dim not-italic">/{DAILY_MAX}</span>
          </p>
        </div>
        <Link href="/squad" className="text-sm font-semibold text-volt">
          Leaderboard →
        </Link>
      </div>
      <div className="mt-4 space-y-2.5">
        {POINT_RULES.map((r) => (
          <div key={r.key} className="flex items-center gap-3 text-sm">
            <span className="w-6 text-center">{r.emoji}</span>
            <span className="w-32 shrink-0 font-semibold">{r.label}</span>
            <Bar value={p[r.key] / r.max} className="flex-1" />
            <span className="w-10 text-right text-xs font-semibold tabular text-muted">
              {p[r.key]}/{r.max}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-5 space-y-4 border-t border-line pt-4">
        <BedProof day={day} />
        <NutritionRating day={day} />
      </div>
      <p className="mt-4 text-xs text-muted">Log workouts, work and reading below and the points add up automatically.</p>
    </Card>
  );
}

/** On a 75 JO Today: what today's logging is worth in your side squads. */
export function SidePointsCard({ day }: { day: DayData }) {
  const { me } = useApp();
  const p = useMyPoints(day);
  const sides = me.groups.filter((g) => g.flex && g.id !== me.home.group?.id);
  if (!sides.length) return null;
  return (
    <Card className="p-4">
      {sides.map((g) => (
        <Link key={g.id} href="/squad" className="mb-4 flex items-center gap-3">
          <Avatar name={g.name} src={g.avatar_url} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{g.name}</p>
            <Breakdown p={p} className="mt-1" />
          </div>
          <div className="text-right">
            <p className="font-display text-3xl font-black tabular leading-none">{p.total}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">pts today</p>
          </div>
          <ChevronRight className="size-4 text-dim" />
        </Link>
      ))}
      <NutritionRating day={day} />
    </Card>
  );
}
