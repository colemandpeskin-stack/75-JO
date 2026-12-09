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
import type { Crown, CrownSpin, DayStat, Member } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import { PERKS, PERK_KEYS } from "@/lib/challenge";
import { crownLevel, crownStreak, type CrownLevel } from "@/lib/crowns";
import { AWARDS_REFRESH, SPIN_DONE } from "@/components/today/use-day";

const HEX = "polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)";

// ---------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------
export interface AwardsData {
  members: Member[];
  stats: DayStat[];
  crowns: Crown[];
  spins: CrownSpin[];
  awards: MemberAwards[];
  todayCrown: Crown | null;
  reload: () => Promise<void>;
}

export function useAwards(): AwardsData | null {
  const { api, me, today } = useApp();
  const [raw, setRaw] = React.useState<{ members: Member[]; stats: DayStat[]; crowns: Crown[]; spins: CrownSpin[] } | null>(null);
  const g = me.group;

  const reload = React.useCallback(async () => {
    if (!g) return;
    try {
      const [members, stats, firstCrowns, spins] = await Promise.all([api.getMembers(g.id), api.groupDayStats(g.id), api.getCrowns(g.id), api.getSpins(g.id)]);
      let crowns = firstCrowns;
      // someone is at 100% today but nobody holds the crown: let the server award it
      if (!crowns.some((c) => c.log_date === today) && stats.some((s) => s.log_date === today && Number(s.completion) >= 100)) {
        await api.syncCrown(g.id).catch(() => {});
        crowns = await api.getCrowns(g.id);
      }
      setRaw({ members, stats, crowns, spins });
    } catch {
      /* keep what we had */
    }
  }, [api, g, today]);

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
    return { ...raw, awards, todayCrown: raw.crowns.find((c) => c.log_date === today) ?? null, reload };
  }, [raw, g, today, reload]);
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

export function CrownCard({ data }: { data: AwardsData }) {
  const { session, today } = useApp();
  const [spinOpen, setSpinOpen] = React.useState(false);
  const holder = data.todayCrown ? data.members.find((m) => m.user_id === data.todayCrown!.user_id) : null;
  const mine = data.todayCrown?.user_id === session.userId;
  const streak = holder ? crownStreak(data.crowns, holder.user_id, today) : 0;
  const level = crownLevel(streak);
  const spin = data.spins.find((x) => x.won_on === today);
  const hits = data.spins.filter((x) => x.applies_on === today && x.target_id && x !== spin);
  const leaders = data.awards.filter((a) => a.crowns > 0).sort((a, b) => b.crowns - a.crowns).slice(0, 3);
  const name = (id: string) => data.members.find((m) => m.user_id === id)?.profile.display_name ?? "Someone";
  const first = (id: string) => (id === session.userId ? "you" : name(id).split(" ")[0]);
  const time = data.todayCrown ? new Date(data.todayCrown.crowned_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  const holderFirst = holder?.profile.display_name?.split(" ")[0] ?? "The winner";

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
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: holder ? level.text : "#ffd166" }}>
            {holder && streak >= 2 ? `${level.name} · ${streak} in a row` : "Today's crown"}
          </p>
          {holder ? (
            <>
              <p className="truncate font-display text-2xl font-black italic">{mine ? "You" : holder.profile.display_name} took it</p>
              <p className="text-xs text-muted">{streak >= 2 ? level.tagline : "First to 100%"} · {time}</p>
            </>
          ) : (
            <>
              <p className="font-display text-2xl font-black italic">Up for grabs</p>
              <p className="text-xs text-muted">First to 100% wins the crown, spins the wheel, and picks who takes the hit.</p>
            </>
          )}
        </div>
      </div>

      {holder && (
        <div className="relative mt-3">
          {spin?.target_id ? (
            <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs">
              🎯 {mine ? "You" : holderFirst} hit <b>{first(spin.target_id)}</b> with <b>{PERKS[spin.perk]?.label ?? spin.perk}</b>
              {spin.applies_on && spin.applies_on !== today ? " (tomorrow)" : ""}
            </p>
          ) : mine ? (
            <Button size="sm" className="w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" onClick={() => setSpinOpen(true)}>
              {spin ? `🎯 Pick who gets ${PERKS[spin.perk]?.label ?? "it"}` : "🎡 Spin the crown wheel"}
            </Button>
          ) : spin ? (
            <p className="text-xs text-dim">{holderFirst} spun <b className="text-muted">{PERKS[spin.perk]?.label ?? spin.perk}</b> and is picking who gets it… 👀</p>
          ) : (
            <p className="text-xs text-dim">Waiting on {holderFirst} to spin the crown wheel… whoever they pick gets the extra.</p>
          )}
        </div>
      )}
      {hits.length > 0 && (
        <p className="relative mt-2 text-xs text-muted">
          Crown hits today: {hits.map((x) => `${first(x.target_id!)} (${PERKS[x.perk]?.label ?? x.perk}, from ${first(x.user_id)})`).join(", ")}
        </p>
      )}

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
      {spinOpen && <CrownWheel date={today} onDone={() => { setSpinOpen(false); data.reload(); }} />}
    </Card>
  );
}

