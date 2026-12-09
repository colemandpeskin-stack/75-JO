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
import type { Crown, DayStat, Member } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import { AWARDS_REFRESH } from "@/components/today/use-day";

const HEX = "polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)";

// ---------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------
export interface AwardsData {
  members: Member[];
  stats: DayStat[];
  crowns: Crown[];
  awards: MemberAwards[];
  todayCrown: Crown | null;
  reload: () => Promise<void>;
}

export function useAwards(): AwardsData | null {
  const { api, me, today } = useApp();
  const [raw, setRaw] = React.useState<{ members: Member[]; stats: DayStat[]; crowns: Crown[] } | null>(null);
  const g = me.group;

  const reload = React.useCallback(async () => {
    if (!g) return;
    try {
      const [members, stats, crowns] = await Promise.all([api.getMembers(g.id), api.groupDayStats(g.id), api.getCrowns(g.id)]);
      setRaw({ members, stats, crowns });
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
    const id = setInterval(onVis, 45000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener(AWARDS_REFRESH, soon);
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
// Today's crown
// ---------------------------------------------------------------------
export function CrownCard({ data }: { data: AwardsData }) {
  const { session } = useApp();
  const holder = data.todayCrown ? data.members.find((m) => m.user_id === data.todayCrown!.user_id) : null;
  const mine = data.todayCrown?.user_id === session.userId;
  const leaders = data.awards.filter((a) => a.crowns > 0).sort((a, b) => b.crowns - a.crowns).slice(0, 3);
  const name = (id: string) => data.members.find((m) => m.user_id === id)?.profile.display_name ?? "Someone";
  const time = data.todayCrown ? new Date(data.todayCrown.crowned_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

  return (
    <Card className={cn("relative overflow-hidden", holder ? "border-[#ffd166]/40" : "")}>
      <div className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-[radial-gradient(closest-side,rgba(255,209,102,0.25),transparent)]" />
      <div className="relative flex items-center gap-4">
        <div className="relative">
          {holder ? (
            <>
              <Avatar name={holder.profile.display_name} src={holder.profile.avatar_url} size={60} className="border-2 border-[#ffd166]" />
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-3xl drop-shadow-[0_0_12px_rgba(255,209,102,0.8)] animate-crown">👑</span>
            </>
          ) : (
            <div className="grid size-[60px] place-items-center rounded-full border-2 border-dashed border-[#ffd166]/50 text-3xl animate-crown">👑</div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffd166]">Today&apos;s crown</p>
          {holder ? (
            <>
              <p className="truncate font-display text-2xl font-black italic">{mine ? "You" : holder.profile.display_name} took it</p>
              <p className="text-xs text-muted">First to 100% · {time}</p>
            </>
          ) : (
            <>
              <p className="font-display text-2xl font-black italic">Up for grabs</p>
              <p className="text-xs text-muted">First to check every single box today wears it.</p>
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
type Unlock = { kind: "badge"; r: BadgeResult } | { kind: "crown" };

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
      next.unshift({ kind: "crown" });
    }
    if (next.length) setQueue((q) => [...q, ...next]);
  }, [data, session.userId, seenKey, crownKey, today]);

  const current = queue[0];
  return current && me.group ? <UnlockModal key={current.kind === "badge" ? current.r.def.id : "crown"} u={current} onClose={() => setQueue((q) => q.slice(1))} /> : null;
}

function UnlockModal({ u, onClose }: { u: Unlock; onClose: () => void }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [sharing, setSharing] = React.useState(false);
  const crown = u.kind === "crown";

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
              <span className="block text-[8rem] leading-none drop-shadow-[0_0_40px_rgba(255,209,102,0.9)] animate-crown">👑</span>
            ) : (
              <Medal r={u.r} size={150} glow />
            )}
          </div>
          <p className="relative mt-8 text-[11px] font-semibold uppercase tracking-[0.3em] text-[#ffd166] animate-rise [animation-delay:0.5s]">
            {crown ? "First to 100% today" : `${TIER_STYLE[u.r.def.tier].label} badge unlocked`}
          </p>
          <D.Title className="relative mt-2 font-display text-5xl font-black italic leading-none animate-rise [animation-delay:0.6s]">
            {crown ? "You took the crown" : u.r.def.name}
          </D.Title>
          <D.Description className="relative mt-3 max-w-xs text-muted animate-rise [animation-delay:0.7s]">
            {crown ? "Every box checked before anyone else in the squad. Defend it tomorrow." : u.r.def.desc}
          </D.Description>
          <div className="relative mt-10 flex w-full max-w-xs flex-col gap-3 animate-rise [animation-delay:0.85s]">
            <Button size="lg" className="w-full bg-[#ffd166] text-black hover:bg-[#ffd166]/90" loading={sharing} onClick={share}>
              <Share2 /> Flex on the squad
            </Button>
            <button onClick={onClose} className="h-11 text-sm font-semibold text-muted">
              Keep going →
            </button>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
