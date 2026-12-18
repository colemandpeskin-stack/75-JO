"use client";
/** Level Up: the game mode for side squads (e.g. a hometown group). XP, levels, a leaderboard. No checklist, no caps. */
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, Minus, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { NotificationsButton } from "@/components/app/notifications-sheet";
import { Card, SectionTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FullPageSpinner, Segmented } from "@/components/ui/misc";
import { Bar, Ring } from "@/components/ui/ring";
import { useToast } from "@/components/ui/toast";
import { CountUp, fireConfetti, haptic } from "@/components/ui/motion";
import { NUTRITION_LABELS, XP_RULES, dayXp, emptyXp, hoursBetween, levelFor, weekStart, type Xp, type XpKey } from "@/lib/points";
import { LIFT_TYPES, isLift } from "@/lib/challenge";
import { formatLong, hhmmInTz, zonedToIso } from "@/lib/dates";
import { useProofCapture } from "@/components/today/proof";
import { useDay, type DayData } from "@/components/today/use-day";
import { WORKOUT_TYPES, type Group, type Member, type PointRow, type WorkoutType } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";

type Range = "today" | "week" | "all";
const KEYS = XP_RULES.map((r) => r.key) as XpKey[];
const RULE = Object.fromEntries(XP_RULES.map((r) => [r.key, r])) as Record<XpKey, (typeof XP_RULES)[number]>;
const CARDIO_TYPES = WORKOUT_TYPES.filter((t) => !isLift(t));

/** My XP for a day, from what's logged. */
export function useMyXp(day: DayData): Xp {
  return dayXp({
    workouts: day.workouts,
    study_min: day.log?.study_min ?? 0,
    pages: day.log?.pages_read ?? 0,
    bedWithPhoto: !!day.log?.bed_made && !!day.log?.proofs?.bed,
    nutritionRating: day.log?.nutrition_rating ?? null,
    sleepHours: day.log?.sleep_hours ?? null,
    bedtime: day.log?.bedtime ?? null,
    wake: day.log?.wake_time ?? null,
  });
}

function sum(rows: PointRow[]) {
  const out = emptyXp();
  for (const r of rows) {
    for (const k of KEYS) out[k] += r[k] ?? 0;
    out.total += r.total;
  }
  return out;
}

/** Squad members + everyone's XP rows (from the day they joined). */
function useBoard(groupId: string | undefined) {
  const { api } = useApp();
  const [members, setMembers] = React.useState<Member[] | null>(null);
  const [rows, setRows] = React.useState<PointRow[]>([]);
  React.useEffect(() => {
    if (!groupId) return;
    Promise.all([api.getMembers(groupId), api.groupPoints(groupId)])
      .then(([m, r]) => {
        setMembers(m);
        setRows(r);
      })
      .catch(() => setMembers([]));
  }, [api, groupId]);
  return { members, rows };
}

export function LevelBadge({ level, className }: { level: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-md bg-volt px-1.5 py-0.5 font-display text-[11px] font-black italic leading-none text-black tabular", className)}>
      LV {level}
    </span>
  );
}

