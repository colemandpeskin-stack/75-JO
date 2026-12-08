"use client";
import { Plus, X } from "lucide-react";
import type { Exercise } from "@/lib/api/types";
import { NumberInput } from "@/components/ui/number-input";

const COMMON = [
  "Bench press", "Incline bench press", "Overhead press", "Back squat", "Front squat", "Deadlift", "Romanian deadlift",
  "Barbell row", "Pull-ups", "Chin-ups", "Lat pulldown", "Dips", "Push-ups", "Leg press", "Walking lunge",
  "Bulgarian split squat", "Hip thrust", "Bicep curl", "Hammer curl", "Tricep pushdown", "Lateral raise",
  "Face pull", "Calf raise", "Plank", "Hanging leg raise",
];

export const emptyExercise = (): Exercise => ({ name: "", sets: 3, reps: 10, weight: 0 });

export function volume(list: Exercise[]) {
  return list.reduce((a, e) => a + e.sets * e.reps * e.weight, 0);
}

export function formatExercise(e: Exercise) {
  return `${e.sets}×${e.reps}${e.weight ? ` @ ${e.weight} lb` : " · BW"}`;
}

function Num({ label, value, onChange, max }: { label: string; value: number; onChange: (n: number) => void; max: number }) {
  return (
    <label className="flex flex-col">
      <span className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      <NumberInput
        value={value}
        min={0}
        max={max}
        decimal={label === "Weight"}
        blankZero={label !== "Weight"}
        aria-label={label}
        onValueChange={onChange}
        unstyled
        className="h-10 w-full rounded-lg border border-line bg-surface px-2 text-center text-[16px] tabular outline-none focus:border-volt/60"
      />
    </label>
  );
}

export function ExerciseEditor({ value, onChange }: { value: Exercise[]; onChange: (v: Exercise[]) => void }) {
  const set = (i: number, p: Partial<Exercise>) => onChange(value.map((e, j) => (j === i ? { ...e, ...p } : e)));
  return (
    <div className="space-y-2">
      <datalist id="exercise-names">
        {COMMON.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {value.map((e, i) => (
        <div key={i} className="rounded-2xl border border-line bg-surface-2 p-3">
          <div className="flex items-center gap-2">
            <input
              list="exercise-names"
              value={e.name}
              onChange={(ev) => set(i, { name: ev.target.value.slice(0, 60) })}
              placeholder="Exercise (e.g. Bench press)"
              aria-label={`Exercise ${i + 1} name`}
              className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-[16px] outline-none focus:border-volt/60"
            />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="p-2 text-dim hover:text-danger" aria-label={`Remove exercise ${i + 1}`}>
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Num label="Sets" value={e.sets} max={50} onChange={(n) => set(i, { sets: Math.round(n) })} />
            <Num label="Reps" value={e.reps} max={500} onChange={(n) => set(i, { reps: Math.round(n) })} />
            <Num label="Weight" value={e.weight} max={2000} onChange={(n) => set(i, { weight: Math.round(n * 2) / 2 })} />
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, value.length ? { ...value[value.length - 1]!, name: "" } : emptyExercise()])}
        disabled={value.length >= 30}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-3 text-sm font-semibold text-muted hover:border-volt/50 hover:text-fg"
      >
        <Plus className="size-4" /> Add exercise
      </button>
      {value.some((e) => e.weight > 0) && <p className="text-right text-xs text-muted">Weight in lb · 0 = bodyweight · volume {volume(value).toLocaleString()} lb</p>}
    </div>
  );
}

export function ExerciseList({ list, className }: { list: Exercise[]; className?: string }) {
  if (!list?.length) return null;
  return (
    <ul className={className ?? "mt-2 space-y-1"}>
      {list.map((e, i) => (
        <li key={i} className="flex justify-between gap-3 text-xs">
          <span className="truncate text-fg/90">{e.name}</span>
          <span className="shrink-0 font-semibold text-muted tabular">{formatExercise(e)}</span>
        </li>
      ))}
    </ul>
  );
}
