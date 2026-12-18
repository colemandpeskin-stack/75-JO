"use client";
import * as React from "react";
import { CountFromZero, CountUp } from "@/components/ui/motion";
import { LockInCelebration } from "./celebration";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, CloudOff, Flame, Loader2, Sparkles, Trophy, CalendarClock, BookOpen, Utensils } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { NotificationsButton } from "@/components/app/notifications-sheet";
import { Card, Eyebrow } from "@/components/ui/card";
import { Ring } from "@/components/ui/ring";
import { Button } from "@/components/ui/button";
import { FullPageSpinner } from "@/components/ui/misc";
import { RUSH_PASSES, computeStreaks, dailyMessage, dayNumber, endDate, CORE_RULES, tracks } from "@/lib/challenge";
import { diffDays, formatDate, formatLong } from "@/lib/dates";
import type { DailyLog, RushPass } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useDay } from "./use-day";
import { PointsToday, SidePointsCard } from "@/components/squad/points";
import { Checklist, ProteinCard, ReadingCard, SleepWeightCard, StudyCard, WaterCard } from "./trackers";
import { CrownCard, WheelCard, useAwards } from "@/components/badges/awards";
import { PERKS } from "@/lib/challenge";
import { JoCard } from "./jo";
import { DayCompleteCard, ExcuseCard, GroupSummary, JournalCard, PhotoCard, RushPassCard, WorkoutsCard } from "./sections";

export function TodayView() {
  const { me, today, phase } = useApp();
  const params = useSearchParams();
  const start = me.challenge?.start_date ?? me.group?.start_date ?? today;
  const open = !!me.home.group?.flex; // side-squad home: no end date
  const end = endDate(start);
  const lastLoggable = open || today < end ? today : end;
  const requested = params.get("date");
  const date = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested >= start && requested <= lastLoggable ? requested : lastLoggable;

  if (!me.challenge) return <NoChallenge />;
  if (phase === "upcoming") return <Upcoming start={start} />;
  if (open) return <PointsDayView key={date} date={date} />;
  return <DayView key={date} date={date} start={start} />;
}

/** Today for people whose home squad is a side squad: points, not a checklist. */
function PointsDayView({ date }: { date: string }) {
  const { today } = useApp();
  const day = useDay(date);
  if (day.loading) return <FullPageSpinner />;
  return (
    <div className="space-y-4 stagger">
      {date !== today && (
        <Link href="/today" className="flex items-center gap-2 rounded-2xl border border-flame/30 bg-flame/10 px-4 py-3 text-sm font-semibold text-flame">
          <ArrowLeft className="size-4" /> Editing {formatLong(date)} · back to today
        </Link>
      )}
      <header className="flex items-start justify-between gap-4 animate-rise">
        <div className="min-w-0">
          <Eyebrow>{formatLong(date)}</Eyebrow>
          <h1 className="mt-1 font-display text-[56px] font-black italic leading-[0.85]">{date === today ? "Today" : "That day"}</h1>
        </div>
        <div className="flex flex-col items-end gap-2">
          <NotificationsButton />
          <SaveBadge state={day.saveState} />
        </div>
      </header>
      <PointsToday day={day} />
      <WorkoutsCard day={day} date={date} />
      <StudyCard day={day} />
      <ReadingCard day={day} />
    </div>
  );
}

