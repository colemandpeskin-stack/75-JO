"use client";
import * as React from "react";
import Link from "next/link";
import { BookOpen, Camera, Check, ChevronRight, Droplets, Minus, Moon, Plus, Scale, Trash2, Beef, Brain, Play, Square } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { Bar } from "@/components/ui/ring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/misc";
import { CountUp, haptic } from "@/components/ui/motion";
import { useApp } from "@/components/app/app-provider";
import { STUDY_TARGET, type TaskStatus } from "@/lib/challenge";
import type { LogPatch } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import type { DayData } from "./use-day";
import { ProofPhoto, useProofCapture } from "./proof";

// ---------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------
export function Checklist({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const { tasks, allRequired } = day.evaluation;
  // side squads have no core standard: one list of goals, all required
  const flat = allRequired || !tasks.some((t) => t.group === "core");
  const core = flat ? tasks : tasks.filter((t) => t.group === "core");
  const life = flat ? [] : tasks.filter((t) => t.group === "lifestyle");
  const proof = useProofCapture(day, day.date);

  function toggle(t: TaskStatus) {
    if (readOnly) return;
    if (t.key === "bed") {
      if (t.done) day.patch({ bed_made: false });
      else if (day.log?.proofs?.bed) day.patch({ bed_made: true });
      else proof.capture("bed", { bed_made: true });
      return;
    }
    if (t.input !== "toggle") {
      if (t.anchor) document.getElementById(t.anchor)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const map: Record<string, keyof LogPatch> = { diet: "diet_ok", clean: "clean_ok", creatine: "creatine", no_social: "no_social_am" };
    if (t.key.startsWith("custom:")) {
      const id = t.key.slice(7);
      day.patch({ custom: { ...(day.log?.custom ?? {}), [id]: !t.done } });
    } else if (map[t.key]) {
      day.patch({ [map[t.key]!]: !t.done } as LogPatch);
    }
  }

  return (
    <Card className="p-0" id="checklist">
      {proof.element}
      <div className="flex items-center justify-between px-5 pt-5">
        <h2 className="font-display text-lg font-bold">{flat ? "Today's goals" : "Core standard"}</h2>
        <span className="text-xs font-semibold text-muted tabular">
          {core.filter((t) => t.done).length}/{core.length}
        </span>
      </div>
      {flat && !core.length && <p className="px-5 pb-5 pt-1 text-sm text-muted">No goals yet. Your squad admin adds them in squad settings.</p>}
      <ul className="mt-2">
        {core.map((t) => (
          <TaskRow key={t.key} t={t} onClick={() => toggle(t)} readOnly={readOnly} busy={proof.busy === t.proof && !!t.proof} />
        ))}
      </ul>
      {life.length > 0 && (
        <>
          <div className="flex items-center justify-between border-t border-line px-5 pt-4">
            <h2 className="font-display text-lg font-bold">Lifestyle</h2>
            <span className="text-xs font-semibold text-muted tabular">
              {life.filter((t) => t.done).length}/{life.length}
            </span>
          </div>
          <ul className="mt-2 pb-2">
            {life.map((t) => (
              <TaskRow key={t.key} t={t} onClick={() => toggle(t)} readOnly={readOnly} busy={proof.busy === t.proof && !!t.proof} />
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function TaskRow({ t, onClick, readOnly, busy }: { t: TaskStatus; onClick: () => void; readOnly?: boolean; busy?: boolean }) {
  // replay a burst each time this task flips to done (not on first render)
  const prev = React.useRef(t.done);
  const [burst, setBurst] = React.useState(0);
  React.useEffect(() => {
    if (!prev.current && t.done) {
      setBurst((b) => b + 1);
      haptic(14);
    }
    prev.current = t.done;
  }, [t.done]);

  return (
    <li className="flex items-center pr-5">
      <button
        type="button"
        onClick={onClick}
        disabled={readOnly}
        aria-pressed={t.input === "toggle" ? t.done : undefined}
        className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-5 pr-2 text-left transition active:bg-surface-2 disabled:cursor-default"
      >
        <span
          className={cn(
            "relative grid size-7 shrink-0 place-items-center rounded-full border-2 transition-all duration-300",
            t.done ? "border-volt bg-volt text-black shadow-[0_0_14px_rgba(44,245,139,0.45)]" : t.progress > 0 ? "border-volt/50" : "border-line",
          )}
          style={!t.done && t.progress > 0 ? { background: `conic-gradient(rgb(44 245 139 / 0.35) ${t.progress * 360}deg, transparent 0)` } : undefined}
        >
          {t.done && <Check key={burst} className="size-4 animate-check" strokeWidth={3} />}
          {burst > 0 && (
            <span key={`b${burst}`} aria-hidden className="pointer-events-none absolute inset-0">
              <span className="absolute inset-0 rounded-full border-2 border-volt animate-burst" />
              {SPARK_ANGLES.map((a, i) => (
                <span key={a} className="spark" style={{ ["--a" as string]: `${a}deg`, background: i % 2 ? "var(--color-fg)" : undefined }} />
              ))}
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold transition-colors duration-300", t.done && "text-muted line-through decoration-volt/60 decoration-2")}>{t.label}</span>
          <span className="block text-xs text-muted">{t.detail}</span>
        </span>
        {busy ? (
          <Spinner className="size-4" />
        ) : t.proof && !t.done && !readOnly ? (
          <Camera className="size-4 text-volt" aria-label="Photo required" />
        ) : (
          t.input !== "toggle" && !readOnly && <ChevronRight className="size-4 text-dim" />
        )}
      </button>
      {t.key === "diet" && (
        <Link href="/diet" className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted hover:text-fg">
          Guide
        </Link>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------
// Water
// ---------------------------------------------------------------------
export function WaterCard({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const { me } = useApp();
  const water = day.log?.water_oz ?? 0;
  const target = me.settings.water_target_oz + day.bonus.water;
  const set = (v: number) => day.patch({ water_oz: Math.max(0, Math.min(400, v)) });
  const pct = Math.min(1, water / target);
  return (
    <Card id="water" className="scroll-mt-24">
      <SectionTitle action={<span className="text-xs text-muted">{Math.round((water / 128) * 100) / 100} gal</span>}>Water</SectionTitle>
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-line bg-surface-2">
          <div
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1a6dff] to-[#5cc8ff] transition-[height] duration-1000 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
            style={{ height: `${pct * 100}%` }}
          >
            {pct > 0 && pct < 1 && (
              <svg className="absolute -top-2 left-0 h-3 w-[200%] animate-[wave_2.2s_linear_infinite]" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden>
                <path d="M0 6 Q12.5 0 25 6 T50 6 T75 6 T100 6 T125 6 T150 6 T175 6 T200 6 V12 H0 Z" fill="#5cc8ff" />
              </svg>
            )}
            {pct > 0.15 &&
              [18, 46, 70].map((left, i) => (
                <span
                  key={left}
                  className="absolute bottom-1 size-1.5 rounded-full bg-white/50 animate-[float_2.4s_ease-in-out_infinite]"
                  style={{ left: `${left}%`, animationDelay: `${i * 0.6}s` }}
                />
              ))}
          </div>
          <Droplets className={cn("absolute left-1/2 top-2 size-4 -translate-x-1/2 transition-colors", pct >= 1 ? "text-white" : "text-white/70")} />
        </div>
        <div className="flex-1">
          <p className="font-display text-5xl font-black tabular">
            <CountUp value={water} duration={600} />
            <span className="text-lg text-muted"> / {target} oz</span>
          </p>
          {!readOnly && (
            <div className="mt-3 flex flex-wrap gap-2">
              {[8, 16, 32].map((n) => (
                <Button key={n} size="sm" variant="secondary" onClick={() => set(water + n)}>
                  <Plus /> {n} oz
                </Button>
              ))}
              <Button size="sm" variant="ghost" onClick={() => set(water - 8)} aria-label="Remove 8 oz">
                <Minus />
              </Button>
              <ExactInput value={water} max={400} unit="oz" label="Water in ounces" onCommit={set} />
            </div>
          )}
        </div>
      </div>
      <p className="mt-3 text-xs text-dim">Target set where medically appropriate — adjust it in settings.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Protein
// ---------------------------------------------------------------------
const QUICK = [
  { label: "Shake", g: 40 },
  { label: "Chicken breast", g: 45 },
  { label: "4 eggs", g: 24 },
  { label: "Greek yogurt", g: 20 },
  { label: "Steak", g: 50 },
];

export function ProteinCard({ day, date, readOnly }: { day: DayData; date: string; readOnly?: boolean }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [label, setLabel] = React.useState("");
  const [grams, setGrams] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const target = me.settings.protein_target + day.bonus.protein;

  async function add(l: string, g: number) {
    if (!g || g < 1 || g > 300) return toast("Enter 1–300 g", "error");
    setBusy(true);
    try {
      await api.addNutrition(date, l || "Protein", Math.round(g));
      await day.reload();
      setLabel("");
      setGrams("");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    try {
      await api.deleteNutrition(id);
      await day.reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Card id="protein" className="scroll-mt-24">
      <SectionTitle action={<Beef className="size-5 text-muted" />}>Protein</SectionTitle>
      <p className="font-display text-5xl font-black tabular">
        {day.protein}
        <span className="text-lg text-muted"> / {target} g</span>
      </p>
      <Bar value={day.protein / target} className="mt-3" />
      {!readOnly && (
        <>
          <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5">
            {QUICK.map((q) => (
              <button
                key={q.label}
                disabled={busy}
                onClick={() => add(q.label, q.g)}
                className="shrink-0 rounded-full border border-line bg-surface-2 px-3 py-2 text-xs font-semibold transition hover:border-volt/50 active:scale-95"
              >
                {q.label} <span className="text-volt">+{q.g}g</span>
              </button>
            ))}
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add(label.trim(), Number(grams));
            }}
          >
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Meal" maxLength={60} className="h-11" />
            <Input value={grams} onChange={(e) => setGrams(e.target.value.replace(/\D/g, ""))} placeholder="g" inputMode="numeric" className="h-11 w-20" />
            <Button type="submit" size="icon" className="h-11 w-11 shrink-0" loading={busy} aria-label="Add protein">
              {!busy && <Plus />}
            </Button>
          </form>
        </>
      )}
      {day.nutrition.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {day.nutrition.map((n) => (
            <li key={n.id} className="flex items-center justify-between py-2.5 text-sm">
              <span>{n.label}</span>
              <span className="flex items-center gap-3">
                <span className="font-semibold tabular">{n.protein_g} g</span>
                {!readOnly && (
                  <button onClick={() => remove(n.id)} className="text-dim hover:text-danger" aria-label={`Remove ${n.label}`}>
                    <Trash2 className="size-4" />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------
export function ReadingCard({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const { me } = useApp();
  const pages = day.log?.pages_read ?? 0;
  const target = me.settings.pages_target + day.bonus.pages;
  const set = (v: number) => day.patch({ pages_read: Math.max(0, Math.min(2000, v)) });
  return (
    <Card id="reading" className="scroll-mt-24">
      <SectionTitle action={<BookOpen className="size-5 text-muted" />}>Reading</SectionTitle>
      <div className="flex items-end justify-between gap-4">
        <p className="font-display text-5xl font-black tabular">
          <CountUp value={pages} duration={600} />
          <span className="text-lg text-muted"> / {target} pages</span>
        </p>
        {pages >= target && day.log?.proofs?.reading && <span className="mb-2 text-xs font-semibold uppercase tracking-wider text-volt">Done</span>}
      </div>
      <Bar value={pages / target} className="mt-3" />
      {!readOnly && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => set(pages - 1)} aria-label="Remove a page">
            <Minus />
          </Button>
          {[1, 5, 10].map((n) => (
            <Button key={n} size="sm" variant="secondary" onClick={() => set(pages + n)}>
              <Plus /> {n}
            </Button>
          ))}
          <ExactInput value={pages} max={2000} unit="pg" label="Pages read" onCommit={set} />
        </div>
      )}
      <ProofPhoto day={day} date={day.date} k="reading" readOnly={readOnly} />
      <p className="mt-3 text-xs text-dim">Nonfiction only. Physical or e-book — audiobooks don&apos;t count.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Productive work / studying (1 hour)
// ---------------------------------------------------------------------
const FOCUS_KEY = "lockin-focus-start";

export function StudyCard({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const toast = useToast();
  const mins = day.log?.study_min ?? 0;
  const set = (v: number) => day.patch({ study_min: Math.max(0, Math.min(1440, Math.round(v))) });
  const [started, setStarted] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(0);

  // the timer survives closing the app: the start time lives in localStorage
  React.useEffect(() => {
    const raw = localStorage.getItem(FOCUS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { date: string; at: number };
    if (saved.date === day.date) setStarted(saved.at);
  }, [day.date]);
  React.useEffect(() => {
    if (!started) return;
    const update = () => setNow(Date.now());
    const raf = requestAnimationFrame(update);
    const id = setInterval(update, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [started]);

  const elapsed = started && now ? Math.max(0, now - started) : 0;
  const clock = `${Math.floor(elapsed / 3600000)}:${String(Math.floor(elapsed / 60000) % 60).padStart(2, "0")}:${String(Math.floor(elapsed / 1000) % 60).padStart(2, "0")}`;

  function start() {
    const at = Date.now();
    localStorage.setItem(FOCUS_KEY, JSON.stringify({ date: day.date, at }));
    setStarted(at);
    haptic(12);
  }
  function stop() {
    localStorage.removeItem(FOCUS_KEY);
    const add = Math.min(started ? Math.floor((Date.now() - started) / 60000) : 0, 600);
    setStarted(null);
    if (add > 0) {
      set(mins + add);
      haptic(15);
      toast(`+${add} min of focus logged`);
    } else toast("Under a minute, nothing logged");
  }

  return (
    <Card id="study" className="scroll-mt-24">
      <SectionTitle action={<Brain className="size-5 text-muted" />}>Productive work</SectionTitle>
      <div className="flex items-end justify-between gap-4">
        <p className="font-display text-5xl font-black tabular">
          <CountUp value={mins} duration={600} />
          <span className="text-lg text-muted"> / {STUDY_TARGET + day.bonus.study} min</span>
        </p>
        {mins >= STUDY_TARGET + day.bonus.study && <span className="mb-2 text-xs font-semibold uppercase tracking-wider text-volt">Done</span>}
      </div>
      <Bar value={mins / (STUDY_TARGET + day.bonus.study)} className="mt-3" />
      {!readOnly && (
        <>
          <button
            type="button"
            onClick={started ? stop : start}
            className={cn(
              "mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl font-bold transition active:scale-[0.98]",
              started ? "border border-flame/50 bg-flame/10 text-flame" : "bg-volt text-black",
            )}
          >
            {started ? (
              <>
                <Square className="size-4 fill-current" /> Stop · <span className="tabular">{clock}</span>
              </>
            ) : (
              <>
                <Play className="size-4 fill-current" /> Start focus timer
              </>
            )}
          </button>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => set(mins - 15)} aria-label="Remove 15 minutes">
              <Minus />
            </Button>
            {[15, 30, 60].map((n) => (
              <Button key={n} size="sm" variant="secondary" onClick={() => set(mins + n)}>
                <Plus /> {n}m
              </Button>
            ))}
            <ExactInput value={mins} max={1440} unit="min" label="Minutes of productive work" onCommit={set} />
          </div>
        </>
      )}
      <p className="mt-3 text-xs text-dim">Studying, homework or real work. Phone away. Scrolling doesn&apos;t count.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Sleep + weight
// ---------------------------------------------------------------------
export function SleepWeightCard({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const { me } = useApp();
  const sleep = day.log?.sleep_hours ?? null;
  const [draft, setDraft] = React.useState<string | null>(null);
  const weight = draft ?? day.log?.weight?.toString() ?? "";
  const setSleep = (v: number) => day.patch({ sleep_hours: Math.max(0, Math.min(24, Math.round(v * 2) / 2)) });

  return (
    <div className="grid grid-cols-2 gap-3">
      <Card id="sleep" className="scroll-mt-24 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <Moon className="size-4" /> Sleep
        </div>
        <p className="mt-2 flex items-baseline font-display text-4xl font-black tabular">
          {readOnly ? (
            (sleep ?? "–")
          ) : (
            <NumberInput
              value={sleep}
              min={0}
              max={24}
              decimal
              commit="blur"
              onValueChange={(v) => day.patch({ sleep_hours: Math.max(0, Math.min(24, Math.round(v * 4) / 4)) })}
              placeholder="–"
              aria-label="Hours slept"
              unstyled
              className="w-[2.6ch] min-w-0 bg-transparent font-display text-4xl font-black tabular outline-none placeholder:text-dim focus:w-[3.2ch]"
            />
          )}
          <span className="ml-1 text-sm text-muted">/ {me.settings.sleep_target}h</span>
        </p>
        {!readOnly && (
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => setSleep((sleep ?? me.settings.sleep_target) - 0.5)} aria-label="Less sleep">
              <Minus />
            </Button>
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => setSleep((sleep ?? me.settings.sleep_target - 0.5) + 0.5)} aria-label="More sleep">
              <Plus />
            </Button>
          </div>
        )}
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <Scale className="size-4" /> Weight
        </div>
        <div className="mt-2 flex items-baseline gap-1">
          <input
            value={weight}
            disabled={readOnly}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9.]/g, ""))}
            onBlur={() => {
              const w = weight ? Number(weight) : null;
              if (w === null || (w >= 50 && w <= 700)) day.patch({ weight: w });
              setDraft(null);
            }}
            inputMode="decimal"
            placeholder="–"
            aria-label="Body weight in pounds"
            className="w-full bg-transparent font-display text-4xl font-black tabular outline-none placeholder:text-dim"
          />
          <span className="text-sm text-muted">lb</span>
        </div>
        <p className="mt-3 text-[11px] text-dim">Optional · private · never ranked</p>
      </Card>
    </div>
  );
}

/** Small box to type an exact total (e.g. 23 pages) instead of tapping +1s. */
function ExactInput({ value, max, unit, label, onCommit }: { value: number; max: number; unit: string; label: string; onCommit: (n: number) => void }) {
  return (
    <label className="flex h-9 items-center gap-1 rounded-full border border-line bg-surface-2 pl-3 pr-3 text-sm focus-within:border-volt/60">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-dim">Set</span>
      <NumberInput
        value={value}
        min={0}
        max={max}
        commit="blur"
        onValueChange={(n) => n !== value && onCommit(n)}
        aria-label={label}
        unstyled
        className="w-12 bg-transparent text-center font-semibold tabular outline-none"
      />
      <span className="text-xs text-muted">{unit}</span>
    </label>
  );
}

// ---------------------------------------------------------------------
// Goals from your other squads (e.g. a hometown squad), checked off here
// ---------------------------------------------------------------------
export function SquadGoalsCard({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const { me } = useApp();
  if (!me.extraTasks.length) return null;
  const names = new Map(me.groups.map((g) => [g.id, g.name]));
  const bySquad = [...new Set(me.extraTasks.map((t) => t.group_id))];
  return (
    <Card id="squad-goals" className="scroll-mt-24">
      {bySquad.map((gid) => (
        <div key={gid} className="mb-3 last:mb-0">
          <h2 className="mb-2 font-display text-lg font-bold">{names.get(gid) ?? "Squad"} goals</h2>
          <div className="space-y-2">
            {me.extraTasks
              .filter((t) => t.group_id === gid)
              .map((t) => {
                const done = !!day.log?.custom?.[t.id];
                return (
                  <button
                    key={t.id}
                    disabled={readOnly}
                    onClick={() => day.patch({ custom: { ...(day.log?.custom ?? {}), [t.id]: !done } })}
                    className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left", done ? "border-volt/40 bg-volt/10" : "border-line bg-surface-2")}
                    aria-pressed={done}
                  >
                    <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border", done ? "border-volt bg-volt text-black" : "border-line")}>
                      {done && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 text-sm font-semibold">{t.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </Card>
  );
}
