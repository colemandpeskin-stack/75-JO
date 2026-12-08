"use client";
import * as React from "react";
import Link from "next/link";
import { BookOpen, Droplets, Dumbbell, Beef, HeartPulse, Brain, Moon, Sparkles, Camera, NotebookPen, Check, X } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { CHALLENGE_DAYS, STUDY_TARGET, dayState, workoutChecks, type DayState } from "@/lib/challenge";
import { addDays, formatLong } from "@/lib/dates";
import type { DailyLog, Workout } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const STATE_STYLE: Record<DayState, string> = {
  complete: "bg-volt text-black border-volt",
  partial: "bg-volt/15 text-volt border-volt/30",
  missed: "bg-danger/10 text-danger/80 border-danger/25",
  today: "bg-surface-2 text-fg border-fg animate-pulse-volt",
  future: "bg-transparent text-dim border-line/60",
  excused: "bg-excused/15 text-excused border-excused/40",
  rush: "bg-rush/20 text-rush border-rush/50",
  outside: "opacity-0",
};

export const STATE_LABEL: Record<Exclude<DayState, "outside">, string> = {
  complete: "Complete",
  partial: "Partial",
  missed: "Missed",
  today: "Today",
  future: "Upcoming",
  excused: "Health-excused",
  rush: "Rush pass",
};

export function Calendar({ logs, workouts, start }: { logs: DailyLog[]; workouts: Workout[]; start: string }) {
  const { today } = useApp();
  const [selected, setSelected] = React.useState<string | null>(null);
  const map = React.useMemo(() => new Map(logs.map((l) => [l.log_date, l])), [logs]);

  return (
    <Card className="p-4">
      <div className="grid grid-cols-8 gap-1.5">
        {Array.from({ length: CHALLENGE_DAYS }, (_, i) => {
          const date = addDays(start, i);
          const st = dayState(date, map.get(date), start, today);
          const isToday = date === today;
          return (
            <button
              key={date}
              type="button"
              disabled={st === "future"}
              onClick={() => setSelected(date)}
              aria-label={`Day ${i + 1}, ${formatLong(date)}: ${STATE_LABEL[st as Exclude<DayState, "outside">] ?? ""}`}
              className={cn(
                "relative grid aspect-square place-items-center rounded-lg border text-xs font-bold tabular transition active:scale-90",
                STATE_STYLE[st],
                isToday && st !== "today" && "ring-2 ring-fg ring-offset-2 ring-offset-surface",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {(Object.keys(STATE_LABEL) as (keyof typeof STATE_LABEL)[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5 text-[11px] text-muted">
            <span className={cn("size-3 rounded border", STATE_STYLE[k], k === "today" && "animate-none")} />
            {STATE_LABEL[k]}
          </span>
        ))}
      </div>
      <DaySheet date={selected} onClose={() => setSelected(null)} log={selected ? map.get(selected) : undefined} workouts={workouts.filter((w) => w.log_date === selected)} start={start} />
    </Card>
  );
}

function DaySheet({ date, onClose, log, workouts, start }: { date: string | null; onClose: () => void; log?: DailyLog; workouts: Workout[]; start: string }) {
  const { me, today } = useApp();
  if (!date) return null;
  const n = Math.round((Date.parse(date) - Date.parse(start)) / 86400000) + 1;
  const s = me.settings;
  const wc = workoutChecks(workouts);
  const rows = [
    { icon: Check, label: "Diet", value: log?.diet_ok ? "Clean" : "Not logged", ok: !!log?.diet_ok },
    { icon: Dumbbell, label: "Lift", value: wc.lift ? "45+ min" : "Missing", ok: wc.lift },
    { icon: HeartPulse, label: "Cardio", value: wc.cardio ? "45+ min" : "Missing", ok: wc.cardio },
    { icon: Droplets, label: "Water", value: `${log?.water_oz ?? 0} / ${s.water_target_oz} oz`, ok: (log?.water_oz ?? 0) >= s.water_target_oz },
    { icon: Beef, label: "Protein", value: `${log?.protein_g ?? 0} / ${s.protein_target} g`, ok: (log?.protein_g ?? 0) >= s.protein_target },
    { icon: BookOpen, label: "Reading", value: `${log?.pages_read ?? 0} pages`, ok: (log?.pages_read ?? 0) >= s.pages_target },
    { icon: Brain, label: "Productive work", value: `${log?.study_min ?? 0} / ${STUDY_TARGET} min`, ok: (log?.study_min ?? 0) >= STUDY_TARGET },
    { icon: Camera, label: "Photo", value: log?.has_photo ? "Taken" : "Missing", ok: !!log?.has_photo },
    { icon: NotebookPen, label: "Journal", value: log?.has_journal ? "Written" : "Missing", ok: !!log?.has_journal },
    { icon: Moon, label: "Sleep", value: log?.sleep_hours != null ? `${log.sleep_hours} h` : "–", ok: (log?.sleep_hours ?? 0) >= s.sleep_target },
  ];
  return (
    <Dialog open={!!date} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Day ${n}`} description={formatLong(date)}>
        <div className="mb-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">{Math.round(log?.completion ?? 0)}% complete</span>
          {log?.core_complete && <span className="rounded-full bg-volt/15 px-3 py-1 text-xs font-semibold text-volt">Locked in</span>}
          {log?.rush_used && (
            <span className="flex items-center gap-1 rounded-full bg-rush/15 px-3 py-1 text-xs font-semibold text-rush">
              <Sparkles className="size-3" /> Rush pass
            </span>
          )}
          {log?.status === "excused" && (
            <span className="flex items-center gap-1 rounded-full bg-excused/15 px-3 py-1 text-xs font-semibold text-excused">
              <HeartPulse className="size-3" /> Excused
            </span>
          )}
        </div>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {rows.map(({ icon: Icon, label, value, ok }) => (
            <li key={label} className="flex items-center gap-3 px-4 py-3 text-sm">
              <Icon className="size-4 text-muted" />
              <span className="flex-1">{label}</span>
              <span className="text-muted">{value}</span>
              {ok ? <Check className="size-4 text-volt" /> : <X className="size-4 text-dim" />}
            </li>
          ))}
        </ul>
        {log?.status === "excused" && log.excuse_note && <p className="mt-3 text-sm text-muted">“{log.excuse_note}”</p>}
        {date <= today && (
          <Button asChild className="mt-5 w-full" size="lg">
            <Link href={`/today?date=${date}`}>{date === today ? "Open today" : "Review & edit this day"}</Link>
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
