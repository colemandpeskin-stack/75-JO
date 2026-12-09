"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { Share2, X } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { CountFromZero, fireConfetti, haptic } from "@/components/ui/motion";
import { useAwards, type AwardsData } from "@/components/badges/awards";
import { CHALLENGE_DAYS } from "@/lib/challenge";
import { crownLevel } from "@/lib/crowns";
import { formatDate } from "@/lib/dates";
import { buildWeek, completedWeeks, topBy, type WeekLine, type WeekWrapped } from "@/lib/wrapped";
import { cn, errorMessage } from "@/lib/utils";

const SLIDE_MS = 5500;

interface Slide {
  bg: string;
  confetti?: boolean;
  body: React.ReactNode;
}

const first = (n: string) => n.split(" ")[0];

function Hero({ l, size = 120, ring = "#ffd166" }: { l: WeekLine; size?: number; ring?: string }) {
  return (
    <div className="relative mx-auto w-fit animate-medal">
      <div className="absolute -inset-6 rounded-full blur-2xl" style={{ background: ring, opacity: 0.35 }} />
      <div className="relative rounded-full p-1" style={{ background: ring }}>
        <Avatar name={l.name} src={l.avatar} size={size} className="border-4 border-black" />
      </div>
    </div>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-bold uppercase tracking-[0.3em] text-white/70 animate-rise">{children}</p>;
}
function Big({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("mt-3 font-display text-6xl font-black italic leading-[0.9] animate-rise [animation-delay:0.15s]", className)}>{children}</p>;
}
function Sub({ children }: { children: React.ReactNode }) {
  return <p className="mx-auto mt-4 max-w-xs text-white/75 animate-rise [animation-delay:0.3s]">{children}</p>;
}

function buildSlides(w: WeekWrapped, squad: string): Slide[] {
  const L = w.lines;
  const slides: Slide[] = [];
  slides.push({
    bg: "radial-gradient(120% 80% at 50% 0%, #2cf58b55, transparent), linear-gradient(160deg,#07140d,#0a0a0a 60%,#1a0d2e)",
    body: (
      <>
        <Kicker>{squad}</Kicker>
        <p className="mt-6 font-display text-[5.5rem] font-black italic leading-[0.8] animate-medal">
          WEEK
          <br />
          <span className="text-volt">{w.week}</span>
        </p>
        <p className="mt-3 font-display text-3xl font-black italic tracking-wide animate-rise [animation-delay:0.3s]">WRAPPED</p>
        <Sub>
          {formatDate(w.start)} – {formatDate(w.end)}. Here&apos;s how the squad did.
        </Sub>
        <div className="mt-8 flex justify-center -space-x-3 animate-rise [animation-delay:0.45s]">
          {L.slice(0, 6).map((l) => (
            <Avatar key={l.userId} name={l.name} src={l.avatar} size={44} className="border-2 border-black" />
          ))}
        </div>
      </>
    ),
  });
  slides.push({
    bg: "linear-gradient(160deg,#0b2a1a,#0a0a0a 55%,#06281c)",
    body: (
      <>
        <Kicker>Squad score</Kicker>
        <Big className="text-[7rem] text-volt">
          <CountFromZero value={Math.round(w.squadAvg)} suffix="%" />
        </Big>
        <Sub>
          average completion. {w.fullDays} of {w.possibleDays} possible days fully locked in.
        </Sub>
      </>
    ),
  });
  const mvp = L[0];
  if (mvp)
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #ffd16666, transparent), linear-gradient(160deg,#2a1f02,#0a0a0a)",
      confetti: true,
      body: (
        <>
          <Kicker>🥇 Week {w.week} MVP</Kicker>
          <div className="mt-8">
            <Hero l={mvp} />
          </div>
          <Big className="text-[#ffd166]">{first(mvp.name)}</Big>
          <Sub>
            <CountFromZero value={Math.round(mvp.avg)} suffix="%" /> average, {mvp.fullDays}/7 full days. The bar everyone else is chasing.
          </Sub>
        </>
      ),
    });
  const king = topBy(L, (l) => l.crowns * 10 + l.crownRun);
  if (king && king.crowns > 0) {
    const lvl = crownLevel(king.crownRun);
    slides.push({
      bg: `radial-gradient(90% 60% at 50% 30%, ${lvl.glow}, transparent), linear-gradient(160deg,#1b1405,#0a0a0a)`,
      body: (
        <>
          <Kicker>👑 Crown collector</Kicker>
          <div className="mt-10">
            <Hero l={king} ring={lvl.ring} />
          </div>
          <Big>{first(king.name)}</Big>
          <Sub>
            {king.crowns} crown{king.crowns === 1 ? "" : "s"} this week
            {king.crownRun >= 2 ? `, including a ${king.crownRun}-day run (${lvl.name})` : ""}. {w.totalCrowns} crowns handed out in total.
          </Sub>
        </>
      ),
    });
  }
  const horse = topBy(L, (l) => l.minutes);
  if (horse && horse.minutes > 0)
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #ff6b1a66, transparent), linear-gradient(160deg,#2a1003,#0a0a0a)",
      body: (
        <>
          <Kicker>💪 Workhorse</Kicker>
          <div className="mt-8">
            <Hero l={horse} ring="#ff6b1a" />
          </div>
          <Big className="text-flame">
            {Math.floor(horse.minutes / 60)}h {horse.minutes % 60}m
          </Big>
          <Sub>
            of training from {first(horse.name)} across {horse.workouts} sessions. The squad put in {Math.round(w.totalMinutes / 60)} hours total.
          </Sub>
        </>
      ),
    });
  const worm = topBy(L, (l) => l.pages);
  if (worm && worm.pages > 0)
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #a78bfa66, transparent), linear-gradient(160deg,#170d2e,#0a0a0a)",
      body: (
        <>
          <Kicker>📚 Bookworm</Kicker>
          <div className="mt-8">
            <Hero l={worm} ring="#a78bfa" />
          </div>
          <Big className="text-[#c4b5fd]">
            <CountFromZero value={worm.pages} /> pages
          </Big>
          <Sub>
            {first(worm.name)} read the most. Together you got through {w.totalPages} pages.
          </Sub>
        </>
      ),
    });
  const perfect = topBy(L, (l) => l.perfectDays);
  if (perfect && perfect.perfectDays > 0)
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #60a5fa66, transparent), linear-gradient(160deg,#071a2e,#0a0a0a)",
      body: (
        <>
          <Kicker>💯 Perfectionist</Kicker>
          <div className="mt-8">
            <Hero l={perfect} ring="#60a5fa" />
          </div>
          <Big className="text-[#93c5fd]">{perfect.perfectDays} × 100%</Big>
          <Sub>{first(perfect.name)} checked every single box, core and lifestyle, more than anyone.</Sub>
        </>
      ),
    });
  const improved = topBy(
    L.filter((l) => l.prevAvg !== null),
    (l) => l.avg - (l.prevAvg ?? 0),
  );
  if (improved && improved.prevAvg !== null && improved.avg - improved.prevAvg >= 3)
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #34d39966, transparent), linear-gradient(160deg,#04221a,#0a0a0a)",
      body: (
        <>
          <Kicker>📈 Most improved</Kicker>
          <div className="mt-8">
            <Hero l={improved} ring="#34d399" />
          </div>
          <Big className="text-[#6ee7b7]">+{Math.round(improved.avg - improved.prevAvg)}%</Big>
          <Sub>
            {first(improved.name)} went from {Math.round(improved.prevAvg)}% to {Math.round(improved.avg)}%. That&apos;s the glow-up.
          </Sub>
        </>
      ),
    });
  const last = L[L.length - 1];
  if (last && L.length >= 3 && last.avg < 90)
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #f472b655, transparent), linear-gradient(160deg,#2a0718,#0a0a0a)",
      body: (
        <>
          <Kicker>🎬 Redemption arc loading</Kicker>
          <div className="mt-8">
            <Hero l={last} ring="#f472b6" size={100} />
          </div>
          <Big className="text-[#f9a8d4]">{first(last.name)}</Big>
          <Sub>{Math.round(last.avg)}% this week. Next week&apos;s comeback story starts Monday. Squad, keep them honest.</Sub>
        </>
      ),
    });
  if (w.totalJo > 0) {
    const jo = [...L].sort((a, b) => b.jo - a.jo);
    slides.push({
      bg: "radial-gradient(90% 60% at 50% 30%, #38bdf855, transparent), linear-gradient(160deg,#04162a,#0a0a0a)",
      body: (
        <>
          <Kicker>💦 JO report</Kicker>
          <Big className="text-[#7dd3fc]">
            <CountFromZero value={w.totalJo} />
          </Big>
          <Sub>Squad total this week. Full honesty board:</Sub>
          <ol className="mx-auto mt-5 w-full max-w-xs space-y-1.5 text-left">
            {jo.map((l) => (
              <li key={l.userId} className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2 animate-rise">
                <Avatar name={l.name} src={l.avatar} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{l.name}</span>
                <span className="font-display text-xl font-black tabular">{l.jo}</span>
              </li>
            ))}
          </ol>
        </>
      ),
    });
  }
  slides.push({
    bg: "linear-gradient(160deg,#0d0d0d,#0a0a0a 50%,#07140d)",
    body: (
      <>
        <Kicker>Final standings · week {w.week}</Kicker>
        <ol className="mx-auto mt-6 w-full max-w-sm space-y-2 text-left">
          {L.map((l, i) => (
            <li
              key={l.userId}
              className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5 animate-rise", i === 0 ? "bg-[#ffd166]/15" : "bg-white/5")}
              style={{ animationDelay: `${0.1 + i * 0.08}s` }}
            >
              <span className={cn("w-6 text-center font-display text-xl font-black", i === 0 ? "text-[#ffd166]" : "text-white/60")}>{i + 1}</span>
              <Avatar name={l.name} src={l.avatar} size={34} />
              <span className="min-w-0 flex-1 truncate font-semibold">{l.name}</span>
              {l.crowns > 0 && <span className="text-xs">{l.crowns}👑</span>}
              <span className="font-display text-xl font-black tabular">{Math.round(l.avg)}%</span>
            </li>
          ))}
        </ol>
      </>
    ),
  });
  return slides;
}

