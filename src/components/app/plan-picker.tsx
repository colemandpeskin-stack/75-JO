"use client";
import * as React from "react";
import { Check } from "lucide-react";
import { Segmented } from "@/components/ui/misc";
import { CORE_KEYS, LIFESTYLE_GOALS, PLAN_LABELS, type PlanKey } from "@/lib/challenge";
import { cn } from "@/lib/utils";

const LIFE_KEYS = LIFESTYLE_GOALS.map((g) => g.key) as PlanKey[];

/**
 * Choose which tasks you track. `skip` is the list of tasks left out; empty means the full 75 JO.
 * `hidden` are lifestyle goals your squad already turned off (not shown).
 */
export function PlanPicker({
  skip,
  onChange,
  hidden = [],
  disabled,
  fullLabel = "Full 75 JO",
  customLabel = "Pick my own",
  fullText,
  optional,
}: {
  skip: string[];
  onChange: (skip: string[]) => void;
  hidden?: readonly string[];
  disabled?: boolean;
  fullLabel?: string;
  customLabel?: string;
  fullText?: string;
  /** Just the chips, nothing required (side squads picking extra trackers). */
  optional?: boolean;
}) {
  const [mode, setMode] = React.useState<"full" | "custom">(skip.length ? "custom" : "full");
  const coreOn = CORE_KEYS.filter((k) => !skip.includes(k)).length;
  const life = LIFE_KEYS.filter((k) => !hidden.includes(k));

  const toggle = (k: PlanKey) => {
    if (disabled) return;
    const off = skip.includes(k);
    if (!optional && !off && CORE_KEYS.includes(k as (typeof CORE_KEYS)[number]) && coreOn <= 1) return; // keep at least one core task
    onChange(off ? skip.filter((x) => x !== k) : [...skip, k]);
  };

  if (optional) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {[...CORE_KEYS, ...life].map((k) => (
          <Chip key={k} k={k} on={!skip.includes(k)} onClick={() => toggle(k)} disabled={disabled} />
        ))}
      </div>
    );
  }

  return (
    <div>
      <Segmented
        value={mode}
        onChange={(m) => {
          if (disabled) return;
          setMode(m);
          if (m === "full") onChange([]);
        }}
        options={[
          { value: "full", label: fullLabel },
          { value: "custom", label: customLabel },
        ]}
        className="mb-5"
      />
      {mode === "full" ? (
        <div className="rounded-2xl border border-volt/30 bg-volt/5 p-4 text-sm">
          <p className="font-semibold">{fullText ?? "All 10 core rules + lifestyle goals"}</p>
          {!fullText && <p className="mt-1 text-muted">The whole challenge. Miss a core rule and the day doesn&apos;t count.</p>}
        </div>
      ) : (
        <>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Daily must-dos · {coreOn} picked</p>
          <div className="grid grid-cols-2 gap-2">
            {CORE_KEYS.map((k) => (
              <Chip key={k} k={k} on={!skip.includes(k)} onClick={() => toggle(k)} disabled={disabled} />
            ))}
          </div>
          {life.length > 0 && (
            <>
              <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Bonus habits</p>
              <div className="grid grid-cols-2 gap-2">
                {life.map((k) => (
                  <Chip key={k} k={k} on={!skip.includes(k)} onClick={() => toggle(k)} disabled={disabled} />
                ))}
              </div>
            </>
          )}
          <p className="mt-3 text-xs text-muted">Your day counts when every must-do you picked is done. Pick at least one.</p>
        </>
      )}
    </div>
  );
}

function Chip({ k, on, onClick, disabled }: { k: PlanKey; on: boolean; onClick: () => void; disabled?: boolean }) {
  const { label, emoji } = PLAN_LABELS[k];
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex items-center gap-2 rounded-2xl border p-3 text-left text-sm font-semibold transition-colors",
        on ? "border-volt/50 bg-volt/10 text-fg" : "border-line bg-surface text-muted line-through decoration-muted/50",
        disabled && "cursor-not-allowed opacity-70",
      )}
    >
      <span className="text-base no-underline">{emoji}</span>
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
      <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-volt bg-volt text-black" : "border-line")}>
        {on && <Check className="size-3" strokeWidth={3} />}
      </span>
    </button>
  );
}