function DayView({ date, start }: { date: string; start: string }) {
  const { api, me, today, phase } = useApp();
  const skip = [...(me.challenge?.skip_tasks ?? []), ...(me.home.group?.skip_tasks ?? [])];
  // show a tracker if your own plan or any of your other squads tracks it
  const on = (k: string) => tracks(skip, k) || me.groups.some((g) => g.id !== me.home.group?.id && tracks(g.skip_tasks, k));
  const day = useDay(date);
  const awards = useAwards(me.home.group);
  const [history, setHistory] = React.useState<DailyLog[]>([]);
  const [passes, setPasses] = React.useState<RushPass[]>([]);
  const n = dayNumber(start, date);
  const isToday = date === today;

  // celebrate the moment the core standard flips to complete (not on page load)
  const [celebrate, setCelebrate] = React.useState(false);
  const prevCore = React.useRef<boolean | null>(null);
  const coreNow = day.evaluation.coreComplete;
  React.useEffect(() => {
    if (day.loading) return;
    if (prevCore.current === false && coreNow && isToday) setCelebrate(true);
    prevCore.current = coreNow;
  }, [day.loading, coreNow, isToday]);

  const loadMeta = React.useCallback(() => {
    api.getLogs(start, today).then(setHistory).catch(() => {});
    api.getRushPasses().then(setPasses).catch(() => {});
  }, [api, start, today]);
  React.useEffect(loadMeta, [loadMeta]);

  if (day.loading) return <FullPageSpinner />;

  const ev = day.evaluation;
  const days = history
    .filter((h) => h.log_date !== date)
    .map((h) => ({ log_date: h.log_date, completion: h.completion, core_complete: h.core_complete, excused: h.status === "excused" }));
  days.push({ log_date: date, completion: ev.completion, core_complete: ev.coreComplete, excused: day.log?.status === "excused" });
  const streaks = computeStreaks(days, start, today);
  const remaining = RUSH_PASSES - passes.length;

  return (
    <div className="space-y-4 stagger">
      <LockInCelebration open={celebrate} onClose={() => setCelebrate(false)} day={n} streak={streaks.current} perfect={ev.done === ev.total} />
      {!isToday && (
        <Link href="/today" className="flex items-center gap-2 rounded-2xl border border-flame/30 bg-flame/10 px-4 py-3 text-sm font-semibold text-flame">
          <ArrowLeft className="size-4" /> Editing {formatLong(date)} · back to today
        </Link>
      )}
      {phase === "finished" && (
        <Link href="/recap" className="flex items-center justify-between rounded-2xl border border-volt/40 bg-volt/10 px-4 py-3 text-sm font-semibold text-volt">
          <span className="flex items-center gap-2">
            <Trophy className="size-4" /> 75 days complete — see your recap
          </span>
          <span>→</span>
        </Link>
      )}

      <header className="flex items-start justify-between gap-4 animate-rise">
        <div className="min-w-0">
          <Eyebrow>{formatLong(date)}</Eyebrow>
          <h1 className="mt-1 font-display text-[64px] font-black italic leading-[0.85] tabular">
            Day {n}
            <span className="text-2xl text-dim not-italic">/75</span>
          </h1>
          <p className="mt-3 max-w-md text-sm text-muted">{dailyMessage(date, n)}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <NotificationsButton />
          <SaveBadge state={day.saveState} />
        </div>
      </header>

      <Card className="grid grid-cols-[auto_1fr] items-center gap-5 p-4 animate-rise">
        <Ring value={ev.completion / 100} size={112} stroke={11} color={ev.coreComplete ? "var(--color-volt)" : "var(--color-fg)"} glow={ev.coreComplete}>
          <div className="text-center">
            <CountUp value={ev.completion} suffix="%" className="block font-display text-3xl font-black tabular" />
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {ev.done}/{ev.total}
            </div>
          </div>
        </Ring>
        <div className="grid grid-cols-3 gap-2">
          <Stat icon={<Flame className="size-4 text-flame" />} value={streaks.current} label="Streak" accent="text-flame" />
          <Stat icon={<Trophy className="size-4 text-muted" />} value={streaks.longest} label="Best" />
          <Stat icon={<Sparkles className="size-4 text-rush" />} value={remaining} label="Passes" accent="text-rush" />
        </div>
      </Card>

      {day.perks.length > 0 && (
        <Card className="flex items-center gap-3 border-[#ffd166]/40 bg-gradient-to-r from-[#2a2205] to-surface p-4 animate-rise">
          <span className="text-3xl animate-crown">👑</span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffd166]">Crown hit {isToday ? "today" : ""}</p>
            <p className="font-display text-xl font-black italic">{day.perks.map((k) => PERKS[k]?.label ?? k).join(" · ")}</p>
            <p className="text-xs text-muted">
              {(() => {
                const from = [...new Set(day.perkSpins.map((s) => awards?.members.find((m) => m.user_id === s.user_id)?.profile.display_name?.split(" ")[0] ?? "The week's crown winner"))].join(" & ");
                return `${from} won the week's crown wheel and picked you. It's added to your goals, finish it to hit 100%.`;
              })()}
            </p>
          </div>
        </Card>
      )}

      {ev.coreComplete && <DayCompleteCard dayNumber={n} date={date} />}

      {isToday && awards && <CrownCard data={awards} />}
      {isToday && awards && (awards.wheel.canSpin || awards.wheel.mySpin) && <WheelCard data={awards} />}

      <Checklist day={day} />
      <SidePointsCard day={day} />
      {(on("workout1") || on("workout2")) && <WorkoutsCard day={day} date={date} />}
      {on("water") && <WaterCard day={day} />}
      {on("protein") && <ProteinCard day={day} date={date} />}
      {on("reading") && <ReadingCard day={day} />}
      {on("study") && <StudyCard day={day} />}
      <SleepWeightCard day={day} />
      {on("photo") && <PhotoCard day={day} date={date} />}
      {on("journal") && <JournalCard day={day} date={date} />}
      <JoCard day={day} date={date} />
      {on("clean") && (
        <RushPassCard
          date={date}
          passes={passes}
          onUsed={() => {
            loadMeta();
            day.reload();
          }}
        />
      )}
      {!me.group?.flex && <GroupSummary />}
      <ExcuseCard day={day} />
    </div>
  );
}