// ---------------------------------------------------------------------
// Today, in Level Up mode
// ---------------------------------------------------------------------
export function LevelUpView({ date }: { date: string }) {
  const { me, today, session } = useApp();
  const day = useDay(date);
  const g = me.group!;
  const { members, rows } = useBoard(g.id);
  const xp = useMyXp(day);

  // all-time XP: saved days + today's live total
  const past = rows.filter((r) => r.user_id === session.userId && r.log_date !== date).reduce((a, r) => a + r.total, 0);
  const total = past + xp.total;
  const lv = levelFor(total);
  const ranked = (members ?? [])
    .map((m) => ({ id: m.user_id, xp: m.user_id === session.userId ? total : rows.filter((r) => r.user_id === m.user_id).reduce((a, r) => a + r.total, 0) }))
    .sort((a, b) => b.xp - a.xp);
  const rank = ranked.findIndex((r) => r.id === session.userId) + 1;

  // game feedback: "+45 XP" popups and a LEVEL UP screen
  const [pops, setPops] = React.useState<{ id: number; n: number }[]>([]);
  const [levelUp, setLevelUp] = React.useState<number | null>(null);
  const prev = React.useRef<{ xp: number; level: number } | null>(null);
  const ready = !day.loading && members !== null;
  React.useEffect(() => {
    if (!ready) return;
    const p = prev.current;
    prev.current = { xp: xp.total, level: lv.level };
    if (!p) return;
    if (xp.total > p.xp) {
      const id = Date.now();
      setPops((s) => [...s, { id, n: xp.total - p.xp }]);
      setTimeout(() => setPops((s) => s.filter((x) => x.id !== id)), 1600);
      haptic(15);
    }
    if (lv.level > p.level) {
      setLevelUp(lv.level);
      haptic([20, 40, 60]);
      fireConfetti();
    }
  }, [ready, xp.total, lv.level]);

  if (!ready) return <FullPageSpinner />;
  const meMember = members.find((m) => m.user_id === session.userId);

  return (
    <div className="space-y-4 stagger">
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-50 flex flex-col-reverse items-center gap-1">
        {pops.map((p) => (
          <span key={p.id} className="animate-toast rounded-full bg-volt px-4 py-1.5 font-display text-2xl font-black italic text-black shadow-[0_0_24px_rgba(44,245,139,0.7)]">
            +{p.n} XP
          </span>
        ))}
      </div>
      <Dialog open={levelUp !== null} onOpenChange={(o) => !o && setLevelUp(null)}>
        <DialogContent title="Level up!" description="Keep stacking XP.">
          <div className="grid place-items-center py-4 text-center">
            <p className="animate-medal font-display text-[96px] font-black italic leading-none text-volt drop-shadow-[0_0_24px_rgba(44,245,139,0.6)]">{levelUp}</p>
            <p className="mt-2 text-sm font-semibold uppercase tracking-[0.2em] text-muted">
              Level {levelUp} · {lv.title}
            </p>
          </div>
          <Button className="w-full" onClick={() => setLevelUp(null)}>
            Let&apos;s go
          </Button>
        </DialogContent>
      </Dialog>

      {date !== today && (
        <Link href="/today" className="flex items-center gap-2 rounded-2xl border border-flame/30 bg-flame/10 px-4 py-3 text-sm font-semibold text-flame">
          <ArrowLeft className="size-4" /> Editing {formatLong(date)} · back to today
        </Link>
      )}

      <header className="flex items-center justify-between gap-3 animate-rise">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={g.name} src={g.avatar_url} size={44} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-volt">🎮 Level Up</p>
            <h1 className="truncate font-display text-3xl font-black italic leading-none">{g.name}</h1>
          </div>
        </div>
        <NotificationsButton />
      </header>

      {/* Player card */}
      <Card className="relative overflow-hidden p-5" id="checklist">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-volt/10 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <Ring value={lv.into / lv.need} size={104} stroke={8} glow>
            <div className="grid place-items-center">
              <Avatar name={meMember?.profile.display_name ?? "You"} src={meMember?.profile.avatar_url} size={72} />
              <LevelBadge level={lv.level} className="absolute -bottom-1 px-2 py-1 text-sm" />
            </div>
          </Ring>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{lv.title}</p>
            <p className="font-display text-5xl font-black italic leading-none">Level {lv.level}</p>
            <p className="mt-1 text-sm font-semibold text-muted">
              <CountUp value={total} /> XP
              {rank > 0 && members.length > 1 && (
                <>
                  {" "}
                  · Rank #{rank} of {members.length}
                </>
              )}
            </p>
          </div>
        </div>
        <div className="relative mt-4">
          <div className="h-3 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-volt shadow-[0_0_12px_rgba(44,245,139,0.7)] transition-[width] duration-700" style={{ width: `${Math.max(2, (lv.into / lv.need) * 100)}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-xs font-semibold tabular text-muted">
            <span>
              {lv.into.toLocaleString()} / {lv.need.toLocaleString()}
            </span>
            <span>
              {lv.toNext.toLocaleString()} XP to Level {lv.level + 1}
            </span>
          </div>
        </div>
        <div className="relative mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface-2 px-4 py-3">
          <span className="text-sm font-semibold">{date === today ? "Earned today" : "Earned that day"}</span>
          <span className="font-display text-3xl font-black italic tabular text-volt">+{xp.total}</span>
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <SectionTitle>Earn XP</SectionTitle>
        <Link href="/squad" className="text-sm font-semibold text-volt">
          Leaderboard →
        </Link>
      </div>

      <WorkoutQuest day={day} kind="lift" xp={xp.lift} />
      <WorkoutQuest day={day} kind="cardio" xp={xp.cardio} />
      <StepQuest
        k="work"
        xp={xp.work}
        value={day.log?.study_min ?? 0}
        steps={[15, 30, 60]}
        minus={15}
        fmt={(v) => (v >= 60 ? `${Math.floor(v / 60)}h${v % 60 ? ` ${v % 60}m` : ""}` : `${v} min`)}
        onSet={(v) => day.patch({ study_min: v })}
      />
      <StepQuest k="reading" xp={xp.reading} value={day.log?.pages_read ?? 0} steps={[5, 10, 25]} minus={5} fmt={(v) => `${v} pages`} onSet={(v) => day.patch({ pages_read: v })} />
      <Quest k="sleep" xp={xp.sleep}>
        <SleepTimes day={day} />
      </Quest>
      <Quest k="bed" xp={xp.bed}>
        <BedProof day={day} />
      </Quest>
      <Quest k="nutrition" xp={xp.nutrition}>
        <NutritionRating day={day} />
      </Quest>
      <p className="pb-2 text-center text-xs text-dim">No caps, no goals. Everything you log is XP.</p>
    </div>
  );
}

function Quest({ k, xp, children, action }: { k: XpKey; xp: number; children?: React.ReactNode; action?: React.ReactNode }) {
  const r = RULE[k];
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl text-2xl", xp ? "bg-volt/15" : "bg-surface-2")}>{r.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{r.label}</p>
          <p className="truncate text-xs text-muted">{r.rule}</p>
        </div>
        {action}
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 font-display text-base font-black italic tabular", xp ? "bg-volt text-black" : "bg-surface-2 text-dim")}>+{xp}</span>
      </div>
      {children && <div className="mt-3">{children}</div>}
    </Card>
  );
}

function StepQuest({
  k, xp, value, steps, minus, fmt, onSet,
}: { k: XpKey; xp: number; value: number; steps: number[]; minus: number; fmt: (v: number) => string; onSet: (v: number) => void }) {
  return (
    <Quest k={k} xp={xp}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Remove ${minus}`}
          disabled={!value}
          onClick={() => onSet(Math.max(0, value - minus))}
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-muted disabled:opacity-40"
        >
          <Minus className="size-4" />
        </button>
        <span className="min-w-0 flex-1 text-center font-display text-xl font-black tabular">{fmt(value)}</span>
        {steps.map((s) => (
          <button key={s} type="button" onClick={() => onSet(value + s)} className="rounded-xl border border-volt/40 bg-volt/10 px-3 py-2 text-sm font-bold text-volt active:scale-95">
            +{s >= 60 && k === "work" ? `${s / 60}h` : s}
          </button>
        ))}
      </div>
    </Quest>
  );
}

function WorkoutQuest({ day, kind, xp }: { day: DayData; kind: "lift" | "cardio"; xp: number }) {
  const { api } = useApp();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const list = day.workouts.filter((w) => (kind === "lift" ? isLift(w.type) : !isLift(w.type)));

  async function remove(id: string) {
    if (!confirm("Delete this session?")) return;
    try {
      await api.deleteWorkout(id);
      await day.reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Quest
      k={kind}
      xp={xp}
      action={
        <Button size="sm" onClick={() => setOpen(true)} aria-label={kind === "lift" ? "Log a lift" : "Log cardio"}>
          <Plus /> Log
        </Button>
      }
    >
      {list.length > 0 && (
        <ul className="space-y-1.5">
          {list.map((w) => (
            <li key={w.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <span className="flex-1 font-semibold capitalize">
                {w.type} <span className="font-normal text-muted">· {w.duration_min} min</span>
              </span>
              <span className="font-display font-black italic text-volt">+{w.duration_min}</span>
              <button onClick={() => remove(w.id)} className="p-1 text-dim hover:text-danger" aria-label="Delete session">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <QuickWorkout open={open} onOpenChange={setOpen} day={day} kind={kind} />
    </Quest>
  );
}

function QuickWorkout({ open, onOpenChange, day, kind }: { open: boolean; onOpenChange: (o: boolean) => void; day: DayData; kind: "lift" | "cardio" }) {
  const { api, tz, today } = useApp();
  const toast = useToast();
  const types = kind === "lift" ? LIFT_TYPES : CARDIO_TYPES;
  const [type, setType] = React.useState<WorkoutType>(types[0]);
  const [mins, setMins] = React.useState(45);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setType(types[0]);
      setMins(45);
    }
  }, [open, types]);

  async function save() {
    setBusy(true);
    try {
      let hhmm = "12:00";
      if (day.date === today) {
        const now = hhmmInTz(new Date(), tz);
        hhmm = hhmmInTz(new Date(Date.now() - mins * 60000), tz);
        if (hhmm > now) hhmm = "00:00"; // started before midnight: keep it on today
      }
      await api.addWorkout({ log_date: day.date, type, duration_min: mins, outdoor: false, started_at: zonedToIso(day.date, hhmm, tz), modified: false });
      await day.reload();
      onOpenChange(false);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={kind === "lift" ? "🏋️ Log a lift" : "🏃 Log cardio"} description="1 XP for every minute.">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Type</p>
        <div className="mb-5 flex flex-wrap gap-2">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold capitalize", type === t ? "border-volt bg-volt/15 text-volt" : "border-line text-muted")}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Minutes</p>
        <div className="mb-3 grid grid-cols-5 gap-2">
          {[15, 30, 45, 60, 90].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMins(m)}
              className={cn("rounded-xl border py-2 font-display text-lg font-black tabular", mins === m ? "border-volt bg-volt/15 text-volt" : "border-line bg-surface-2 text-muted")}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="mb-5 flex items-center justify-center gap-4">
          <button type="button" aria-label="5 minutes less" onClick={() => setMins((m) => Math.max(5, m - 5))} className="grid size-10 place-items-center rounded-xl border border-line">
            <Minus className="size-4" />
          </button>
          <span className="w-24 text-center font-display text-4xl font-black tabular">{mins}</span>
          <button type="button" aria-label="5 minutes more" onClick={() => setMins((m) => Math.min(600, m + 5))} className="grid size-10 place-items-center rounded-xl border border-line">
            <Plus className="size-4" />
          </button>
        </div>
        <Button className="w-full" onClick={save} disabled={busy}>
          {busy ? "Saving…" : `Save · +${mins} XP`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** Bedtime last night + wake time this morning. Fills in hours slept too. */
export function SleepTimes({ day }: { day: DayData }) {
  const bed = day.log?.bedtime?.slice(0, 5) ?? "";
  const wake = day.log?.wake_time?.slice(0, 5) ?? "";
  const set = (k: "bedtime" | "wake_time", v: string) => {
    const b = k === "bedtime" ? v : bed;
    const w = k === "wake_time" ? v : wake;
    day.patch({ [k]: v || null, ...(b && w ? { sleep_hours: hoursBetween(b, w) } : {}) });
  };
  const hrs = day.log?.sleep_hours;
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["bedtime", "In bed last night", bed],
            ["wake_time", "Up this morning", wake],
          ] as const
        ).map(([k, label, v]) => (
          <label key={k} className="rounded-xl border border-line bg-surface-2 px-3 py-2">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</span>
            <input type="time" value={v} aria-label={label} onChange={(e) => set(k, e.target.value)} className="w-full bg-transparent font-display text-xl font-black tabular outline-none" />
          </label>
        ))}
      </div>
      {bed && wake && hrs != null && <p className="mt-2 text-xs text-muted">{hrs} hrs of sleep</p>}
    </div>
  );
}

/** Rate your eating today, 1–5 (10 XP per star). */
export function NutritionRating({ day }: { day: DayData }) {
  const v = day.log?.nutrition_rating ?? 0;
  return (
    <div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`Rate nutrition ${n} of 5`}
            aria-pressed={v === n}
            onClick={() => day.patch({ nutrition_rating: v === n ? null : n })}
            className={cn("rounded-xl border py-2 text-2xl transition active:scale-90", n <= v ? "border-volt bg-volt/15" : "border-line bg-surface-2 opacity-40 grayscale")}
          >
            ⭐
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">{v ? NUTRITION_LABELS[v] : "How did you eat today?"}</p>
    </div>
  );
}

/** Bed made, with a photo as proof. */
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
        className={cn("flex w-full items-center gap-3 rounded-xl border p-3 text-left", done ? "border-volt/40 bg-volt/10" : "border-line bg-surface-2")}
        aria-pressed={done}
      >
        <span className="flex-1 text-sm font-semibold">{done ? "📸 Proof added" : proof.busy === "bed" ? "Uploading…" : "📸 Snap a photo of your made bed"}</span>
        <span className={cn("grid size-6 place-items-center rounded-full border", done ? "border-volt bg-volt text-black" : "border-line")}>{done && <Check className="size-3.5" strokeWidth={3} />}</span>
      </button>
    </>
  );
}

/** How XP works. */
export function HowPoints({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      {XP_RULES.map((r) => (
        <div key={r.key} className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3">
          <span className="text-xl">{r.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{r.label}</p>
            <p className="text-xs text-muted">{r.rule}</p>
          </div>
        </div>
      ))}
      <p className="text-xs text-muted">
        No caps and no daily goal: everything you log is XP. Everyone starts at Level 1. Level 2 takes 500 XP, Level 3 takes 1,500, and each level needs 500 more than the last.
      </p>
    </div>
  );
}

function Breakdown({ p, className }: { p: Xp; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {KEYS.map((k) => (
        <span key={k} className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold tabular", p[k] ? "border-line bg-surface-2" : "border-line/50 text-dim")}>
          {RULE[k].emoji} {p[k]}
        </span>
      ))}
    </div>
  );
}

const MEDAL = ["🥇", "🥈", "🥉"];

/** The Level Up leaderboard. */
export function PointsBoard({ group }: { group: Group }) {
  const { today, session } = useApp();
  const { members, rows } = useBoard(group.id);
  const [range, setRange] = React.useState<Range>("week");
  const [open, setOpen] = React.useState<string | null>(null);
  const [how, setHow] = React.useState(false);

  if (!members) return null;
  const from = range === "today" ? today : range === "week" ? weekStart(today) : "0000-00-00";
  const board = members
    .map((m) => {
      const mine = rows.filter((r) => r.user_id === m.user_id && r.log_date <= today);
      return { m, p: sum(mine.filter((r) => r.log_date >= from)), lv: levelFor(mine.reduce((a, r) => a + r.total, 0)) };
    })
    .sort((a, b) => b.p.total - a.p.total || b.lv.level - a.lv.level);
  const top = Math.max(1, ...board.map((b) => b.p.total));

  return (
    <div>
      <SectionTitle>🎮 Leaderboard</SectionTitle>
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
          {board.map(({ m, p, lv }, i) => {
            const isMe = m.user_id === session.userId;
            const expanded = open === m.user_id;
            return (
              <li key={m.user_id}>
                <button onClick={() => setOpen(expanded ? null : m.user_id)} className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-left", isMe && "bg-volt/[0.04]")}>
                  <span className="w-7 text-center font-display text-xl font-black tabular text-dim">{p.total > 0 && i < 3 ? MEDAL[i] : i + 1}</span>
                  <div className="relative">
                    <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={44} />
                    <LevelBadge level={lv.level} className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 text-[9px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {m.profile.display_name ?? m.profile.username}
                      {isMe && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
                    </p>
                    <p className="text-xs text-muted">{lv.title}</p>
                    <Bar value={p.total / top} className="mt-1.5" />
                  </div>
                  <span className="text-right">
                    <span className="block font-display text-2xl font-black italic tabular leading-none">{p.total.toLocaleString()}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">XP</span>
                  </span>
                  <ChevronDown className={cn("size-4 shrink-0 text-dim transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <div className="px-4 pb-4 pl-[5rem]">
                    <Breakdown p={p} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Card>
      <button onClick={() => setHow(!how)} className="mt-3 flex items-center gap-1 text-sm font-semibold text-muted">
        How XP works <ChevronDown className={cn("size-4 transition-transform", how && "rotate-180")} />
      </button>
      {how && <HowPoints className="mt-3" />}
    </div>
  );
}
