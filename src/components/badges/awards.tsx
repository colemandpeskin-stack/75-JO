"use client";
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { Lock, Share2 } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card, SectionTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { fireConfetti, haptic } from "@/components/ui/motion";
import { BADGES, TIER_STYLE, computeAwards, type BadgeResult, type MemberAwards } from "@/lib/badges";
import type { Crown, CrownSpin, DayStat, Group, Member } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import { CHALLENGE_DAYS, PERKS, PERK_KEYS } from "@/lib/challenge";
import { latestWheelWeek, localClock, raceWeek, weekStanding } from "@/lib/wheel";
import { addDays, diffDays, formatDate } from "@/lib/dates";

const formatShort = (d: string) => formatDate(d, { weekday: "short", month: "short", day: "numeric" });
import { crownLevel, crownStreak, type CrownLevel } from "@/lib/crowns";
import { AWARDS_REFRESH, SPIN_DONE } from "@/components/today/use-day";

const HEX = "polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)";

// ---------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------
export interface WheelInfo {
  /** latest wheel week whose spin day has come (0 = none yet) */
  week: number;
  standing: ReturnType<typeof weekStanding> | null;
  /** the crown race currently counting toward the next wheel */
  race: ReturnType<typeof weekStanding>;
  raceWeek: number;
  mySpin: CrownSpin | null;
  canSpin: boolean;
}

export interface AwardsData {
  members: Member[];
  stats: DayStat[];
  crowns: Crown[];
  spins: CrownSpin[];
  awards: MemberAwards[];
  todayCrown: Crown | null;
  wheel: WheelInfo;
  reload: () => Promise<void>;
}

