"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AlertTriangle, ChevronDown, Dumbbell, Pencil, Play, Plus, RotateCcw, Sparkles, Trash2, TrendingUp, Trophy, Wand2, X,
} from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card, Eyebrow, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Bar } from "@/components/ui/ring";
import { Empty, FullPageSpinner, Segmented } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { fireConfetti } from "@/components/ui/motion";
import { addDays, formatDate } from "@/lib/dates";
import {
  EXERCISE_NAMES, GOALS, MUSCLES, PRESET_KEY, SPLIT_LENGTH, SPLIT_STYLES, e1rm, generateSplit, insights, liftHistory, presetFromDay, splitCycle, splitDayIndex, suggestWeight, weeklySets,
  type Equipment, type Level, type LiftEntry, type Muscle, type SplitPrefs,
} from "@/lib/coach";
import type { Split, SplitDay, Workout } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";

type Tab = "today" | "split" | "lifts";

export function CoachView() {
  const { api, today } = useApp();
  const toast = useToast();
  const [tab, setTab] = React.useState<Tab>("today");
  const [split, setSplit] = React.useState<Split | null | undefined>(undefined);
  const [workouts, setWorkouts] = React.useState<Workout[]>([]);

  const load = React.useCallback(async () => {
    try {
      const [s, w] = await Promise.all([api.getSplit(), api.getWorkouts(addDays(today, -180), today)]);
      setSplit(s);
      setWorkouts(w);
    } catch (e) {
      toast(errorMessage(e), "error");
      setSplit(null);
    }
  }, [api, today, toast]);
  React.useEffect(() => {
    load();
  }, [load]);

  if (split === undefined) return <FullPageSpinner />;

  return (
    <div className="space-y-4 stagger">
      <header>
        <Eyebrow className="flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-volt" /> Splits · lifts · progress
        </Eyebrow>
        <h1 className="font-display text-5xl font-black italic">Coach</h1>
      </header>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "today", label: "Today" },
          { value: "split", label: "My split" },
          { value: "lifts", label: "Lifts" },
        ]}
      />
      {tab === "today" && <TodayTab split={split} workouts={workouts} onBuild={() => setTab("split")} />}
      {tab === "split" && <SplitTab split={split} onSaved={load} />}
      {tab === "lifts" && <LiftsTab workouts={workouts} />}
    </div>
  );
}

