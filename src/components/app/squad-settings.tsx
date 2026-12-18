"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bird, Camera, Lock, LogOut, Plus, RefreshCw, ShieldCheck, Trash2, UserMinus, X } from "lucide-react";
import { useApp } from "./app-provider";
import { InviteCard } from "./squad-view";
import { PlanPicker } from "./plan-picker";
import { HowPoints } from "@/components/squad/points";
import { Card, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { LIFESTYLE_GOALS, RUSH_PASSES, endDate } from "@/lib/challenge";
import { formatDate } from "@/lib/dates";
import { compressImage } from "@/lib/image";
import type { LifestyleKey, Member } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function SquadSettings() {
  const { api, me, isAdmin, today, refresh, session } = useApp();
  const toast = useToast();
  const router = useRouter();
  const g = me.group;
  const [name, setName] = React.useState(g?.name ?? "");
  const [start, setStart] = React.useState(g?.start_date ?? today);
  const [rush, setRush] = React.useState<string[]>(g?.rush_dates ?? []);
  const [newRush, setNewRush] = React.useState("");
  const [newTask, setNewTask] = React.useState("");
  const [members, setMembers] = React.useState<Member[]>([]);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [squadSkip, setSquadSkip] = React.useState<string[]>(g?.skip_tasks ?? []);

  const loadMembers = React.useCallback(() => {
    if (g) api.getMembers(g.id).then(setMembers).catch(() => {});
  }, [api, g]);
  React.useEffect(loadMembers, [loadMembers]);

  if (!g) {
    return (
      <p className="text-muted">
        No squad. <Link href="/squad" className="text-fg underline">Join one</Link>
      </p>
    );
  }
  const started = g.start_date <= today;
  // side squads (e.g. a hometown group) can change goals any time
  const locked = started && !g.flex;

  async function run(key: string, fn: () => Promise<void>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      await refresh();
      if (ok) toast(ok);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const saveRush = (dates: string[]) =>
    run("rush", async () => {
      await api.updateGroup(g.id, { rush_dates: [...dates].sort() });
      setRush([...dates].sort());
    }, "Rush dates saved");

  const toggleGoal = (key: LifestyleKey, on: boolean) => {
    const set = new Set(g.disabled_tasks);
    if (on) set.delete(key);
    else set.add(key);
    run("goal", () => api.updateGroup(g.id, { disabled_tasks: [...set] }));
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3">
        <Link href="/squad" className="-ml-2 rounded-full p-2 text-muted hover:text-fg" aria-label="Back">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="font-display text-4xl font-black italic">Squad settings</h1>
      </header>

      {!isAdmin && (
        <Card className="text-sm text-muted">
          <Lock className="mb-2 size-4" />
          Only the squad admin can change these settings.
        </Card>
      )}

      <Card className="space-y-4">
        <SectionTitle>Profile</SectionTitle>
        <div className="flex items-center gap-4">
          <label className={isAdmin ? "relative cursor-pointer" : "relative"}>
            <Avatar name={g.name} src={g.avatar_url} size={72} />
            {isAdmin && (
              <>
                <span className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full bg-volt text-black">
                  <Camera className="size-3.5" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      run("avatar", async () => {
                        const url = await api.uploadGroupAvatar(g.id, await compressImage(f, 400));
                        await api.updateGroup(g.id, { avatar_url: url });
                      }, "Squad photo updated");
                  }}
                />
              </>
            )}
          </label>
          <div className="flex-1">
            <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!isAdmin} maxLength={40} />
          </div>
        </div>
        {isAdmin && (
          <Button size="sm" variant="secondary" loading={busy === "name"} disabled={name.trim() === g.name || name.trim().length < 2} onClick={() => run("name", () => api.updateGroup(g.id, { name: name.trim() }), "Saved")}>
            Save name
          </Button>
        )}
      </Card>

      <InviteCard />
      {isAdmin && (
        <Button variant="ghost" size="sm" loading={busy === "code"} onClick={() => confirm("Old invite links will stop working. Continue?") && run("code", async () => void (await api.regenerateInvite(g.id)), "New invite code created")}>
          <RefreshCw /> Regenerate invite code
        </Button>
      )}

      {isAdmin && (
        <Card className="space-y-3">
          <SectionTitle action={<Bird className="size-5 text-flame" />}>Chirps</SectionTitle>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block font-medium">Allow chirps</span>
              <span className="block text-sm text-muted">Friends outside the squad can roast you through the chirp link.</span>
            </span>
            <Switch
              checked={g.chirps_enabled}
              disabled={busy === "chirps"}
              onCheckedChange={(on) => run("chirps", () => api.updateGroup(g.id, { chirps_enabled: on }), on ? "Chirps on — let them cook" : "Chirps turned off")}
            />
          </label>
          <Button
            variant="ghost"
            size="sm"
            loading={busy === "chirpcode"}
            onClick={() => confirm("The old chirp link will stop working. Continue?") && run("chirpcode", async () => void (await api.regenerateChirpCode(g.id)), "New chirp link created")}
          >
            <RefreshCw /> Reset chirp link
          </Button>
        </Card>
      )}

      {!g.flex && (
      <Card className="space-y-4">
        <SectionTitle action={started && <Lock className="size-4 text-muted" />}>Challenge dates</SectionTitle>
        <Field label="Start date" hint={started ? "Locked — the challenge has started." : `Ends ${formatDate(endDate(start), { month: "long", day: "numeric" })}`}>
          <Input type="date" value={start} disabled={!isAdmin || started} min={today} onChange={(e) => setStart(e.target.value)} />
        </Field>
        {isAdmin && !started && start !== g.start_date && (
          <Button size="sm" loading={busy === "start"} onClick={() => run("start", () => api.updateGroup(g.id, { start_date: start, rush_dates: rush.filter((d) => d >= start && d <= endDate(start)) }), "Start date updated")}>
            Save start date
          </Button>
        )}
      </Card>
      )}

      {!g.flex && (
        <>
      <Card className="space-y-3">
        <SectionTitle>Rush dates</SectionTitle>
        <p className="text-sm text-muted">
          Up to {RUSH_PASSES} designated dates where 21+ members may use an optional alcohol pass. Past dates are locked.
        </p>
        <div className="flex flex-wrap gap-2">
          {rush.length === 0 && <span className="text-sm text-dim">No rush dates yet.</span>}
          {rush.map((d) => (
            <span key={d} className="flex items-center gap-1.5 rounded-full border border-rush/40 bg-rush/10 py-1 pl-3 pr-1.5 text-xs font-semibold text-rush">
              {formatDate(d, { weekday: "short", month: "short", day: "numeric" })}
              {isAdmin && d >= today && (
                <button onClick={() => saveRush(rush.filter((x) => x !== d))} aria-label={`Remove ${d}`} className="rounded-full p-0.5 hover:bg-rush/20">
                  <X className="size-3" />
                </button>
              )}
            </span>
          ))}
        </div>
        {isAdmin && rush.length < RUSH_PASSES && (
          <div className="flex gap-2">
            <Input type="date" value={newRush} min={today > g.start_date ? today : g.start_date} max={endDate(g.start_date)} onChange={(e) => setNewRush(e.target.value)} />
            <Button
              size="icon"
              className="h-12 w-12 shrink-0"
              disabled={!newRush || rush.includes(newRush)}
              loading={busy === "rush"}
              aria-label="Add rush date"
              onClick={() => {
                saveRush([...rush, newRush]);
                setNewRush("");
              }}
            >
              {busy !== "rush" && <Plus />}
            </Button>
          </div>
        )}
      </Card>
        </>
      )}

      {g.flex ? (
        <Card className="space-y-3">
          <SectionTitle>Level Up · how XP works</SectionTitle>
          <p className="text-sm text-muted">No checklist and no end date. Everyone starts at Level 1 and earns XP for what they log, counted from the day they joined.</p>
          <HowPoints />
        </Card>
      ) : (
        <>
      <Card className="space-y-3">
        <SectionTitle action={locked && <Lock className="size-4 text-muted" />}>{g.flex ? "Squad goals" : "Lifestyle goals"}</SectionTitle>
        <p className="text-sm text-muted">
          {g.flex
            ? "Add whatever your squad is doing. A day counts when every goal is done. Change them any time; everyone is scored from the day they joined."
            : started
              ? "Locked for the rest of the challenge."
              : "Configure before day one. They lock when the challenge starts."}
        </p>
        {!g.flex && LIFESTYLE_GOALS.map((goal) => (
          <div key={goal.key} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
            <div className="flex-1">
              <p className="text-sm font-semibold">{goal.label}</p>
              <p className="text-xs text-muted">{goal.description}</p>
            </div>
            <Switch checked={!g.disabled_tasks.includes(goal.key)} disabled={!isAdmin || locked || busy === "goal"} onCheckedChange={(c) => toggleGoal(goal.key, c)} aria-label={goal.label} />
          </div>
        ))}
        {me.tasks.map((t) => (
          <div key={t.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
            <p className="flex-1 text-sm font-semibold">{t.label}</p>
            {!g.flex && <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Custom</span>}
            {isAdmin && !locked && (
              <button onClick={() => run("task", () => api.deleteTask(t.id))} className="p-1 text-dim hover:text-danger" aria-label={`Remove ${t.label}`}>
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        ))}
        {isAdmin && !locked && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (newTask.trim().length < 2) return;
              run("task", async () => {
                await api.addTask(g.id, newTask.trim());
                setNewTask("");
              }, "Goal added");
            }}
          >
            <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} maxLength={60} placeholder={g.flex ? "Add a goal, e.g. Gym session" : "Add a goal, e.g. 10-minute cold shower"} />
            <Button type="submit" size="icon" className="h-12 w-12 shrink-0" aria-label="Add goal" loading={busy === "task"}>
              {busy !== "task" && <Plus />}
            </Button>
          </form>
        )}
        {g.flex && (
          <div className="border-t border-line pt-4">
            <p className="text-sm font-semibold">Also count app trackers (optional)</p>
            <p className="mb-3 mt-0.5 text-xs text-muted">Turn on any of the app&apos;s built-in trackers you want to count too. All off by default.</p>
            <PlanPicker key={(g.skip_tasks ?? []).join(",")} skip={squadSkip} onChange={setSquadSkip} disabled={!isAdmin} optional />
            {isAdmin && [...squadSkip].sort().join(",") !== [...(g.skip_tasks ?? [])].sort().join(",") && (
              <Button size="sm" className="mt-3" loading={busy === "squadgoals"} onClick={() => run("squadgoals", () => api.updateGroup(g.id, { skip_tasks: squadSkip }), "Squad goals saved")}>
                Save trackers
              </Button>
            )}
          </div>
        )}
      </Card>
        </>
      )}

      <Card className="p-0">
        <div className="px-5 pt-5">
          <SectionTitle>Members</SectionTitle>
        </div>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 px-5 py-3">
              <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={40} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate font-semibold">
                  {m.profile.display_name}
                  {m.role === "admin" && <ShieldCheck className="size-3.5 text-flame" />}
                </p>
                <p className="text-xs text-muted">@{m.profile.username ?? "—"}</p>
              </div>
              {isAdmin && m.user_id !== session.userId && (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Make ${m.profile.display_name} admin`}
                    onClick={() => confirm(`Make ${m.profile.display_name} the squad admin? You'll lose admin rights.`) && run("admin", () => api.transferAdmin(g.id, m.user_id), "Admin transferred")}
                  >
                    <ShieldCheck />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger"
                    aria-label={`Remove ${m.profile.display_name}`}
                    onClick={() =>
                      confirm(`Remove ${m.profile.display_name} from the squad?`) &&
                      run("rm", async () => {
                        await api.removeMember(g.id, m.user_id);
                        loadMembers();
                      }, "Member removed")
                    }
                  >
                    <UserMinus />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Button
        variant="danger"
        className="w-full"
        loading={busy === "leave"}
        onClick={() =>
          confirm(isAdmin ? "Leave the squad? Admin passes to the longest-standing member (or the squad is deleted if you're alone)." : "Leave this squad?") &&
          run("leave", async () => {
            await api.leaveGroup(g.id);
            router.replace("/squad");
          })
        }
      >
        <LogOut /> Leave squad
      </Button>
      <div className="h-4" />
    </div>
  );
}
