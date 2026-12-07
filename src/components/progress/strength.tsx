"use client";
import { Dumbbell } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { diffDays } from "@/lib/dates";
import type { Workout } from "@/lib/api/types";

/** Personal records: heaviest set per exercise, with first-logged weight for progress. */
export function StrengthCard({ workouts, start }: { workouts: Workout[]; start: string }) {
  const map = new Map<string, { name: string; best: number; reps: number; day: number; first: number }>();
  for (const w of [...workouts].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    for (const e of w.exercises ?? []) {
      if (!e.weight) continue;
      const key = e.name.trim().toLowerCase();
      const cur = map.get(key);
      if (!cur) map.set(key, { name: e.name.trim(), best: e.weight, reps: e.reps, day: diffDays(w.log_date, start) + 1, first: e.weight });
      else if (e.weight > cur.best) Object.assign(cur, { best: e.weight, reps: e.reps, day: diffDays(w.log_date, start) + 1 });
    }
  }
  const rows = [...map.values()].sort((a, b) => b.best - a.best).slice(0, 8);
  const totalVolume = workouts.reduce((a, w) => a + (w.exercises ?? []).reduce((s, e) => s + e.sets * e.reps * e.weight, 0), 0);
  return (
    <Card>
      <SectionTitle action={<Dumbbell className="size-5 text-muted" />}>Personal records</SectionTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Log exercises with weight on your workouts and your PRs show up here.</p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.name} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{r.name}</p>
                  <p className="text-xs text-muted">
                    Day {r.day} · {r.reps} reps
                    {r.best > r.first && <span className="text-volt"> · +{r.best - r.first} lb since start</span>}
                  </p>
                </div>
                <p className="font-display text-2xl font-black tabular">
                  {r.best}
                  <span className="text-xs text-muted"> lb</span>
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-dim">Total volume lifted: {totalVolume.toLocaleString()} lb</p>
        </>
      )}
    </Card>
  );
}
