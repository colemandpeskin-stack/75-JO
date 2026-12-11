"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Trophy } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card, Eyebrow } from "@/components/ui/card";
import { FullPageSpinner, Segmented } from "@/components/ui/misc";
import { computeStreaks, endDate } from "@/lib/challenge";
import type { DailyLog, Workout } from "@/lib/api/types";
import { Calendar } from "./calendar";
import { Trends } from "./charts";
import { PhotoGallery } from "./photos";
import { StrengthCard } from "./strength";

type Tab = "calendar" | "trends" | "photos";

export function ProgressView() {
  const { api, me, today } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const tab = (["calendar", "trends", "photos"].includes(params.get("tab") ?? "") ? params.get("tab") : "calendar") as Tab;
  const start = me.challenge?.start_date ?? today;
  const end = endDate(start);
  const [logs, setLogs] = React.useState<DailyLog[] | null>(null);
  const [workouts, setWorkouts] = React.useState<Workout[]>([]);

  React.useEffect(() => {
    const last = today < end ? today : end;
    Promise.all([api.getLogs(start, last), api.getWorkouts(start, last)])
      .then(([l, w]) => {
        setLogs(l);
        setWorkouts(w);
      })
      .catch(() => setLogs([]));
  }, [api, start, end, today]);

  if (!logs) return <FullPageSpinner />;
  const streaks = computeStreaks(
    logs.map((l) => ({ log_date: l.log_date, completion: l.completion, core_complete: l.core_complete, excused: l.status === "excused" })),
    start,
    today,
  );
  const full = logs.filter((l) => l.core_complete).length;
  const hours = Math.round(workouts.reduce((a, w) => a + w.duration_min, 0) / 6) / 10;

  return (
    <div className="space-y-4 stagger">
      <header className="flex items-end justify-between">
        <div>
          <Eyebrow>Your 75</Eyebrow>
          <h1 className="font-display text-5xl font-black italic">Progress</h1>
        </div>
        <Link href="/recap" className="flex items-center gap-1.5 rounded-full border border-line px-3 py-2 text-xs font-semibold uppercase tracking-wider hover:border-volt/50">
          <Trophy className="size-4 text-volt" /> Recap
        </Link>
      </header>
      <div className="grid grid-cols-4 gap-2">
        {[
          { v: full, l: "Full days" },
          { v: streaks.current, l: "Streak", c: "text-flame" },
          { v: workouts.length, l: "Workouts" },
          { v: hours, l: "Hours" },
        ].map((s) => (
          <Card key={s.l} className="p-3 text-center">
            <div className={`font-display text-3xl font-black tabular ${s.c ?? ""}`}>{s.v}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{s.l}</div>
          </Card>
        ))}
      </div>
      <Segmented
        value={tab}
        onChange={(t) => router.replace(`/progress?tab=${t}`, { scroll: false })}
        options={[
          { value: "calendar", label: "Calendar" },
          { value: "trends", label: "Trends" },
          { value: "photos", label: "Photos" },
        ]}
      />
      {tab === "calendar" && <Calendar logs={logs} workouts={workouts} start={start} />}
      {tab === "trends" && (
        <>
          <StrengthCard workouts={workouts} start={start} />
          <Trends logs={logs} start={start} />
        </>
      )}
      {tab === "photos" && <PhotoGallery start={start} />}
    </div>
  );
}
