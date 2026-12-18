"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, Send, Check, ChevronDown, Plus, Copy, Flame, ShieldCheck, Settings, Share2, Users, BookOpen, Dumbbell, CalendarCheck2 } from "lucide-react";
import { useApp } from "./app-provider";
import { ChirpLinkCard } from "@/components/chirps/chirps";
import { BadgeBoard, CrownCard, WheelCard, useAwards } from "@/components/badges/awards";
import { WrappedCard } from "@/components/wrapped/wrapped";
import { PointsBoard } from "@/components/squad/points";
import { crownLevel, crownStreak } from "@/lib/crowns";
import { Card, Eyebrow, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input } from "@/components/ui/input";
import { FullPageSpinner, Segmented } from "@/components/ui/misc";
import { Bar } from "@/components/ui/ring";
import { useToast } from "@/components/ui/toast";
import { computeMemberStats, endDate, type MemberStats } from "@/lib/challenge";
import { addDays, formatDate, relativeTime } from "@/lib/dates";
import type { DayStat, Member, Post } from "@/lib/api/types";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { sendImage } from "@/components/progress/photos";
import { cn, errorMessage } from "@/lib/utils";

type Range = "daily" | "weekly" | "overall";

export function SquadView() {
  const { api, me, today, isAdmin, session } = useApp();
  const [members, setMembers] = React.useState<Member[] | null>(null);
  const [stats, setStats] = React.useState<DayStat[]>([]);
  const [range, setRange] = React.useState<Range>("overall");
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const awards = useAwards();

  React.useEffect(() => {
    if (!me.group) return;
    Promise.all([api.getMembers(me.group.id), api.groupDayStats(me.group.id)])
      .then(([m, s]) => {
        setMembers(m);
        setStats(s);
      })
      .catch(() => setMembers([]));
  }, [api, me.group]);

  if (!me.group) return <NoSquad />;
  if (!members) return <FullPageSpinner />;

  const rows = members
    .map((m) => ({ m, s: computeMemberStats(m.user_id, stats, m.start_date ?? me.group!.start_date, today) }))
    .sort((a, b) => {
      const key = (x: MemberStats) => (range === "daily" ? x.todayCompletion : range === "weekly" ? x.weekly : x.overall);
      return key(b.s) - key(a.s) || b.s.fullDays - a.s.fullDays || b.s.currentStreak - a.s.currentStreak;
    });
  const doneToday = rows.filter((r) => r.s.todayComplete).length;
  const g = me.group;

  const header = (
    <header className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <Avatar name={g.name} src={g.avatar_url} size={56} />
        <div>
          <Eyebrow>{g.flex ? "Level Up" : "Squad"} · {members.length} members</Eyebrow>
          <SquadSwitcher />
        </div>
      </div>
      <Link href="/squad/settings" className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface" aria-label="Squad settings">
        <Settings className="size-5" />
      </Link>
    </header>
  );

  // side squads: an open-ended points leaderboard instead of the 75 JO board
  if (g.flex) {
    return (
      <div className="space-y-4 stagger">
        {header}
        <PointsBoard group={g} />
        <SquadPhotos />
        <InviteCard />
      </div>
    );
  }

  return (
    <div className="space-y-4 stagger">
      {header}

      <Card className="flex items-center justify-between p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Locked in today</p>
          <p className="font-display text-4xl font-black tabular">
            <span className="text-volt">{doneToday}</span>
            <span className="text-dim">/{members.length}</span>
          </p>
        </div>
        <div className="flex -space-x-2">
          {rows
            .filter((r) => r.s.todayComplete)
            .slice(0, 5)
            .map((r) => (
              <Avatar key={r.m.user_id} name={r.m.profile.display_name} src={r.m.profile.avatar_url} size={36} className="border-2 border-volt" />
            ))}
        </div>
      </Card>

      {awards && <WrappedCard data={awards} />}

      {awards && <CrownCard data={awards} />}
      {awards && <WheelCard data={awards} />}

      <div>
        <SectionTitle>Leaderboard</SectionTitle>
        <Segmented
          value={range}
          onChange={setRange}
          options={[
            { value: "daily", label: "Today" },
            { value: "weekly", label: "Week" },
            { value: "overall", label: "Overall" },
          ]}
          className="mb-3"
        />
        <Card className="p-0">
          <ol className="divide-y divide-line">
            {rows.map(({ m, s }, i) => {
              const value = range === "daily" ? s.todayCompletion : range === "weekly" ? s.weekly : s.overall;
              const isMe = m.user_id === session.userId;
              const open = expanded === m.user_id;
              return (
                <li key={m.user_id}>
                  <button onClick={() => setExpanded(open ? null : m.user_id)} className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-left", isMe && "bg-volt/[0.04]")}>
                    <span className={cn("w-6 text-center font-display text-xl font-black tabular", i === 0 ? "text-volt" : i < 3 ? "text-fg" : "text-dim")}>{i + 1}</span>
                    <div className="relative">
                      <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={42} />
                      {s.todayComplete && <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full border-2 border-surface bg-volt" title="Locked in today" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate font-semibold">
                        {m.profile.display_name ?? m.profile.username}
                        {isMe && <span className="text-xs font-normal text-muted">(you)</span>}
                        {m.role === "admin" && <ShieldCheck className="size-3.5 text-flame" />}
                        {!!m.skip_tasks?.length && (
                          <span className="rounded-full border border-line px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-muted" title="Tracks a custom set of tasks">
                            Custom
                          </span>
                        )}
                        {awards?.todayCrown?.user_id === m.user_id &&
                          (() => {
                            const n = crownStreak(awards.crowns, m.user_id, today);
                            const lvl = crownLevel(n);
                            return (
                              <span title={lvl.name} className="text-xs font-black" style={{ color: lvl.text }}>
                                👑{lvl.side ?? ""}
                                {n >= 2 ? `x${n}` : ""}
                              </span>
                            );
                          })()}
                      </p>
                      <div className="mt-1 flex items-center gap-3 text-xs text-muted">
                        <span className="flex items-center gap-1">
                          <Flame className="size-3 text-flame" />
                          {s.currentStreak}
                        </span>
                        <span>{s.fullDays} full days</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-2xl font-black tabular">{Math.round(value)}%</p>
                    </div>
                    <ChevronDown className={cn("size-4 text-dim transition", open && "rotate-180")} />
                  </button>
                  {open && (
                    <div className="grid grid-cols-3 gap-2 px-4 pb-4 animate-rise">
                      <Mini icon={<CalendarCheck2 className="size-3.5" />} label="Overall" value={`${Math.round(s.overall)}%`} />
                      <Mini icon={<Flame className="size-3.5 text-flame" />} label="Longest" value={s.longestStreak} />
                      <Mini icon={<Check className="size-3.5 text-volt" />} label="Today" value={s.todayComplete ? "Done" : `${Math.round(s.todayCompletion)}%`} />
                      <Mini icon={<Dumbbell className="size-3.5" />} label="Workouts" value={s.workouts} />
                      <Mini icon={<BookOpen className="size-3.5" />} label="Pages" value={s.pages} />
                      <Mini icon={<Users className="size-3.5" />} label="Full days" value={s.fullDays} />
                      <div className="col-span-3 mt-1">
                        <Bar value={s.elapsed ? s.fullDays / s.elapsed : 0} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>
        <p className="mt-2 text-center text-xs text-dim">Ranked on consistency only — never weight, physique or alcohol.</p>
      </div>

      {awards && <BadgeBoard data={awards} />}

      <SquadPhotos />

      <InviteCard />
      <ChirpLinkCard />

      <Card>
        <SectionTitle>Challenge</SectionTitle>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-muted">Start</p>
            <p className="font-semibold">{formatDate(g.start_date, { month: "long", day: "numeric" })}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Finish</p>
            <p className="font-semibold">{formatDate(endDate(g.start_date), { month: "long", day: "numeric" })}</p>
          </div>
        </div>
        <p className="mb-2 mt-4 text-xs text-muted">Rush dates</p>
        <div className="flex flex-wrap gap-2">
          {g.rush_dates.length === 0 ? (
            <span className="text-sm text-dim">{isAdmin ? "None set — add them in settings." : "None set yet."}</span>
          ) : (
            [...g.rush_dates].sort().map((d) => (
              <span key={d} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", d < today ? "border-line text-dim" : "border-rush/40 text-rush")}>
                {formatDate(d)}
              </span>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

function Mini({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-2 p-2.5">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 font-display text-xl font-bold tabular">{value}</p>
    </div>
  );
}

export function InviteCard() {
  const { me } = useApp();
  const toast = useToast();
  const [copied, setCopied] = React.useState(false);
  if (!me.group) return null;
  const url = typeof window !== "undefined" ? `${window.location.origin}/join/${me.group.invite_code}` : "";

  async function share() {
    const data = { title: `Join ${me.group!.name} on 75 JO`, text: `75 days. No days off. Lock in with us — code ${me.group!.invite_code}`, url };
    if (navigator.share) {
      try {
        await navigator.share(data);
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard.writeText(url);
    toast("Invite link copied");
  }

  return (
    <Card className="bg-gradient-to-br from-[#121a15] to-surface">
      <SectionTitle>Invite friends</SectionTitle>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(me.group!.invite_code);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="flex w-full items-center justify-between rounded-2xl border border-dashed border-volt/40 px-5 py-4"
        aria-label="Copy invite code"
      >
        <span className="font-display text-3xl font-black tracking-[0.25em] text-volt">{me.group.invite_code}</span>
        {copied ? <Check className="size-5 text-volt" /> : <Copy className="size-5 text-muted" />}
      </button>
      <Button className="mt-3 w-full" onClick={share}>
        <Share2 /> Share invite link
      </Button>
    </Card>
  );
}

function NoSquad() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-5xl font-black italic">Squad up</h1>
      <p className="text-muted">The challenge is better with people holding you to it.</p>
      <SquadForm />
    </div>
  );
}

/** Join with an invite code or create a squad. Your challenge stays with your first squad. */
function SquadForm({ onDone }: { onDone?: () => void }) {
  const { api, today, refresh } = useApp();
  const toast = useToast();
  const router = useRouter();
  const [mode, setMode] = React.useState<"join" | "create">("join");
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [start, setStart] = React.useState(today);
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    try {
      if (mode === "join") await api.joinGroup(code.trim());
      else {
        if (name.trim().length < 2) throw new Error("Name your squad");
        await api.createGroup({ name: name.trim(), start_date: start });
      }
      await refresh();
      router.refresh();
      onDone?.();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "join", label: "Join" },
          { value: "create", label: "Create" },
        ]}
      />
      <Card className="space-y-4">
        {mode === "join" ? (
          <Field label="Invite code">
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="ABCD2345" className="font-display text-2xl tracking-[0.3em]" />
          </Field>
        ) : (
          <>
            <Field label="Squad name">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Hometown crew" />
            </Field>
            <Field label="Start date">
              <Input type="date" value={start} min={addDays(today, -7)} onChange={(e) => setStart(e.target.value)} />
            </Field>
          </>
        )}
        <Button className="w-full" size="lg" onClick={submit} loading={busy}>
          {mode === "join" ? "Join squad" : "Create squad"}
        </Button>
      </Card>
    </div>
  );
}

/** Squad name in the header: tap to switch squads or add another one. */
function SquadSwitcher() {
  const { api, me, refresh } = useApp();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const g = me.group!;
  const homeId = me.home.group?.id;

  async function pick(id: string) {
    if (id === g.id) return setOpen(false);
    try {
      await api.setActiveGroup(id);
      await refresh();
      router.refresh();
      setOpen(false);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <>
      <button onClick={() => (setAdding(false), setOpen(true))} className="flex items-center gap-1.5 text-left" aria-label="Switch or add squad">
        <h1 className="font-display text-4xl font-black italic leading-none">{g.name}</h1>
        <ChevronDown className="size-5 shrink-0 text-muted" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Your squads" description="Everything you log and post shows up in all of them. Your challenge rules come from your home squad.">
          <div className="space-y-2">
            {me.groups.map((x) => (
              <button
                key={x.id}
                onClick={() => pick(x.id)}
                className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left", x.id === g.id ? "border-volt/50 bg-volt/10" : "border-line bg-surface-2")}
              >
                <Avatar name={x.name} src={x.avatar_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{x.name}</p>
                  {x.id === homeId ? (
                    <p className="text-xs text-muted">Home squad{x.flex ? " · Level Up" : " · your challenge"}</p>
                  ) : (
                    x.flex && <p className="text-xs text-muted">Level Up · XP leaderboard</p>
                  )}
                </div>
                {x.id === g.id && <Check className="size-5 text-volt" />}
              </button>
            ))}
          </div>
          {adding ? (
            <div className="mt-5">
              <SquadForm onDone={() => setOpen(false)} />
            </div>
          ) : (
            <Button variant="secondary" className="mt-4 w-full" onClick={() => setAdding(true)}>
              <Plus /> Add a squad
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Progress photos squad-mates explicitly chose to share. */
function SquadPhotos() {
  const { api, me, session } = useApp();
  const [posts, setPosts] = React.useState<Post[]>([]);
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [open, setOpen] = React.useState<Post | null>(null);

  React.useEffect(() => {
    if (!me.group) return;
    api
      .getFeed(me.group.id, null, 300)
      .then(async (list) => {
        const photos = list.filter((p) => p.photo_path);
        setPosts(photos);
        if (photos.length) setUrls(await api.photoUrls(photos.map((p) => p.photo_path!)));
      })
      .catch(() => {});
  }, [api, me.group]);

  const visible = posts.filter((p) => urls[p.photo_path!]);
  return (
    <div>
      <SectionTitle action={<Camera className="size-5 text-muted" />}>Squad progress</SectionTitle>
      {visible.length === 0 ? (
        <Card className="text-sm text-muted">
          No shared progress pics yet. Photos are private by default — share one from Progress → Photos and your squad sees it here.
        </Card>
      ) : (
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
          {visible.map((p) => (
            <button key={p.id} onClick={() => setOpen(p)} className="relative aspect-[3/4] w-32 shrink-0 overflow-hidden rounded-2xl bg-surface-2 text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={urls[p.photo_path!]} alt={`${p.author.display_name}'s progress photo`} className="h-full w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-2 pt-8">
                <p className="truncate text-xs font-semibold">{p.author.display_name?.split(" ")[0]}</p>
                <p className="text-[10px] text-muted">{typeof p.meta.day === "number" ? `Day ${p.meta.day}` : relativeTime(p.created_at)}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(null)}>
          <DialogContent title={open.author.display_name ?? "Progress"} description={typeof open.meta.day === "number" ? `Day ${open.meta.day}` : relativeTime(open.created_at)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={urls[open.photo_path!]} alt="Progress photo" className="max-h-[55dvh] w-full rounded-2xl object-contain" />
            {open.body && <p className="mt-3 text-sm">{open.body}</p>}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Button asChild variant="secondary" className={open.user_id === session.userId ? "" : "col-span-2"}>
                <Link href="/feed">React in feed</Link>
              </Button>
              {/* only your own photos can leave the squad */}
              {open.user_id === session.userId && <Button onClick={() => sendImage(urls[open.photo_path!]!, "80hard-progress.jpg", `${open.author.display_name} on 75 JO 🔥`)}>
                <Send /> Send
              </Button>}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