export function WrappedStory({ week, onClose }: { week: WeekWrapped; onClose: () => void }) {
  const { api, me } = useApp();
  const toast = useToast();
  const slides = React.useMemo(() => buildSlides(week, me.group?.name ?? "Your squad"), [week, me.group?.name]);
  const [i, setI] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  const lastSlide = i === slides.length - 1;

  React.useEffect(() => {
    if (slides[i]?.confetti) fireConfetti({ count: 180, origin: { x: 0.5, y: 0.35 } });
    haptic(8);
    if (paused || lastSlide) return;
    const t = setTimeout(() => setI((n) => Math.min(slides.length - 1, n + 1)), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, lastSlide, slides]);

  async function share() {
    if (!me.group) return;
    setSharing(true);
    try {
      const mvp = week.lines[0];
      const king = topBy(week.lines, (l) => l.crowns);
      const horse = topBy(week.lines, (l) => l.minutes);
      const parts = [
        `📊 Week ${week.week} Wrapped: squad average ${Math.round(week.squadAvg)}%.`,
        mvp && `🥇 MVP ${mvp.name} (${Math.round(mvp.avg)}%)`,
        king && king.crowns > 0 && `👑 ${king.name} (${king.crowns} crowns)`,
        horse && horse.minutes > 0 && `💪 ${horse.name} (${Math.round(horse.minutes / 60)}h trained)`,
      ].filter(Boolean);
      await api.createPost({ group_id: me.group.id, kind: "milestone", body: parts.join("\n"), meta: { wrapped: week.week } });
      toast("Shared with your squad 🔥");
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSharing(false);
    }
  }

  const s = slides[i]!;
  return (
    <D.Root open onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[90] bg-black" />
        <D.Content className="fixed inset-0 z-[90] mx-auto flex max-w-md flex-col overflow-hidden text-white outline-none" style={{ background: s.bg }}>
          <D.Title className="sr-only">Week {week.week} Wrapped</D.Title>
          <D.Description className="sr-only">Your squad&apos;s week in review</D.Description>
          {/* progress bars */}
          <div className="z-10 flex gap-1 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
            {slides.map((_, k) => (
              <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  key={`${k}-${i}`}
                  className="h-full rounded-full bg-white"
                  style={{
                    width: k < i ? "100%" : k > i ? "0%" : undefined,
                    animation: k === i && !lastSlide ? `wrapped-bar ${SLIDE_MS}ms linear forwards` : undefined,
                    animationPlayState: paused ? "paused" : "running",
                    ...(k === i && lastSlide ? { width: "100%" } : {}),
                  }}
                />
              </div>
            ))}
          </div>
          <div className="z-10 flex items-center justify-between px-4 pt-3">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/70">75 JO Wrapped</p>
            <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-white/10">
              <X className="size-5" />
            </button>
          </div>

          <div
            className="relative flex flex-1 select-none flex-col items-center justify-center px-8 text-center"
            onPointerDown={() => setPaused(true)}
            onPointerUp={(e) => {
              setPaused(false);
              const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
              if (e.clientX - r.left < r.width / 3) setI((n) => Math.max(0, n - 1));
              else setI((n) => Math.min(slides.length - 1, n + 1));
            }}
            onPointerLeave={() => setPaused(false)}
          >
            <div key={i} className="w-full">
              {s.body}
            </div>
          </div>

          {lastSlide && (
            <div className="z-10 space-y-2 px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] animate-rise">
              <Button size="lg" className="w-full bg-volt text-black" loading={sharing} onClick={share}>
                <Share2 /> Share Wrapped to the feed
              </Button>
              <button onClick={() => setI(0)} className="h-10 w-full text-sm font-semibold text-white/70">
                Watch again
              </button>
            </div>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function useWeeks(data: AwardsData | null) {
  const { me, today } = useApp();
  const g = me.group;
  return React.useMemo(() => {
    if (!data || !g) return [];
    const n = completedWeeks(g.start_date, today, CHALLENGE_DAYS);
    return Array.from({ length: n }, (_, k) => buildWeek(k + 1, g.start_date, data.members, data.stats, data.crowns));
  }, [data, g, today]);
}

/** Squad tab: replay any finished week. */
export function WrappedCard({ data }: { data: AwardsData }) {
  const weeks = useWeeks(data);
  const [open, setOpen] = React.useState<WeekWrapped | null>(null);
  if (!weeks.length) return null;
  const latest = weeks[weeks.length - 1]!;
  return (
    <>
      <button onClick={() => setOpen(latest)} className="block w-full text-left">
        <Card className="relative overflow-hidden border-volt/30 bg-[radial-gradient(120%_120%_at_0%_0%,#2cf58b33,transparent),linear-gradient(135deg,#0d1f16,#1a0d2e)] p-5">
          <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-white/10 blur-md animate-shine" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-volt">New · Week {latest.week}</p>
          <p className="mt-1 font-display text-4xl font-black italic leading-none">Squad Wrapped</p>
          <p className="mt-2 text-sm text-muted">
            MVP, crown collector, workhorse and more. Tap to watch. ▶
          </p>
        </Card>
      </button>
      {weeks.length > 1 && (
        <div>
          <SectionTitle>Past Wrapped</SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {weeks
              .slice(0, -1)
              .reverse()
              .map((w) => (
                <button key={w.week} onClick={() => setOpen(w)} className="shrink-0 rounded-2xl border border-line bg-surface px-4 py-3 text-left">
                  <p className="font-display text-xl font-black italic">Week {w.week}</p>
                  <p className="text-xs text-muted">{Math.round(w.squadAvg)}% · MVP {w.lines[0]?.name.split(" ")[0]}</p>
                </button>
              ))}
          </div>
        </div>
      )}
      {open && <WrappedStory week={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Opens the newest Wrapped automatically the first time you open the app after a week ends. */
export function WrappedWatcher() {
  const { me, session } = useApp();
  const data = useAwards();
  const weeks = useWeeks(data);
  const [openWeek, setOpenWeek] = React.useState(0);
  const latestWeek = weeks.length;
  const key = `lockin-wrapped-seen:${me.group?.id}:${session.userId}`;

  React.useEffect(() => {
    if (!latestWeek) return;
    if (Number(localStorage.getItem(key) ?? 0) >= latestWeek) return;
    // give the page a moment first; only mark it seen once it actually opens
    const t = setTimeout(() => {
      localStorage.setItem(key, String(latestWeek));
      setOpenWeek(latestWeek);
    }, 1500);
    return () => clearTimeout(t);
  }, [latestWeek, key]);

  const week = openWeek ? weeks[openWeek - 1] : undefined;
  return week ? <WrappedStory week={week} onClose={() => setOpenWeek(0)} /> : null;
}