// ---------------------------------------------------------------------
// The crown wheel: spin, then pick who in the squad takes it
// ---------------------------------------------------------------------
type WheelPhase = "loading" | "ready" | "spinning" | "pick" | "giving" | "done";

export function CrownWheel({ date, onDone }: { date: string; onDone: () => void }) {
  const { api, me, session } = useApp();
  const toast = useToast();
  const seg = 360 / PERK_KEYS.length;
  const landOn = (perk: string, turns: number) => 360 * turns + (360 - (Math.max(0, PERK_KEYS.indexOf(perk)) * seg + seg / 2)) + (Math.random() - 0.5) * seg * 0.6;
  const [angle, setAngle] = React.useState(0);
  const [phase, setPhase] = React.useState<WheelPhase>("loading");
  const [result, setResult] = React.useState<string | null>(null);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [stats, setStats] = React.useState<DayStat[]>([]);
  const [target, setTarget] = React.useState<string | null>(null);
  const [landsOn, setLandsOn] = React.useState<string | null>(null);
  const gid = me.group?.id;

  // pick up where we left off: already spun? already handed out?
  React.useEffect(() => {
    if (!gid) return;
    let off = false;
    Promise.all([api.getMembers(gid), api.groupDayStats(gid), api.getSpins(gid).catch(() => [] as CrownSpin[])])
      .then(([m, st, spins]) => {
        if (off) return;
        setMembers(m);
        setStats(st);
        const s = spins.find((x) => x.won_on === date && x.user_id === session.userId);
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
  }, [api, gid, date, session.userId]);

  const others = members.filter((m) => m.user_id !== session.userId);
  const pct = (uid: string) => stats.find((s) => s.user_id === uid && s.log_date === date)?.completion ?? 0;
  const allDone = others.length > 0 && others.every((m) => pct(m.user_id) >= 100);
  const pickable = (uid: string) => allDone || pct(uid) < 100;
  const nameOf = (uid: string | null) => members.find((m) => m.user_id === uid)?.profile.display_name ?? "them";

  async function spin() {
    setPhase("spinning");
    haptic(20);
    try {
      const perk = await api.spinCrownWheel(date);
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
      const day = await api.giveCrownPerk(date, target);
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
        body: `👑 Took the crown and hit ${nameOf(target).split(" ")[0]} with ${PERKS[result]?.label}. Get to work.`,
        meta: { crown: true, perk: result, target },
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
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffd166]">Crown wheel</p>
          <D.Title className="mt-1 font-display text-4xl font-black italic">
            {phase === "done" ? "Delivered 😈" : picking ? "Who gets it?" : "Spin the wheel"}
          </D.Title>
          <D.Description className="mt-1 max-w-xs text-sm text-muted">
            {phase === "done"
              ? `${nameOf(target).split(" ")[0]} has to do it to finish ${landsOn && landsOn !== date ? "tomorrow" : "today"}.`
              : picking
                ? "Pick someone in the squad. It gets added to their day, and they need it to hit 100%."
                : "Your reward for finishing first: whatever it lands on, you hand to someone in the squad."}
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
                    const ok = pickable(m.user_id);
                    const p = Math.round(pct(m.user_id));
                    return (
                      <button
                        key={m.user_id}
                        disabled={!ok || phase === "giving"}
                        onClick={() => setTarget(m.user_id)}
                        className={cn(
                          "flex items-center gap-3 rounded-2xl border px-3 py-2 text-left transition",
                          target === m.user_id ? "border-[#ffd166] bg-[#ffd166]/15" : "border-line bg-surface",
                          !ok && "opacity-40",
                        )}
                      >
                        <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{m.profile.display_name ?? "Squad member"}</span>
                          <span className="block text-xs text-muted">{ok ? (allDone ? `Done today, lands tomorrow` : `${p}% today`) : "Already finished today ✅"}</span>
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
  const { session } = useApp();
  const data = useAwards();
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
type Unlock = { kind: "badge"; r: BadgeResult } | { kind: "crown"; streak: number };

export function AwardWatcher() {
  const { session, me, today } = useApp();
  const data = useAwards();
  const [queue, setQueue] = React.useState<Unlock[]>([]);
  const seenKey = `lockin-badges-seen:${session.userId}`;
  const crownKey = `lockin-crown-seen:${session.userId}`;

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
      if (next.length) localStorage.setItem(seenKey, JSON.stringify([...seen, ...next.map((u) => (u.kind === "badge" ? u.r.def.id : ""))]));
    }
    if (data.todayCrown?.user_id === session.userId && localStorage.getItem(crownKey) !== today) {
      localStorage.setItem(crownKey, today);
      next.unshift({ kind: "crown", streak: crownStreak(data.crowns, session.userId, today) });
    }
    if (next.length) setQueue((q) => [...q, ...next]);
  }, [data, session.userId, seenKey, crownKey, today]);

  const current = queue[0];
  return current && me.group ? <UnlockModal key={current.kind === "badge" ? current.r.def.id : "crown"} u={current} onClose={() => setQueue((q) => q.slice(1))} /> : null;
}

function UnlockModal({ u, onClose }: { u: Unlock; onClose: () => void }) {
  const { api, me, today } = useApp();
  const toast = useToast();
  const [sharing, setSharing] = React.useState(false);
  const [wheel, setWheel] = React.useState(false);
  const crown = u.kind === "crown";
  const level = crownLevel(u.kind === "crown" ? u.streak : 1);

  React.useEffect(() => {
    haptic([25, 40, 25, 40, 60]);
    fireConfetti({ count: 220, origin: { x: 0.5, y: 0.4 } });
    const t = setTimeout(() => fireConfetti({ count: 120, spread: 0.6, origin: { x: 0.5, y: 0.55 } }), 450);
    return () => clearTimeout(t);
  }, []);

  async function share() {
    if (!me.group) return;
    setSharing(true);
    try {
      await api.createPost({
        group_id: me.group.id,
        kind: "achievement",
        body: crown ? "👑 First to 100% today. The crown is mine." : `${u.r.def.emoji} Unlocked "${u.r.def.name}": ${u.r.def.desc.toLowerCase()}.`,
        meta: crown ? { crown: true } : { badge: u.r.def.id },
      });
      toast("Shared with your squad 🔥");
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSharing(false);
    }
  }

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
            {crown ? (
              <div className="pt-16">
                <CrownAvatar name={me.profile.display_name} src={me.profile.avatar_url} size={130} level={level} />
              </div>
            ) : (
              <Medal r={u.r} size={150} glow />
            )}
          </div>
          <p className="relative mt-8 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffd166] animate-rise [animation-delay:0.5s]">
            {crown ? (level.level >= 2 ? `${level.name} · ${u.kind === "crown" ? u.streak : 1} in a row` : "First to 100% today") : `${TIER_STYLE[u.r.def.tier].label} badge unlocked`}
          </p>
          <D.Title className="relative mt-2 font-display text-5xl font-black italic leading-none animate-rise [animation-delay:0.6s]">
            {crown ? (level.level >= 2 ? `${level.name}!` : "You took the crown") : u.r.def.name}
          </D.Title>
          <D.Description className="relative mt-3 max-w-xs text-muted animate-rise [animation-delay:0.7s]">
            {crown ? (level.level >= 2 ? level.tagline : "Every box checked before anyone else. Spin the wheel and pick who in the squad takes the hit.") : u.r.def.desc}
          </D.Description>
          <div className="relative mt-10 flex w-full max-w-xs flex-col gap-3 animate-rise [animation-delay:0.85s]">
            {crown ? (
              <Button size="lg" className="w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" onClick={() => setWheel(true)}>
                🎡 Spin the crown wheel
              </Button>
            ) : (
              <Button size="lg" className="w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" loading={sharing} onClick={share}>
                <Share2 /> Flex on the squad
              </Button>
            )}
            <button onClick={onClose} className="h-11 text-sm font-semibold text-muted">
              Keep going →
            </button>
          </div>
          {wheel && (
            <CrownWheel
              date={today}
              onDone={() => {
                setWheel(false);
                onClose();
              }}
            />
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
