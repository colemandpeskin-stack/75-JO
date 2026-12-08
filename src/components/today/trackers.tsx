"use client";
import * as React from "react";
import Link from "next/link";
import { BookOpen, Camera, Check, ChevronRight, Droplets, Minus, Moon, Plus, Scale, Trash2, Beef } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { Bar } from "@/components/ui/ring";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/misc";
import { useApp } from "@/components/app/app-provider";
import type { TaskStatus } from "@/lib/challenge";
import type { LogPatch } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import type { DayData } from "./use-day";
import { ProofPhoto, useProofCapture } from "./proof";

// ---------------------------------------------------------------------
// Checklist
// ---------------------------------------------------------------------
export function Checklist({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const { tasks } = day.evaluation;
  const core = tasks.filter((t) => t.group === "core");
  const life = tasks.filter((t) => t.group === "lifestyle");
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
        <h2 className="font-display text-lg font-bold">Core standard</h2>
        <span className="text-xs font-semibold text-muted tabular">
          {core.filter((t) => t.done).length}/{core.length}
        </span>
      </div>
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

function TaskRow({ t, onClick, readOnly, busy }: { t: TaskStatus; onClick: () => void; readOnly?: boolean; busy?: boolean }) {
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
            "grid size-7 shrink-0 place-items-center rounded-full border-2 transition-all",
            t.done ? "border-volt bg-volt text-black animate-pop" : t.progress > 0 ? "border-volt/50" : "border-line",
          )}
          style={!t.done && t.progress > 0 ? { background: `conic-gradient(rgb(44 245 139 / 0.35) ${t.progress * 360}deg, transparent 0)` } : undefined}
        >
          {t.done && <Check className="size-4" strokeWidth={3} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold", t.done && "text-muted line-through decoration-volt/60")}>{t.label}</span>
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
  const target = me.settings.water_target_oz;
  const set = (v: number) => day.patch({ water_oz: Math.max(0, Math.min(400, v)) });
  const pct = Math.min(1, water / target);
  return (
    <Card id="water" className="scroll-mt-24">
      <SectionTitle action={<span className="text-xs text-muted">{Math.round((water / 128) * 100) / 100} gal</span>}>Water</SectionTitle>
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-line bg-surface-2">
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1a8cff] to-[#5cc8ff] transition-[height] duration-700" style={{ height: `${pct * 100}%` }} />
          <Droplets className="absolute left-1/2 top-2 size-4 -translate-x-1/2 text-white/70" />
        </div>
        <div className="flex-1">
          <p className="font-display text-5xl font-black tabular">
            {water}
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
  const target = me.settings.protein_target;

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
  const target = me.settings.pages_target;
  const set = (v: number) => day.patch({ pages_read: Math.max(0, Math.min(2000, v)) });
  return (
    <Card id="reading" className="scroll-mt-24">
      <SectionTitle action={<BookOpen className="size-5 text-muted" />}>Reading</SectionTitle>
      <div className="flex items-end justify-between gap-4">
        <p className="font-display text-5xl font-black tabular">
          {pages}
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
        </div>
      )}
      <ProofPhoto day={day} date={day.date} k="reading" readOnly={readOnly} />
      <p className="mt-3 text-xs text-dim">Nonfiction only. Physical or e-book — audiobooks don&apos;t count.</p>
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
        <p className="mt-2 font-display text-4xl font-black tabular">
          {sleep ?? "–"}
          <span className="text-sm text-muted"> / {me.settings.sleep_target}h</span>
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
