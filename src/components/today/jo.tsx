"use client";
import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { CountUp, haptic } from "@/components/ui/motion";
import { useApp } from "@/components/app/app-provider";
import type { DayStat, Member } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { AWARDS_REFRESH, type DayData } from "./use-day";

const MAX = 50;

/** Daily JO tally. Doesn't touch the score; the whole squad can see it. */
export function JoCard({ day, date, readOnly }: { day: DayData; date: string; readOnly?: boolean }) {
  const { api, me, session, today } = useApp();
  const count = day.log?.jo_count ?? 0;
  const [members, setMembers] = React.useState<Member[]>([]);
  const [stats, setStats] = React.useState<DayStat[]>([]);
  const gid = me.group?.id;

  const load = React.useCallback(async () => {
    if (!gid) return;
    try {
      const [m, s] = await Promise.all([api.getMembers(gid), api.groupDayStats(gid)]);
      setMembers(m);
      setStats(s);
    } catch {
      /* keep what we had */
    }
  }, [api, gid]);

  React.useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(t);
      t = setTimeout(load, 900);
    };
    const onVis = () => document.visibilityState === "visible" && load();
    window.addEventListener(AWARDS_REFRESH, soon);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(t);
      window.removeEventListener(AWARDS_REFRESH, soon);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  function set(v: number) {
    const next = Math.max(0, Math.min(MAX, v));
    if (next === count) return;
    haptic(15);
    day.patch({ jo_count: next });
  }

  // my own numbers come from the live log so the board updates instantly
  const rows = members
    .map((m) => {
      const mine = m.user_id === session.userId;
      const days = stats.filter((s) => s.user_id === m.user_id);
      const todayCount = mine ? count : (days.find((s) => s.log_date === date)?.jo ?? 0);
      const total = days.reduce((a, s) => a + (mine && s.log_date === date ? 0 : s.jo ?? 0), 0) + (mine ? count : 0);
      return { m, mine, todayCount, total };
    })
    .sort((a, b) => b.total - a.total || b.todayCount - a.todayCount);
  const myTotal = rows.find((r) => r.mine)?.total ?? count;

  return (
    <Card id="jo" className="scroll-mt-24">
      <SectionTitle action={<span className="text-xs text-muted">Squad can see this</span>}>JO counter</SectionTitle>
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-display text-6xl font-black tabular leading-none">
            <CountUp value={count} duration={400} />
          </p>
          <p className="mt-1 text-xs text-muted">
            {date === today ? "Today" : "This day"} · {myTotal} total this challenge
          </p>
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => set(count - 1)}
              disabled={count === 0}
              aria-label="Minus one"
              className="grid size-14 place-items-center rounded-2xl border border-line bg-surface-2 text-muted transition active:scale-95 disabled:opacity-40"
            >
              <Minus className="size-6" />
            </button>
            <button
              onClick={() => set(count + 1)}
              disabled={count >= MAX}
              aria-label="Plus one"
              className="grid size-14 place-items-center rounded-2xl bg-[#38bdf8] text-black transition active:scale-95 disabled:opacity-40"
            >
              <Plus className="size-6" />
            </button>
          </div>
        )}
      </div>

      {rows.length > 1 && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex text-[11px] font-semibold uppercase tracking-wider text-dim">
            <span className="flex-1">Squad</span>
            <span className="w-14 text-right">Today</span>
            <span className="w-14 text-right">Total</span>
          </div>
          <ul className="space-y-1.5">
            {rows.map((r) => (
              <li key={r.m.user_id} className={cn("flex items-center gap-2.5 rounded-xl px-2 py-1.5", r.mine && "bg-[#38bdf8]/10")}>
                <Avatar name={r.m.profile.display_name} src={r.m.profile.avatar_url} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {r.m.profile.display_name ?? r.m.profile.username ?? "Squad member"}
                  {r.mine && <span className="ml-1 text-xs font-normal text-muted">(you)</span>}
                </span>
                <span className="w-14 text-right font-display text-lg font-black tabular text-muted">{r.todayCount}</span>
                <span className="w-14 text-right font-display text-lg font-black tabular">{r.total}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