function Stat({ icon, value, label, accent }: { icon: React.ReactNode; value: number; label: string; accent?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-2 py-3 text-center">
      <div className="flex justify-center">{icon}</div>
      <CountFromZero value={value} className={cn("mt-1 block font-display text-3xl font-black leading-none tabular", accent)} />
      <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
    </div>
  );
}

function SaveBadge({ state }: { state: string }) {
  if (state === "idle") return null;
  return (
    <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted" aria-live="polite">
      {state === "saving" && (
        <>
          <Loader2 className="size-3 animate-spin" /> Saving
        </>
      )}
      {state === "saved" && (
        <>
          <Check className="size-3 text-volt" /> Saved
        </>
      )}
      {state === "error" && (
        <>
          <CloudOff className="size-3 text-danger" /> Not saved
        </>
      )}
    </span>
  );
}

function Upcoming({ start }: { start: string }) {
  const { today, me } = useApp();
  const days = diffDays(start, today);
  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between">
        <div>
          <Eyebrow>{me.group?.name ?? "Your challenge"}</Eyebrow>
          <h1 className="mt-1 font-display text-6xl font-black italic leading-[0.85]">
            {days} {days === 1 ? "day" : "days"}
            <br />
            <span className="text-volt">to lock-in.</span>
          </h1>
        </div>
        <NotificationsButton />
      </header>
      <Card className="flex items-center gap-4">
        <CalendarClock className="size-8 text-volt" />
        <div>
          <p className="font-semibold">Day 1 is {formatLong(start)}</p>
          <p className="text-sm text-muted">Day 75 lands on {formatDate(endDate(start), { month: "long", day: "numeric" })}.</p>
        </div>
      </Card>
      <Card>
        <p className="font-display text-lg font-bold">Use the runway</p>
        <ul className="mt-3 space-y-3 text-sm text-muted">
          <li className="flex gap-3">
            <Utensils className="size-4 shrink-0 text-volt" /> Clear the junk food out. Stock up from the approved list.
          </li>
          <li className="flex gap-3">
            <BookOpen className="size-4 shrink-0 text-volt" /> Pick your first nonfiction book.
          </li>
          <li className="flex gap-3">
            <Sparkles className="size-4 shrink-0 text-volt" /> Admins: set rush dates and lifestyle goals before day one — they lock at the start.
          </li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild size="sm" variant="secondary">
            <Link href="/diet">Diet guide</Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/rules">Rules</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/squad">Invite friends</Link>
          </Button>
        </div>
      </Card>
      <div className="grid gap-2">
        {CORE_RULES.filter((r) => tracks(me.challenge?.skip_tasks, r.key)).map((r, i) => (
          <div key={r.title} className="flex gap-3 rounded-2xl border border-line p-4">
            <span className="font-display font-bold text-volt">{String(i + 1).padStart(2, "0")}</span>
            <span className="text-sm">{r.title}</span>
          </div>
        ))}
      </div>
      <GroupSummary />
    </div>
  );
}

function NoChallenge() {
  return (
    <div className="grid min-h-[60dvh] place-items-center text-center">
      <div>
        <h1 className="font-display text-4xl font-black italic">No active challenge</h1>
        <p className="mt-2 text-muted">Join or create a squad to start your 75 days.</p>
        <Button asChild className="mt-6">
          <Link href="/squad">Find a squad</Link>
        </Button>
      </div>
    </div>
  );
}