// ---------------------------------------------------------------------
// Today: the planned session with suggested weights + coaching insights
// ---------------------------------------------------------------------
function TodayTab({ split, workouts, onBuild }: { split: Split | null; workouts: Workout[]; onBuild: () => void }) {
  const { today } = useApp();
  const router = useRouter();
  const history = React.useMemo(() => liftHistory(workouts), [workouts]);
  const auto = split ? splitDayIndex(split.started_on, today, split.days.length) : 0;
  const [pick, setPick] = React.useState<number | null>(null);
  const idx = pick ?? auto;
  const day = split?.days[idx];
  const tips = React.useMemo(() => insights(workouts, today, split?.days), [workouts, today, split]);
  const sets = React.useMemo(() => weeklySets(workouts, today), [workouts, today]);
  const maxSets = Math.max(10, ...sets.map((s) => s.sets));

  function start(d: SplitDay) {
    sessionStorage.setItem(PRESET_KEY, JSON.stringify({ name: d.name, exercises: presetFromDay(d, history) }));
    router.push("/today?log=lift");
  }

  return (
    <div className="space-y-4 stagger">
      {!split || !day ? (
        <Card className="bg-gradient-to-br from-[#121a15] to-surface text-center">
          <Wand2 className="mx-auto size-8 text-volt" />
          <h2 className="mt-3 font-display text-2xl font-bold">Build your split</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Answer five quick questions and the Coach builds a plan with a lift every day. Your 45 min of cardio is separate.</p>
          <Button className="mt-4" onClick={onBuild}>
            <Sparkles /> Build my split
          </Button>
        </Card>
      ) : (
        <Card>
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                {pick === null ? "Today" : "Picked"} · {split.name}
              </p>
              <h2 className="font-display text-3xl font-black italic leading-tight">{day.name}</h2>
              <p className="text-sm text-muted">{day.focus}</p>
            </div>
            <Dumbbell className="size-6 shrink-0 text-volt" />
          </div>
          <div className="no-scrollbar -mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5">
            {split.days.map((d, i) => (
              <button
                key={i}
                onClick={() => setPick(i === auto ? null : i)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  i === idx ? "border-volt bg-volt/10 text-volt" : "border-line text-muted",
                )}
              >
                {i === auto ? "Today" : `Day ${i + 1}`} · {d.name}
              </button>
            ))}
          </div>
          {day.exercises.length === 0 ? (
            <p className="rounded-2xl bg-surface-2 p-4 text-sm text-muted">No lifting on this day. Get both sessions in with cardio, sport or mobility.</p>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {day.exercises.map((e, i) => {
                  const s = suggestWeight(e.name, e.reps, history);
                  return (
                    <li key={i} className="py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="font-semibold">{e.name}</p>
                        <p className="shrink-0 text-sm tabular text-muted">
                          {e.sets} × {e.reps}
                          {s.weight !== null && <span className="ml-2 font-display text-lg font-black text-fg">{s.weight} lb</span>}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-dim">
                        {s.last && (
                          <span>
                            Last: {s.last.weight} × {s.last.reps} ({formatDate(s.last.date)}).{" "}
                          </span>
                        )}
                        {s.note}
                      </p>
                    </li>
                  );
                })}
              </ul>
              <Button size="lg" className="mt-4 w-full" onClick={() => start(day)}>
                <Play /> Start this workout
              </Button>
              <p className="mt-2 text-center text-xs text-dim">Opens the workout logger with these exercises and weights pre-filled. Change anything you actually did.</p>
            </>
          )}
        </Card>
      )}

      <Card>
        <SectionTitle action={<Sparkles className="size-5 text-volt" />}>Coach notes</SectionTitle>
        <ul className="space-y-2">
          {tips.map((t, i) => (
            <li key={i} className="flex gap-3 rounded-2xl bg-surface-2 p-3">
              <span className={cn("mt-0.5 shrink-0", t.tone === "good" ? "text-volt" : t.tone === "warn" ? "text-flame" : "text-excused")}>
                {t.tone === "good" ? <Trophy className="size-4" /> : t.tone === "warn" ? <AlertTriangle className="size-4" /> : <Sparkles className="size-4" />}
              </span>
              <div>
                <p className="text-sm font-semibold">{t.title}</p>
                <p className="text-xs text-muted">{t.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {sets.length > 0 && (
        <Card>
          <SectionTitle>Sets per muscle · last 7 days</SectionTitle>
          <ul className="space-y-2.5">
            {sets.map((s) => (
              <li key={s.muscle} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-3 text-sm">
                <span className="text-muted">{s.label}</span>
                <Bar value={s.sets / maxSets} />
                <span className="text-right font-semibold tabular">{s.sets}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-dim">10–20 hard sets per muscle per week is a solid range for growth.</p>
        </Card>
      )}
    </div>
  );
}

/** A new custom split starts as 7 blank days. */
function toSeven(days: SplitDay[]): SplitDay[] {
  const out = days.slice(0, SPLIT_LENGTH);
  while (out.length < SPLIT_LENGTH) out.push({ name: `Day ${out.length + 1}`, focus: "", exercises: [{ name: "", sets: 3, reps: "8-12" }] });
  return out;
}

// ---------------------------------------------------------------------
// Split: builder + editor
// ---------------------------------------------------------------------
function SplitTab({ split, onSaved }: { split: Split | null; onSaved: () => Promise<void> }) {
  const { api, today } = useApp();
  const toast = useToast();
  const [draft, setDraft] = React.useState<{ name: string; goal: string; days: SplitDay[] } | null>(null);
  const [building, setBuilding] = React.useState(!split);
  const [busy, setBusy] = React.useState(false);

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      const days = draft.days.map((d) => ({ ...d, exercises: d.exercises.filter((e) => e.name.trim()).map((e) => ({ ...e, name: e.name.trim() })) }));
      await api.saveSplit({ name: draft.name.trim() || "My split", goal: draft.goal, days, started_on: split && !building ? split.started_on : today });
      await onSaved();
      setDraft(null);
      setBuilding(false);
      toast("Split saved 💪");
      fireConfetti({ count: 90, origin: { x: 0.5, y: 0.8 } });
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm("Delete your split? Your logged workouts stay.")) return;
    try {
      await api.deleteSplit();
      await onSaved();
      setBuilding(true);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  if (draft)
    return (
      <SplitEditor
        draft={draft}
        onChange={setDraft}
        onSave={save}
        onCancel={() => setDraft(null)}
        busy={busy}
      />
    );

  if (building || !split)
    return (
      <SplitBuilder
        onGenerate={(d) => setDraft(d)}
        onCancel={split ? () => setBuilding(false) : undefined}
        onCustom={() => setDraft({ name: "My split", goal: "custom", days: toSeven([]) })}
      />
    );

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Your split</p>
            <h2 className="font-display text-3xl font-black italic">{split.name}</h2>
            <p className="text-xs text-muted">
              {split.days.length}-day split · {splitCycle(split.days.length)} · started {formatDate(split.started_on)}
            </p>
          </div>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" aria-label="Edit split" onClick={() => setDraft({ name: split.name, goal: split.goal, days: structuredClone(split.days) })}>
              <Pencil />
            </Button>
            <Button size="icon" variant="ghost" aria-label="Delete split" onClick={remove}>
              <Trash2 />
            </Button>
          </div>
        </div>
      </Card>
      {split.days.map((d, i) => (
        <DayCard key={i} day={d} index={i} />
      ))}
      <Button variant="secondary" className="w-full" onClick={() => setBuilding(true)}>
        <RotateCcw /> Build a new split
      </Button>
    </div>
  );
}

function DayCard({ day, index }: { day: SplitDay; index: number }) {
  const [open, setOpen] = React.useState(index === 0);
  return (
    <Card className="p-0">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-5 py-4 text-left">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl font-display text-lg font-black", day.exercises.length ? "bg-volt/15 text-volt" : "bg-surface-2 text-muted")}>
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{day.name}</span>
          <span className="block truncate text-xs text-muted">{day.exercises.length ? `${day.exercises.length} exercises · ${day.focus}` : day.focus}</span>
        </span>
        <ChevronDown className={cn("size-4 text-dim transition", open && "rotate-180")} />
      </button>
      {open && day.exercises.length > 0 && (
        <ul className="divide-y divide-line border-t border-line px-5">
          {day.exercises.map((e, i) => (
            <li key={i} className="flex justify-between gap-3 py-2.5 text-sm">
              <span>{e.name}</span>
              <span className="shrink-0 tabular text-muted">
                {e.sets} × {e.reps}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Choice<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn("rounded-2xl border p-3 text-left transition", value === o.value ? "border-volt bg-volt/10" : "border-line bg-surface-2 hover:border-volt/40")}
        >
          <span className={cn("block text-sm font-semibold", value === o.value && "text-volt")}>{o.label}</span>
          {o.sub && <span className="block text-[11px] text-muted">{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

function SplitBuilder({ onGenerate, onCancel, onCustom }: { onGenerate: (d: { name: string; goal: string; days: SplitDay[] }) => void; onCancel?: () => void; onCustom: () => void }) {
  const [prefs, setPrefs] = React.useState<SplitPrefs>({ style: "ppl", goal: "muscle", level: "intermediate", equipment: "gym", minutes: 60, focus: [] });
  const set = <K extends keyof SplitPrefs>(k: K, v: SplitPrefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));

  return (
    <Card className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold">
            <Wand2 className="size-5 text-volt" /> Split builder
          </h2>
          <p className="text-sm text-muted">Every split has a lift every day (that&apos;s your 45-min lift). Cardio is your second session. The 7-day splits end with a lighter full-body day; the 5-day rotation just keeps cycling.</p>
        </div>
        {onCancel && (
          <Button size="icon" variant="ghost" aria-label="Cancel" onClick={onCancel}>
            <X />
          </Button>
        )}
      </div>

      <Q label="1 · Split style">
        <div className="space-y-2">
          {SPLIT_STYLES.map((o) => (
            <button
              key={o.key}
              type="button"
              onClick={() => set("style", o.key)}
              className={cn("w-full rounded-2xl border p-3 text-left transition", prefs.style === o.key ? "border-volt bg-volt/10" : "border-line bg-surface-2 hover:border-volt/40")}
            >
              <span className={cn("block text-sm font-semibold", prefs.style === o.key && "text-volt")}>{o.label}</span>
              <span className="block text-[11px] text-muted">{o.sub}</span>
            </button>
          ))}
        </div>
      </Q>
      <Q label="2 · Goal">
        <Choice value={prefs.goal} onChange={(v) => set("goal", v)} options={GOALS.map((g) => ({ value: g.key, label: g.label, sub: g.blurb }))} />
      </Q>
      <Q label="3 · Experience">
        <Choice<Level>
          value={prefs.level}
          onChange={(v) => set("level", v)}
          options={[
            { value: "beginner", label: "Beginner", sub: "< 1 year lifting" },
            { value: "intermediate", label: "Intermediate", sub: "1–3 years" },
            { value: "advanced", label: "Advanced", sub: "3+ years" },
          ]}
        />
      </Q>
      <Q label="4 · Equipment">
        <Choice<Equipment>
          value={prefs.equipment}
          onChange={(v) => set("equipment", v)}
          options={[
            { value: "gym", label: "Full gym" },
            { value: "dumbbells", label: "Dumbbells only" },
            { value: "bodyweight", label: "Bodyweight" },
          ]}
        />
      </Q>
      <Q label="5 · Session length">
        <Choice
          value={prefs.minutes}
          onChange={(v) => set("minutes", v)}
          options={[
            { value: 45, label: "45 min", sub: "5 exercises" },
            { value: 60, label: "60 min", sub: "6 exercises" },
            { value: 75, label: "75 min", sub: "7 exercises" },
          ]}
        />
      </Q>
      <Q label="Focus areas (optional)">
        <div className="flex flex-wrap gap-1.5">
          {MUSCLES.map((m) => {
            const on = prefs.focus.includes(m.key);
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                onClick={() => set("focus", on ? prefs.focus.filter((x) => x !== m.key) : ([...prefs.focus, m.key] as Muscle[]))}
                className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold", on ? "border-volt bg-volt text-black" : "border-line text-muted")}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </Q>

      <Button size="lg" className="w-full" onClick={() => onGenerate({ ...generateSplit(prefs), goal: prefs.goal })}>
        <Sparkles /> Generate my split
      </Button>
      <button type="button" onClick={onCustom} className="w-full text-center text-sm font-semibold text-muted hover:text-fg">
        Or type in a split you already follow
      </button>
    </Card>
  );
}

function Q({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
      {children}
    </div>
  );
}

function SplitEditor({
  draft, onChange, onSave, onCancel, busy,
}: {
  draft: { name: string; goal: string; days: SplitDay[] };
  onChange: (d: { name: string; goal: string; days: SplitDay[] }) => void;
  onSave: () => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const setDay = (i: number, patch: Partial<SplitDay>) => onChange({ ...draft, days: draft.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) });

  return (
    <div className="space-y-3">
      <datalist id="exercise-names">
        {EXERCISE_NAMES.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <Card className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Split name</p>
        <Input value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} maxLength={60} />
        <p className="text-xs text-dim">
          {draft.days.length} days, a lift every day. Swap exercises and change sets and reps however you want. Then it {splitCycle(draft.days.length)}.
        </p>
      </Card>
      {draft.days.map((d, i) => (
        <Card key={i} className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 font-display font-black">{i + 1}</span>
            <Input value={d.name} onChange={(e) => setDay(i, { name: e.target.value })} maxLength={40} aria-label={`Day ${i + 1} name`} className="h-10" />
          </div>
          {d.exercises.length === 0 && <p className="text-xs text-muted">Add the exercises you do on this day.</p>}
          {d.exercises.map((e, k) => (
            <div key={k} className="grid grid-cols-[1fr_3.25rem_4.5rem_2rem] items-center gap-1.5">
              <Input
                list="exercise-names"
                value={e.name}
                placeholder="Exercise"
                aria-label="Exercise"
                className="h-10 text-sm"
                onChange={(ev) => setDay(i, { exercises: d.exercises.map((x, j) => (j === k ? { ...x, name: ev.target.value } : x)) })}
              />
              <NumberInput
                value={e.sets}
                min={1}
                max={10}
                aria-label="Sets"
                className="h-10 px-2 text-center text-sm"
                onValueChange={(n) => setDay(i, { exercises: d.exercises.map((x, j) => (j === k ? { ...x, sets: Math.round(n) } : x)) })}
              />
              <Input
                value={e.reps}
                aria-label="Reps"
                maxLength={8}
                className="h-10 px-2 text-center text-sm"
                onChange={(ev) => setDay(i, { exercises: d.exercises.map((x, j) => (j === k ? { ...x, reps: ev.target.value } : x)) })}
              />
              <button
                type="button"
                aria-label="Remove exercise"
                onClick={() => setDay(i, { exercises: d.exercises.filter((_, j) => j !== k) })}
                className="grid h-10 place-items-center text-dim hover:text-danger"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
          {d.exercises.length > 0 && <p className="text-[10px] uppercase tracking-wider text-dim">Exercise · sets · reps</p>}
          <button
            type="button"
            onClick={() => setDay(i, { exercises: [...d.exercises, { name: "", sets: 3, reps: "8-12" }] })}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-2 text-xs font-semibold text-muted hover:text-fg"
          >
            <Plus className="size-3.5" /> Add exercise
          </button>
        </Card>
      ))}
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 grid grid-cols-2 gap-2 lg:bottom-4">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={onSave} loading={busy}>
          Save split
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Lifts: per-exercise history with an estimated-max trend
// ---------------------------------------------------------------------
function LiftsTab({ workouts }: { workouts: Workout[] }) {
  const rows = React.useMemo(() => {
    return [...liftHistory(workouts).values()]
      .map((h) => {
        const weighted = h.entries.filter((e) => e.weight > 0);
        const best = weighted.reduce((a, e) => Math.max(a, e1rm(e.weight, e.reps)), 0);
        const first = weighted[0] ? e1rm(weighted[0].weight, weighted[0].reps) : 0;
        return { ...h, best, gain: best - first, last: h.entries[h.entries.length - 1]! };
      })
      .sort((a, b) => b.last.date.localeCompare(a.last.date) || b.best - a.best);
  }, [workouts]);
  const [open, setOpen] = React.useState<string | null>(null);

  if (!rows.length)
    return <Empty icon={<Dumbbell className="size-7" />} title="No lifts logged yet" body="When you log a workout, add exercises with sets, reps and weight. Every lift shows up here with its progress." />;

  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const isOpen = open === r.name;
        return (
          <Card key={r.name} className="p-0">
            <button onClick={() => setOpen(isOpen ? null : r.name)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.name}</span>
                <span className="block text-xs text-muted">
                  Last {r.last.sets}×{r.last.reps}
                  {r.last.weight > 0 ? ` @ ${r.last.weight} lb` : " · bodyweight"} · {formatDate(r.last.date)}
                  {r.gain > 0 && <span className="text-volt"> · +{r.gain} lb est. max</span>}
                </span>
              </span>
              {r.best > 0 && (
                <span className="text-right">
                  <span className="block font-display text-xl font-black tabular">{r.best}</span>
                  <span className="block text-[10px] uppercase tracking-wider text-dim">est. max</span>
                </span>
              )}
              <ChevronDown className={cn("size-4 shrink-0 text-dim transition", isOpen && "rotate-180")} />
            </button>
            {isOpen && <LiftDetail entries={r.entries} />}
          </Card>
        );
      })}
      <p className="pt-2 text-center text-xs text-dim">Est. max = estimated one-rep max (Epley formula) from your best set.</p>
    </div>
  );
}

function LiftDetail({ entries }: { entries: LiftEntry[] }) {
  const data = entries.filter((e) => e.weight > 0).map((e) => ({ label: formatDate(e.date), max: e1rm(e.weight, e.reps), set: `${e.sets}×${e.reps} @ ${e.weight} lb` }));
  return (
    <div className="border-t border-line px-5 pb-4 pt-3">
      {data.length >= 2 && (
        <div className="mb-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
            <TrendingUp className="size-3.5 text-volt" /> Estimated max (lb)
          </p>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="#1f1f1f" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#6b6b6b", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={{ fill: "#6b6b6b", fontSize: 11 }} tickLine={false} axisLine={false} domain={["dataMin - 10", "dataMax + 10"]} allowDecimals={false} />
                <Tooltip
                  cursor={{ stroke: "#3a3a3a" }}
                  content={({ active, payload }) =>
                    active && payload?.length ? (
                      <div className="rounded-xl border border-line bg-bg/95 px-3 py-2 text-xs shadow-xl">
                        <div className="text-muted">{payload[0]!.payload.label}</div>
                        <div className="mt-0.5 font-semibold text-fg tabular">{payload[0]!.value} lb est. max</div>
                        <div className="text-muted">{payload[0]!.payload.set}</div>
                      </div>
                    ) : null
                  }
                />
                <Line type="monotone" dataKey="max" stroke="#2cf58b" strokeWidth={2} dot={{ r: 4, fill: "#2cf58b", stroke: "#131313", strokeWidth: 2 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      <ul className="space-y-1 text-xs">
        {[...entries].reverse().slice(0, 10).map((e, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="text-muted">{formatDate(e.date, { weekday: "short", month: "short", day: "numeric" })}</span>
            <span className="tabular">
              {e.sets}×{e.reps}
              {e.weight > 0 ? ` @ ${e.weight} lb` : " · BW"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
