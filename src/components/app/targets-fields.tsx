"use client";
import { Minus, Plus } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { NumberInput } from "@/components/ui/number-input";

export interface Targets {
  protein_target: number;
  water_target_oz: number;
  sleep_target: number;
  pages_target: number;
  creatine_enabled: boolean;
}

function Stepper({
  label,
  hint,
  value,
  step,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  step: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 10) / 10)));
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-2 p-4">
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => set(value - step)} className="grid size-9 place-items-center rounded-full border border-line hover:bg-surface">
          <Minus className="size-4" />
        </button>
        <div className="flex w-20 items-baseline justify-center">
          <NumberInput
            value={value}
            min={min}
            max={max}
            decimal={step < 1}
            commit="blur"
            onValueChange={set}
            aria-label={label}
            unstyled
            className="w-12 rounded-md bg-transparent text-center font-display text-2xl font-bold tabular outline-none focus:bg-surface focus:ring-2 focus:ring-volt/30"
          />
          <span className="ml-0.5 text-xs font-semibold text-muted">{unit}</span>
        </div>
        <button type="button" aria-label={`Increase ${label}`} onClick={() => set(value + step)} className="grid size-9 place-items-center rounded-full border border-line hover:bg-surface">
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function TargetsFields({
  value,
  onChange,
  className,
  skip,
}: {
  value: Targets;
  onChange: (v: Targets) => void;
  className?: string;
  /** Tasks left out of this person's plan: their targets are hidden. */
  skip?: readonly string[];
}) {
  const patch = (p: Partial<Targets>) => onChange({ ...value, ...p });
  const on = (k: string) => !skip?.includes(k);
  return (
    <div className={cn("space-y-3", className)}>
      {on("protein") && (
        <Stepper label="Protein" hint="Challenge default is 180–200 g" value={value.protein_target} step={5} min={50} max={400} unit="g" onChange={(v) => patch({ protein_target: v })} />
      )}
      {on("water") && (
        <Stepper label="Water" hint="1 gallon = 128 oz. Adjust if medically needed." value={value.water_target_oz} step={8} min={16} max={200} unit="oz" onChange={(v) => patch({ water_target_oz: v })} />
      )}
      {on("sleep") && (
        <Stepper label="Sleep" hint="Aim for eight" value={value.sleep_target} step={0.5} min={4} max={12} unit="h" onChange={(v) => patch({ sleep_target: v })} />
      )}
      {on("reading") && (
        <Stepper label="Reading" hint="Nonfiction pages per day" value={value.pages_target} step={1} min={1} max={200} unit="pg" onChange={(v) => patch({ pages_target: v })} />
      )}
      {on("creatine") && (
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface-2 p-4">
        <div>
          <p className="font-semibold">Track 5g creatine</p>
          <p className="mt-0.5 text-xs text-muted">Turn off if it isn&apos;t appropriate for you.</p>
        </div>
        <Switch checked={value.creatine_enabled} onCheckedChange={(c) => patch({ creatine_enabled: c })} aria-label="Track creatine" />
      </div>
      )}
    </div>
  );
}