/** Crowns, wheel and badges for a 75 JO squad (default: the squad you're viewing). Side squads have none. */
export function useAwards(group?: Group | null): AwardsData | null {
  const { api, me, today, session } = useApp();
  const [raw, setRaw] = React.useState<{ members: Member[]; stats: DayStat[]; crowns: Crown[]; spins: CrownSpin[] } | null>(null);
  const picked = group === undefined ? me.group : group;
  const g = picked?.flex ? null : picked;

  const reload = React.useCallback(async () => {
    if (!g) return;
    try {
      const [members, stats, crowns, spins] = await Promise.all([api.getMembers(g.id), api.groupDayStats(g.id), api.getCrowns(g.id), api.getSpins(g.id)]);
      setRaw({ members, stats, crowns, spins });
    } catch {
      /* keep what we had */
    }
  }, [api, g]);

  React.useEffect(() => {
    reload();
    const onVis = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVis);
    // the day just changed (box checked, workout logged): look for a new crown or badge soon after
    let t: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(t);
      t = setTimeout(reload, 900);
    };
    window.addEventListener(AWARDS_REFRESH, soon);
    window.addEventListener(SPIN_DONE, soon);
    const id = setInterval(onVis, 45000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener(AWARDS_REFRESH, soon);
      window.removeEventListener(SPIN_DONE, soon);
      clearTimeout(t);
      clearInterval(id);
    };
  }, [reload]);

  return React.useMemo(() => {
    if (!raw || !g) return null;
    const awards = computeAwards(raw.members, raw.stats, raw.crowns, g.start_date, today);
    const week = latestWheelWeek(g.start_date, today, CHALLENGE_DAYS);
    const standing = week ? weekStanding(raw.crowns, g.start_date, week) : null;
    const rw = raceWeek(g.start_date, today);
    const mySpin = raw.spins.find((x) => x.week === week && x.user_id === session.userId) ?? null;
    const canSpin = !!standing && standing.settled && standing.winners.includes(session.userId) && !mySpin?.target_id;
    return {
      ...raw,
      awards,
      todayCrown: raw.crowns.find((c) => c.log_date === today) ?? null,
      wheel: { week, standing, race: weekStanding(raw.crowns, g.start_date, rw), raceWeek: rw, mySpin, canSpin },
      reload,
    };
  }, [raw, g, today, session.userId, reload]);
}
// ---------------------------------------------------------------------
// The medal
// ---------------------------------------------------------------------
export function Medal({ r, size = 64, glow }: { r: BadgeResult; size?: number; glow?: boolean }) {
  const t = TIER_STYLE[r.def.tier];
  return (
    <div className={cn("relative shrink-0", !r.earned && "opacity-60")} style={{ width: size, height: size * 1.08 }}>
      {glow && r.earned && <div className="absolute -inset-3 rounded-full bg-[radial-gradient(closest-side,rgba(255,230,128,0.35),transparent)] animate-[glow_3s_ease-in-out_infinite]" />}
      <div className={cn("absolute inset-0 bg-gradient-to-br", r.earned ? t.ring : "from-[#3a3a3a] to-[#1f1f1f]")} style={{ clipPath: HEX }} />
      <div
        className={cn("absolute inset-[3px] grid place-items-center overflow-hidden bg-gradient-to-br", r.earned ? t.bg : "from-[#1a1a1a] to-[#0f0f0f]")}
        style={{ clipPath: HEX }}
      >
        <span className={cn("select-none leading-none", !r.earned && "grayscale")} style={{ fontSize: size * 0.42 }}>
          {r.def.emoji}
        </span>
        {r.earned && <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-white/25 blur-sm animate-shine" />}
        {!r.earned && (
          <span className="absolute bottom-[14%] grid size-[30%] place-items-center rounded-full bg-black/70">
            <Lock className="size-[60%] text-muted" />
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Crown visuals (they level up with back-to-back crowns)
// ---------------------------------------------------------------------
export function CrownAvatar({ name, src, size, level }: { name: string | null; src: string | null; size: number; level: CrownLevel }) {
  const pad = Math.max(3, Math.round(size / 18));
  return (
    <div className="relative shrink-0" style={{ width: size + pad * 2, height: size + pad * 2 }}>
      <div
        className={cn("absolute inset-0 rounded-full", level.spin && "animate-spin-slow")}
        style={{ background: level.ring, boxShadow: `0 0 ${size / 3}px ${level.glow}` }}
      />
      <div className="absolute rounded-full bg-surface" style={{ inset: pad - 1 }} />
      <div className="absolute" style={{ inset: pad }}>
        <Avatar name={name} src={src} size={size} />
      </div>
      <span
        className="absolute left-1/2 -translate-x-1/2 animate-crown leading-none"
        style={{ top: -size * 0.42, fontSize: size * 0.5, filter: `drop-shadow(0 0 ${size / 6}px ${level.glow})` }}
      >
        {level.crown}
      </span>
      {level.side && (
        <>
          <span className="absolute animate-float leading-none" style={{ left: -size * 0.18, top: -size * 0.1, fontSize: size * 0.28 }}>{level.side}</span>
          <span className="absolute animate-float leading-none [animation-delay:0.6s]" style={{ right: -size * 0.18, top: -size * 0.1, fontSize: size * 0.28 }}>{level.side}</span>
        </>
      )}
      {level.level >= 2 && (
        <span
          className="absolute -bottom-1 -right-1 rounded-full px-1.5 py-0.5 text-[10px] font-black text-black"
          style={{ background: level.ring.includes("conic") ? level.text : level.ring }}
        >
          x{level.level >= 5 ? "5+" : level.level}
        </span>
      )}
    </div>
  );
}

const firstName = (m: Member | undefined, fallback = "Someone") => m?.profile.display_name?.split(" ")[0] ?? fallback;

export function CrownCard({ data }: { data: AwardsData }) {
  const { session, today } = useApp();
  const crown = data.todayCrown;
  const holder = crown ? data.members.find((m) => m.user_id === crown.user_id) : null;
  const mine = crown?.user_id === session.userId;
  const streak = holder ? crownStreak(data.crowns, holder.user_id, today) : 0;
  const level = crownLevel(streak);
  const leaders = data.awards.filter((a) => a.crowns > 0).sort((a, b) => b.crowns - a.crowns).slice(0, 3);
  const name = (id: string) => data.members.find((m) => m.user_id === id)?.profile.display_name ?? "Someone";

  return (
    <Card className="relative overflow-hidden" style={holder ? { borderColor: level.glow } : undefined}>
      <div className="pointer-events-none absolute -right-10 -top-10 size-48 rounded-full" style={{ background: `radial-gradient(closest-side, ${holder ? level.glow : "rgba(255,209,102,0.25)"}, transparent)`, opacity: 0.45 }} />
      <div className="relative flex items-center gap-4 pt-3">
        {holder ? (
          <CrownAvatar name={holder.profile.display_name} src={holder.profile.avatar_url} size={56} level={level} />
        ) : (
          <div className="grid size-[62px] place-items-center rounded-full border-2 border-dashed border-[#ffd166]/50 text-3xl animate-crown">👑</div>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: holder ? level.text : "#ffd166" }}>
            {holder && streak >= 2 ? `${level.name} · ${streak} in a row` : "Today's crown"}
            {crown && (
              <span className={cn("rounded-full px-1.5 py-0.5 text-[9px] tracking-wider", crown.final ? "bg-[#ffd166]/20 text-[#ffd166]" : "bg-white/10 text-muted")}>
                {crown.final ? "🔒 Locked" : "Leading"}
              </span>
            )}
          </p>
          {holder && crown ? (
            <>
              <p className="truncate font-display text-2xl font-black italic">
                {mine ? "You" : holder.profile.display_name} {crown.final ? "took it" : mine ? "are leading" : "is leading"}
              </p>
              <p className="text-xs text-muted">
                Done at {localClock(crown.local_sec)} {mine ? "your" : "their"} time{crown.final ? "" : " · locks when nobody can beat it"}
              </p>
            </>
          ) : (
            <>
              <p className="font-display text-2xl font-black italic">Up for grabs</p>
              <p className="text-xs text-muted">Earliest finish time on your logged lift and cardio, with your hour of work done too. Your own clock.</p>
            </>
          )}
        </div>
      </div>

      {leaders.length > 0 && (
        <div className="relative mt-4 border-t border-line pt-3 text-xs">
          <p className="mb-2 font-semibold uppercase tracking-wider text-dim">Most crowns</p>
          <div className="flex flex-wrap gap-1.5">
            {leaders.map((l, i) => (
              <span key={l.userId} className={cn("rounded-full px-2.5 py-1 font-semibold", i === 0 ? "bg-[#ffd166]/15 text-[#ffd166]" : "bg-surface-2 text-muted")}>
                {name(l.userId).split(" ")[0]} · {l.crowns}👑
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

/** The weekly punishment wheel: who's spinning, who got hit, and this week's crown race. */
export function WheelCard({ data }: { data: AwardsData }) {
  const { session, today, me } = useApp();
  const [open, setOpen] = React.useState(false);
  const { week, standing, race, raceWeek: rw, mySpin, canSpin } = data.wheel;
  const member = (id: string | null) => data.members.find((m) => m.user_id === id);
  const who = (id: string | null) => (id === session.userId ? "you" : firstName(member(id)));
  const Who = (id: string | null) => (id === session.userId ? "You" : firstName(member(id)));
  // show last wheel's results for two days, or while it still needs the spinner's action
  const showLast = !!standing && standing.winners.length > 0 && (today <= addDays(standing.spin, 1) || canSpin);
  const spins = data.spins.filter((x) => x.week === week);
  const raceRows = data.members
    .map((m) => ({ m, n: race.counts.get(m.user_id) ?? 0 }))
    .sort((a, b) => b.n - a.n);
  const spinDayNum = 7 * rw;
  if (!me.group || (spinDayNum > CHALLENGE_DAYS && !showLast)) return null;

  return (
    <Card className="relative overflow-hidden">
      <SectionTitle action={<span className="text-xs text-muted">Spins on day {spinDayNum}</span>}>🎡 Weekly crown wheel</SectionTitle>
      {showLast && standing && (
        <div className="mb-4 rounded-2xl border border-[#ffd166]/30 bg-[#ffd166]/5 p-3 text-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffd166]">Week {week} wheel · {standing.max} crown{standing.max === 1 ? "" : "s"}</p>
          <ul className="mt-2 space-y-1.5">
            {standing.winners.map((u) => {
              const sp = spins.find((x) => x.user_id === u);
              return (
                <li key={u} className="text-xs">
                  {sp?.target_id ? (
                    <>🎯 {Who(u)} hit <b>{who(sp.target_id)}</b> with <b>{PERKS[sp.perk]?.label ?? sp.perk}</b>{sp.applies_on ? ` (${formatShort(sp.applies_on)})` : ""}</>
                  ) : sp ? (
                    <>{Who(u)} spun <b>{PERKS[sp.perk]?.label ?? sp.perk}</b> and {u === session.userId ? "need" : "is"} picking who gets it…</>
                  ) : !standing.settled ? (
                    <>Waiting for the week&apos;s last crown to lock in…</>
                  ) : (
                    <>{u === session.userId ? "Your spin is ready" : `Waiting on ${who(u)} to spin…`}</>
                  )}
                </li>
              );
            })}
          </ul>
          {canSpin && (
            <Button size="sm" className="mt-3 w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" onClick={() => setOpen(true)}>
              {mySpin ? `🎯 Pick who gets ${PERKS[mySpin.perk]?.label ?? "it"}` : "🎡 Spin the wheel"}
            </Button>
          )}
        </div>
      )}
      <p className="mb-2 text-xs text-muted">
        Most crowns from day {diffDays(race.from, me.group.start_date) + 1}–{diffDays(race.to, me.group.start_date) + 1} spins the wheel on day {spinDayNum} and picks someone to take the extra.
      </p>
      <ul className="space-y-1">
        {raceRows.map(({ m, n }) => (
          <li key={m.user_id} className={cn("flex items-center gap-2.5 rounded-xl px-2 py-1.5", n > 0 && n === race.max && "bg-[#ffd166]/10")}>
            <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={26} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{m.profile.display_name ?? "Squad member"}{m.user_id === session.userId && <span className="ml-1 text-xs font-normal text-muted">(you)</span>}</span>
            <span className="font-display text-lg font-black tabular">{n}</span>
            <span className="text-sm">👑</span>
          </li>
        ))}
      </ul>
      {open && <CrownWheel week={week} onDone={() => { setOpen(false); data.reload(); }} />}
    </Card>
  );
}

// ---------------------------------------------------------------------
// The crown wheel: spin, then pick who in the squad takes it
// ---------------------------------------------------------------------
type WheelPhase = "loading" | "ready" | "spinning" | "pick" | "giving" | "done";

export function CrownWheel({ week, onDone }: { week: number; onDone: () => void }) {
  const { api, me, session } = useApp();
  const toast = useToast();
  const seg = 360 / PERK_KEYS.length;
  const landOn = (perk: string, turns: number) => 360 * turns + (360 - (Math.max(0, PERK_KEYS.indexOf(perk)) * seg + seg / 2)) + (Math.random() - 0.5) * seg * 0.6;
  const [angle, setAngle] = React.useState(0);
  const [phase, setPhase] = React.useState<WheelPhase>("loading");
  const [result, setResult] = React.useState<string | null>(null);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [target, setTarget] = React.useState<string | null>(null);
  const [landsOn, setLandsOn] = React.useState<string | null>(null);
  const gid = me.group?.id;

  // pick up where we left off: already spun? already handed out?
  React.useEffect(() => {
    if (!gid) return;
    let off = false;
    Promise.all([api.getMembers(gid), api.groupDayStats(gid), api.getSpins(gid).catch(() => [] as CrownSpin[])])
      .then(([m, , spins]) => {
        if (off) return;
        setMembers(m);
        const s = spins.find((x) => x.week === week && x.user_id === session.userId);
        if (!s) return setPhase("ready");
        setResult(s.perk);
        setAngle(landOn(s.perk, 0));
        if (s.target_id) {
          setTarget(s.target_id);
          setLandsOn(s.applies_on);
          setPhase("done");
        } else setPhase("pick");
      })
      .catch(() => !off && setPhase("ready"));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, gid, week, session.userId]);

  const others = members.filter((m) => m.user_id !== session.userId);
  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.profile.display_name ?? "them";

  async function spin() {
    setPhase("spinning");
    haptic(20);
    try {
      const perk = await api.spinCrownWheel(week);
      setAngle(landOn(perk, 7));
      setTimeout(() => {
        setResult(perk);
        setPhase("pick");
        haptic([30, 50, 30]);
        fireConfetti({ count: 120, origin: { x: 0.5, y: 0.35 } });
      }, 5200);
    } catch (e) {
      toast(errorMessage(e), "error");
      setPhase("ready");
    }
  }

  async function give() {
    if (!target) return;
    setPhase("giving");
    try {
      const day = await api.giveCrownPerk(week, target);
      setLandsOn(day);
      setPhase("done");
      haptic([30, 50, 30]);
      fireConfetti({ count: 160, origin: { x: 0.5, y: 0.4 } });
      window.dispatchEvent(new Event(SPIN_DONE));
    } catch (e) {
      toast(errorMessage(e), "error");
      setPhase("pick");
    }
  }

  async function share() {
    if (!me.group || !result || !target) return;
    try {
      await api.createPost({
        group_id: me.group.id,
        kind: "achievement",
        body: `🎡 Most crowns in week ${week}. Spun the wheel and hit ${nameOf(target).split(" ")[0]} with ${PERKS[result]?.label}. Get to work.`,
        meta: { wheel: week, perk: result, target },
      });
      toast("Shared with your squad 🔥");
      onDone();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  const R = 150;
  const arc = (i: number) => {
    const a0 = ((i * seg - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
    return `M${R},${R} L${R + R * Math.cos(a0)},${R + R * Math.sin(a0)} A${R},${R} 0 0 1 ${R + R * Math.cos(a1)},${R + R * Math.sin(a1)} Z`;
  };
  const picking = phase === "pick" || phase === "giving";
  const size = picking || phase === "done" ? 190 : 300;
  const label = result ? `${PERKS[result]?.emoji} ${PERKS[result]?.label}` : "";

  return (
    <D.Root open onOpenChange={(o) => !o && phase !== "spinning" && phase !== "giving" && onDone()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[88] bg-black/90 backdrop-blur-lg" />
        <D.Content className="fixed inset-0 z-[88] flex flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center outline-none">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffd166]">Week {week} crown wheel</p>
          <D.Title className="mt-1 font-display text-4xl font-black italic">
            {phase === "done" ? "Delivered 😈" : picking ? "Who gets it?" : "Spin the wheel"}
          </D.Title>
          <D.Description className="mt-1 max-w-xs text-sm text-muted">
            {phase === "done"
              ? `${nameOf(target).split(" ")[0]} has to do it on ${landsOn ? formatShort(landsOn) : "their next day"} to hit 100%.`
              : picking
                ? "Pick someone else in the challenge. It's added to their next day, and they need it to hit 100%."
                : `Most crowns in week ${week}. Whatever it lands on, you hand to someone else in the squad.`}
          </D.Description>

          <div className="relative mt-6 shrink-0 transition-all duration-500" style={{ width: size, height: size }}>
            <div className="absolute -inset-4 rounded-full bg-[radial-gradient(closest-side,rgba(255,209,102,0.35),transparent)] animate-[glow_3s_ease-in-out_infinite]" />
            <div className="absolute left-1/2 top-[-14px] z-10 -translate-x-1/2 drop-shadow-[0_0_8px_rgba(255,209,102,0.9)]">
              <div className="h-0 w-0 border-x-[14px] border-t-[26px] border-x-transparent border-t-[#ffd166]" />
            </div>
            <svg
              viewBox={`0 0 ${R * 2} ${R * 2}`}
              className="relative size-full rounded-full shadow-[0_0_0_6px_#ffd166,0_0_40px_rgba(255,209,102,0.5)]"
              style={{ transform: `rotate(${angle}deg)`, transition: phase === "spinning" ? "transform 5s cubic-bezier(0.12, 0.8, 0.12, 1)" : "none" }}
            >
              {PERK_KEYS.map((k, i) => {
                const mid = ((i + 0.5) * seg - 90) * (Math.PI / 180);
                const tx = R + R * 0.68 * Math.cos(mid);
                const ty = R + R * 0.68 * Math.sin(mid);
                return (
                  <g key={k}>
                    <path d={arc(i)} fill={PERKS[k]!.color} stroke="#0a0a0a" strokeWidth={2} opacity={result && result !== k ? 0.35 : 1} />
                    <g transform={`translate(${tx} ${ty}) rotate(${(i + 0.5) * seg})`}>
                      <text textAnchor="middle" y={-4} fontSize="15">{PERKS[k]!.emoji}</text>
                      <text textAnchor="middle" y={11} fontSize="8.5" fontWeight="800" fill="#0a0a0a">{PERKS[k]!.short}</text>
                    </g>
                  </g>
                );
              })}
              <circle cx={R} cy={R} r={26} fill="#0a0a0a" stroke="#ffd166" strokeWidth={4} />
              <text x={R} y={R + 8} textAnchor="middle" fontSize="22">👑</text>
            </svg>
          </div>

          {result && phase !== "ready" && phase !== "spinning" && (
            <p className="mt-6 font-display text-3xl font-black italic animate-zoom" style={{ color: PERKS[result]?.color }}>{label}</p>
          )}

          {picking && (
            <div className="mt-4 w-full max-w-xs">
              {others.length === 0 ? (
                <p className="text-sm text-muted">No one else in the squad yet. Invite people to hand it out.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {others.map((m) => {
                    return (
                      <button
                        key={m.user_id}
                        disabled={phase === "giving"}
                        onClick={() => setTarget(m.user_id)}
                        className={cn(
                          "flex items-center gap-3 rounded-2xl border px-3 py-2 text-left transition",
                          target === m.user_id ? "border-[#ffd166] bg-[#ffd166]/15" : "border-line bg-surface",
                        )}
                      >
                        <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{m.profile.display_name ?? "Squad member"}</span>
                        </span>
                        {target === m.user_id && <span className="text-xl">🎯</span>}
                      </button>
                    );
                  })}
                </div>
              )}
              <Button size="lg" className="mt-4 w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" loading={phase === "giving"} disabled={!target} onClick={give}>
                {target ? `Hit ${nameOf(target).split(" ")[0]} with it` : "Pick someone"}
              </Button>
              <button onClick={onDone} disabled={phase === "giving"} className="mt-1 h-11 w-full text-sm font-semibold text-muted">Decide later</button>
            </div>
          )}

          {phase === "done" && (
            <div className="mt-4 w-full max-w-xs animate-zoom">
              <div className="flex items-center justify-center gap-2">
                <Avatar name={nameOf(target)} src={members.find((m) => m.user_id === target)?.profile.avatar_url ?? null} size={40} />
                <p className="text-sm text-muted">Sent to <b className="text-foreground">{nameOf(target)}</b>. They got a notification.</p>
              </div>
              <Button size="lg" className="mt-5 w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" onClick={share}>
                <Share2 /> Post it in the feed
              </Button>
              <button onClick={onDone} className="mt-2 h-11 w-full text-sm font-semibold text-muted">Done</button>
            </div>
          )}

          {(phase === "ready" || phase === "spinning" || phase === "loading") && (
            <Button size="lg" className="mt-8 w-full max-w-xs bg-[#ffd166] text-black hover:bg-[#ffd166]/90" loading={phase !== "ready"} onClick={spin} disabled={phase !== "ready"}>
              {phase === "spinning" ? "Spinning…" : "🎡 SPIN"}
            </Button>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

// ---------------------------------------------------------------------
// Squad badge board
// ---------------------------------------------------------------------
export function BadgeBoard({ data }: { data: AwardsData }) {
  const { session } = useApp();
  const [open, setOpen] = React.useState<string | null>(null);
  const rows = data.members
    .map((m) => ({ m, a: data.awards.find((x) => x.userId === m.user_id)! }))
    .sort((x, y) => y.a.earned.length - x.a.earned.length);
  const sel = rows.find((r) => r.m.user_id === open);

  return (
    <div>
      <SectionTitle action={<span className="text-xs text-muted">{BADGES.length} to collect</span>}>Badges</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {rows.map(({ m, a }) => {
            const top = [...a.earned].sort((x, y) => tierRank(y.def.tier) - tierRank(x.def.tier)).slice(0, 4);
            return (
              <li key={m.user_id}>
                <button onClick={() => setOpen(m.user_id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {m.profile.display_name ?? m.profile.username}
                      {m.user_id === session.userId && <span className="text-xs font-normal text-muted"> (you)</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {a.earned.length}/{BADGES.length} badges{a.crowns ? ` · ${a.crowns}👑` : ""}
                    </p>
                  </div>
                  <div className="flex -space-x-2">
                    {top.length ? top.map((r) => <Medal key={r.def.id} r={r} size={30} />) : <span className="text-xs text-dim">None yet</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      <Dialog open={!!sel} onOpenChange={(o) => !o && setOpen(null)}>
        {sel && (
          <DialogContent
            title={`${sel.m.user_id === session.userId ? "Your" : `${sel.m.profile.display_name?.split(" ")[0]}'s`} badges`}
            description={`${sel.a.earned.length} of ${BADGES.length} unlocked`}
          >
            <BadgeGrid results={sel.a.results} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

const tierRank = (t: string) => ({ bronze: 0, silver: 1, gold: 2, legend: 3 })[t] ?? 0;

export function BadgeGrid({ results }: { results: BadgeResult[] }) {
  const sorted = [...results].sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress - a.progress);
  return (
    <div className="grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4">
      {sorted.map((r) => (
        <div key={r.def.id} className="flex flex-col items-center text-center">
          <Medal r={r} size={62} />
          <p className={cn("mt-2 text-xs font-bold leading-tight", !r.earned && "text-muted")}>{r.def.name}</p>
          <p className="mt-0.5 text-[10px] leading-tight text-dim">{r.def.desc}</p>
          {!r.earned && r.def.goal > 1 && (
            <div className="mt-1.5 h-1 w-14 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-volt" style={{ width: `${r.progress * 100}%` }} />
            </div>
          )}
          {r.earned && <p className="mt-1 text-[9px] font-semibold uppercase tracking-wider text-[#ffd166]">{TIER_STYLE[r.def.tier].label}</p>}
        </div>
      ))}
    </div>
  );
}

/** My badges, for the Me page. */
export function MyBadges() {
  const { session, me } = useApp();
  const data = useAwards(me.home.group);
  const mine = data?.awards.find((a) => a.userId === session.userId);
  if (!mine) return null;
  return (
    <Card>
      <SectionTitle action={<span className="text-xs text-muted">{mine.earned.length}/{BADGES.length}</span>}>Your badges</SectionTitle>
      <BadgeGrid results={mine.results} />
    </Card>
  );
}

// ---------------------------------------------------------------------
// Unlock moment (mounted once in the app shell)
// ---------------------------------------------------------------------
type Unlock = { kind: "badge"; r: BadgeResult } | { kind: "crown"; streak: number; final: boolean } | { kind: "wheel"; week: number; crowns: number };

const unlockKey = (u: Unlock) => (u.kind === "badge" ? u.r.def.id : u.kind === "wheel" ? `wheel-${u.week}` : "crown");

export function AwardWatcher() {
  const { session, me, today } = useApp();
  const data = useAwards(me.home.group);
  const [queue, setQueue] = React.useState<Unlock[]>([]);
  const seenKey = `lockin-badges-seen:${session.userId}`;
  const crownKey = `lockin-crown-seen:${session.userId}`;
  const wheelKey = `lockin-wheel-seen:${session.userId}`;

  React.useEffect(() => {
    if (!data) return;
    const mine = data.awards.find((a) => a.userId === session.userId);
    if (!mine) return;
    const raw = localStorage.getItem(seenKey);
    const earnedIds = mine.earned.map((r) => r.def.id).filter((id) => id !== "mvp"); // MVP comes and goes
    const next: Unlock[] = [];
    if (raw === null) {
      // first run: don't flood with everything already earned
      localStorage.setItem(seenKey, JSON.stringify(earnedIds));
    } else {
      const seen = new Set<string>(JSON.parse(raw));
      for (const r of mine.earned) if (r.def.id !== "mvp" && !seen.has(r.def.id)) next.push({ kind: "badge", r });
      if (next.length) localStorage.setItem(seenKey, JSON.stringify([...seen, ...next.map(unlockKey)]));
    }
    // I'm first today (leading or locked): celebrate once a day
    if (data.todayCrown?.user_id === session.userId && localStorage.getItem(crownKey) !== today) {
      localStorage.setItem(crownKey, today);
      next.unshift({ kind: "crown", streak: crownStreak(data.crowns, session.userId, today), final: data.todayCrown.final });
    }
    // it's wheel day and I had the most crowns: prompt once per week
    const w = data.wheel;
    if (w.canSpin && !w.mySpin && w.standing && localStorage.getItem(wheelKey) !== String(w.week)) {
      localStorage.setItem(wheelKey, String(w.week));
      next.unshift({ kind: "wheel", week: w.week, crowns: w.standing.max });
    }
    if (next.length) setQueue((q) => [...q, ...next]);
  }, [data, session.userId, seenKey, crownKey, wheelKey, today]);

  const current = queue[0];
  return current && me.home.group ? <UnlockModal key={unlockKey(current)} u={current} onClose={() => setQueue((q) => q.slice(1))} /> : null;
}

function UnlockModal({ u, onClose }: { u: Unlock; onClose: () => void }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [sharing, setSharing] = React.useState(false);
  const [wheel, setWheel] = React.useState(false);
  const level = crownLevel(u.kind === "crown" ? u.streak : 1);

  React.useEffect(() => {
    haptic([25, 40, 25, 40, 60]);
    fireConfetti({ count: 220, origin: { x: 0.5, y: 0.4 } });
    const t = setTimeout(() => fireConfetti({ count: 120, spread: 0.6, origin: { x: 0.5, y: 0.55 } }), 450);
    return () => clearTimeout(t);
  }, []);

  async function share() {
    const home = me.home.group;
    if (!home || u.kind === "wheel") return;
    setSharing(true);
    try {
      await api.createPost({
        group_id: home.id,
        kind: "achievement",
        body: u.kind === "crown" ? "👑 First to finish lift, cardio and an hour of work today." : `${u.r.def.emoji} Unlocked "${u.r.def.name}": ${u.r.def.desc.toLowerCase()}.`,
        meta: u.kind === "crown" ? { crown: true } : { badge: u.r.def.id },
      });
      toast("Shared with your squad 🔥");
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSharing(false);
    }
  }

  const kicker =
    u.kind === "badge"
      ? `${TIER_STYLE[u.r.def.tier].label} badge unlocked`
      : u.kind === "wheel"
        ? `Week ${u.week} · ${u.crowns} crown${u.crowns === 1 ? "" : "s"}, the most in the squad`
        : level.level >= 2
          ? `${level.name} · ${u.streak} in a row`
          : u.final
            ? "First to finish today"
            : "First so far today";
  const title = u.kind === "badge" ? u.r.def.name : u.kind === "wheel" ? "Wheel time" : level.level >= 2 ? `${level.name}!` : u.final ? "You took the crown" : "You're leading";
  const desc =
    u.kind === "badge"
      ? u.r.def.desc
      : u.kind === "wheel"
        ? "You won the week. Spin the punishment wheel and pick who in the challenge has to do it."
        : u.final
          ? level.level >= 2 ? level.tagline : "Lift, cardio and an hour of work done before anyone else in the squad."
          : "Lift, cardio and work done first. It locks in once nobody in a later timezone can beat your time.";

  return (
    <D.Root open onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[85] bg-black/90 backdrop-blur-lg data-[state=open]:animate-[rise_0.25s_ease-out]" />
        <D.Content className="fixed inset-0 z-[85] flex flex-col items-center justify-center overflow-hidden px-8 text-center outline-none">
          {/* light rays */}
          <div
            className="pointer-events-none absolute left-1/2 top-[38%] size-[46rem] -translate-x-1/2 -translate-y-1/2 opacity-40 animate-spin-slow"
            style={{ background: "repeating-conic-gradient(from 0deg, rgba(255,209,102,0.35) 0deg 6deg, transparent 6deg 22deg)", maskImage: "radial-gradient(closest-side, black, transparent)" }}
          />
          <div className="pointer-events-none absolute left-1/2 top-[38%] size-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,209,102,0.35),transparent)] animate-[glow_3s_ease-in-out_infinite]" />

          <div className="relative animate-medal">
            {u.kind === "badge" ? (
              <Medal r={u.r} size={150} glow />
            ) : u.kind === "wheel" ? (
              <div className="grid size-40 place-items-center rounded-full bg-[conic-gradient(#ff6b1a,#2cf58b,#a78bfa,#60a5fa,#f472b6,#ffd166,#ff6b1a)] text-7xl shadow-[0_0_0_6px_#ffd166,0_0_60px_rgba(255,209,102,0.6)] animate-spin-slow">
                <span className="grid size-16 place-items-center rounded-full bg-black text-4xl">👑</span>
              </div>
            ) : (
              <div className="pt-16">
                <CrownAvatar name={me.profile.display_name} src={me.profile.avatar_url} size={130} level={level} />
              </div>
            )}
          </div>
          <p className="relative mt-8 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffd166] animate-rise [animation-delay:0.5s]">{kicker}</p>
          <D.Title className="relative mt-2 font-display text-5xl font-black italic leading-none animate-rise [animation-delay:0.6s]">{title}</D.Title>
          <D.Description className="relative mt-3 max-w-xs text-muted animate-rise [animation-delay:0.7s]">{desc}</D.Description>
          <div className="relative mt-10 flex w-full max-w-xs flex-col gap-3 animate-rise [animation-delay:0.85s]">
            {u.kind === "wheel" ? (
              <Button size="lg" className="w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" onClick={() => setWheel(true)}>
                🎡 Spin the wheel
              </Button>
            ) : (
              <Button size="lg" className="w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" loading={sharing} onClick={share}>
                <Share2 /> Flex on the squad
              </Button>
            )}
            <button onClick={onClose} className="h-11 text-sm font-semibold text-muted">
              {u.kind === "wheel" ? "Later" : "Keep going →"}
            </button>
          </div>
          {wheel && u.kind === "wheel" && (
            <CrownWheel
              week={u.week}
              onDone={() => {
                setWheel(false);
                window.dispatchEvent(new Event(SPIN_DONE));
                onClose();
              }}
            />
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
