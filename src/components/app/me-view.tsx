"use client";
import { MyBadges } from "@/components/badges/awards";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, BookOpen, Camera, Download, LogOut, RotateCcw, ScrollText, Share, Smartphone, Trash2, Trophy, Utensils, PlusSquare } from "lucide-react";
import { useApp } from "./app-provider";
import { TargetsFields, type Targets } from "./targets-fields";
import { PlanPicker } from "./plan-picker";
import { Card, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { exitDemo } from "@/lib/api";
import { resetDemo } from "@/lib/api/demo";
import { CORE_KEYS, PLAN_LABELS, endDate, isFullPlan, type PlanKey } from "@/lib/challenge";
import { formatDate, isValidTimeZone } from "@/lib/dates";
import { compressImage } from "@/lib/image";
import { REMINDERS, isIos, isStandalone, notificationsSupported, resolvePrefs, showLocalNotification, subscribePush } from "@/lib/notifications";
import { VAPID_PUBLIC_KEY } from "@/lib/supabase/config";
import type { ReminderKey, ReminderPref } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function MeView() {
  const { api, me, refresh, today, session } = useApp();
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = React.useState(me.profile.display_name ?? "");
  const [username, setUsername] = React.useState(me.profile.username ?? "");
  const [targets, setTargets] = React.useState<Targets>({
    protein_target: me.settings.protein_target,
    water_target_oz: me.settings.water_target_oz,
    sleep_target: me.settings.sleep_target,
    pages_target: me.settings.pages_target,
    creatine_enabled: me.settings.creatine_enabled,
  });
  const [birthdate, setBirthdate] = React.useState(me.settings.birthdate ?? "");
  const [weight, setWeight] = React.useState(me.settings.start_weight?.toString() ?? "");
  const [goals, setGoals] = React.useState(me.settings.fitness_goals ?? "");
  const [tz, setTz] = React.useState(me.settings.timezone);
  const [start, setStart] = React.useState(me.challenge?.start_date ?? today);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [skip, setSkip] = React.useState<string[]>(me.challenge?.skip_tasks ?? []);

  async function run(key: string, fn: () => Promise<void>, ok = "Saved") {
    setBusy(key);
    try {
      await fn();
      await refresh();
      toast(ok);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const started = !!me.challenge && me.challenge.start_date <= today;
  const game = !!me.group?.flex; // viewing a Level Up squad: hide the 75 JO stuff

  return (
    <div className="space-y-4 stagger">
      <header className="flex items-center gap-4">
        <label className="relative cursor-pointer">
          <Avatar name={me.profile.display_name} src={me.profile.avatar_url} size={72} />
          <span className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full bg-volt text-black">
            <Camera className="size-3.5" />
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) run("avatar", async () => api.updateProfile({ avatar_url: await api.uploadAvatar(await compressImage(f, 400)) }), "Photo updated");
            }}
          />
        </label>
        <div className="min-w-0">
          <h1 className="truncate font-display text-4xl font-black italic leading-none">{me.profile.display_name}</h1>
          <p className="mt-1 text-sm text-muted">@{me.profile.username} · {session.email}</p>
        </div>
      </header>

      {!game && (<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { href: "/recap", icon: Trophy, label: "Recap" },
          { href: "/diet", icon: Utensils, label: "Diet guide" },
          { href: "/rules", icon: ScrollText, label: "Rules" },
          { href: "/progress?tab=photos", icon: BookOpen, label: "Photos" },
        ].map(({ href, icon: Icon, label }) => (
          <Link key={href} href={href} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-3.5 text-sm font-semibold hover:border-fg/20">
            <Icon className="size-4 text-volt" /> {label}
          </Link>
        ))}
      </div>)}

      {!game && <MyBadges />}

      <Card className="space-y-4">
        <SectionTitle>Profile</SectionTitle>
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </Field>
        <Field label="Username">
          <Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={20} autoCapitalize="none" />
        </Field>
        <Button
          size="sm"
          loading={busy === "profile"}
          onClick={() =>
            run("profile", async () => {
              if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error("Username: 3–20 lowercase letters, numbers or _");
              await api.updateProfile({ display_name: name.trim(), username });
            })
          }
        >
          Save profile
        </Button>
      </Card>

      {!game && (<Card>
        <SectionTitle>Daily targets</SectionTitle>
        <TargetsFields value={targets} onChange={setTargets} skip={[...(me.challenge?.skip_tasks ?? []), ...(me.home.group?.skip_tasks ?? [])]} />
        <Button size="sm" className="mt-4" loading={busy === "targets"} onClick={() => run("targets", () => api.updateSettings({ ...targets }))}>
          Save targets
        </Button>
      </Card>)}

      {me.challenge && !me.home.group?.flex && !game && (
        <Card id="plan">
          <SectionTitle>Your plan</SectionTitle>
          {started ? (
            <>
              <p className="mb-3 text-sm text-muted">
                {isFullPlan(me.challenge.skip_tasks)
                  ? "The full 75 JO: all 10 core rules plus lifestyle goals."
                  : `${CORE_KEYS.filter((k) => !me.challenge?.skip_tasks?.includes(k)).length} daily must-dos you picked.`}{" "}
                Locked now that your challenge has started.
              </p>
              {!isFullPlan(me.challenge.skip_tasks) && (
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(PLAN_LABELS) as PlanKey[])
                    .filter((k) => !me.challenge?.skip_tasks?.includes(k) && !(me.home.group?.disabled_tasks as string[] | undefined)?.includes(k))
                    .map((k) => (
                      <span key={k} className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-semibold">
                        {PLAN_LABELS[k].emoji} {PLAN_LABELS[k].label}
                      </span>
                    ))}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="mb-4 text-sm text-muted">Choose what you track every day. You can change this until your start date.</p>
              <PlanPicker skip={skip} onChange={setSkip} hidden={me.home.group?.disabled_tasks ?? []} />
              <Button size="sm" className="mt-4" loading={busy === "plan"} onClick={() => run("plan", () => api.updatePlan(skip))}>
                Save plan
              </Button>
            </>
          )}
        </Card>
      )}

      {!game && (<Link href="/progress?tab=photos#transformation" className="block">
        <Card className="flex items-center gap-4 transition hover:border-volt/50">
          <Camera className="size-6 shrink-0 text-volt" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Transformation slider</p>
            <p className="text-sm text-muted">
              {me.settings.slider?.before || me.settings.slider?.after || me.settings.slider?.pose
                ? "Your Before / After picks are saved. Tap to change them."
                : "Choose which photos (relaxed or flexed) go on each side of the slider."}
            </p>
          </div>
          <span className="text-dim">›</span>
        </Card>
      </Link>)}

      <Card className="space-y-4">
        <SectionTitle>{game ? "Private details" : "Challenge & private details"}</SectionTitle>
        {!game && (<Field label="My start date" hint={started ? `Locked — your 75 is underway. Ends ${formatDate(endDate(start))}.` : `Ends ${formatDate(endDate(start))}`}>
          <Input type="date" value={start} disabled={started} min={today} onChange={(e) => setStart(e.target.value)} />
        </Field>)}
        <Field label="Birthdate" hint="Private. Only used for rush pass eligibility (21+).">
          <Input type="date" value={birthdate} max={today} onChange={(e) => setBirthdate(e.target.value)} />
        </Field>
        <Field label="Starting weight (lb)" hint="Private. Never shown to your squad or ranked.">
          <Input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value.replace(/[^0-9.]/g, ""))} />
        </Field>
        <Field label="Fitness goals">
          <Textarea value={goals} onChange={(e) => setGoals(e.target.value)} maxLength={500} />
        </Field>
        <Field label="Time zone" hint="Your day resets at midnight here.">
          <Input value={tz} onChange={(e) => setTz(e.target.value)} placeholder="America/New_York" />
        </Field>
        <Button
          size="sm"
          loading={busy === "details"}
          onClick={() =>
            run("details", async () => {
              if (!isValidTimeZone(tz)) throw new Error("Unknown time zone — use a name like America/Chicago");
              const w = weight ? Number(weight) : null;
              if (w !== null && (w < 50 || w > 700)) throw new Error("Weight should be between 50 and 700 lb");
              if (!started && me.challenge && start !== me.challenge.start_date) await api.updateChallengeStart(start);
              await api.updateSettings({ birthdate: birthdate || null, start_weight: w, fitness_goals: goals.trim() || null, timezone: tz });
            })
          }
        >
          Save details
        </Button>
      </Card>

      <NotificationSettings />
      <InstallCard />

      <Card className="space-y-3">
        <SectionTitle>Your data</SectionTitle>
        <Button
          variant="secondary"
          className="w-full"
          loading={busy === "export"}
          onClick={async () => {
            setBusy("export");
            try {
              const data = await api.exportData();
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = `80hard-export-${today}.json`;
              a.click();
              URL.revokeObjectURL(a.href);
            } catch (e) {
              toast(errorMessage(e), "error");
            } finally {
              setBusy(null);
            }
          }}
        >
          <Download /> Export my data (JSON)
        </Button>
        <DeleteAccount />
      </Card>

      {api.mode === "demo" && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            resetDemo();
            window.location.replace("/today");
          }}
        >
          <RotateCcw /> Reset demo data
        </Button>
      )}
      <Button
        variant="ghost"
        className="w-full"
        onClick={async () => {
          await api.signOut();
          exitDemo();
          router.replace("/");
        }}
      >
        <LogOut /> {api.mode === "demo" ? "Exit demo" : "Sign out"}
      </Button>
      <p className="pb-6 text-center text-xs text-dim">75 JO · The Generational Lock-In</p>
    </div>
  );
}

function NotificationSettings() {
  const { api, me, refresh } = useApp();
  const toast = useToast();
  const [perm, setPerm] = React.useState<NotificationPermission | "unsupported">("default");
  const [prefs, setPrefs] = React.useState(() => resolvePrefs(me.settings.notification_prefs));

  React.useEffect(() => {
    setPerm(notificationsSupported() ? Notification.permission : "unsupported");
  }, []);

  async function enable() {
    try {
      if (!notificationsSupported()) throw new Error(isIos() ? "Add 75 JO to your Home Screen first, then enable notifications from the installed app." : "This browser doesn't support notifications.");
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== "granted") throw new Error("Notifications are blocked. Enable them in your browser or iOS Settings.");
      if (!navigator.serviceWorker.controller) await navigator.serviceWorker.register("/sw.js");
      if (VAPID_PUBLIC_KEY && api.mode === "live") {
        const sub = await subscribePush(VAPID_PUBLIC_KEY);
        if (sub) await api.savePushSubscription(sub);
      }
      await showLocalNotification("You're all set", "We'll keep you locked in.");
      toast("Notifications enabled");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function save(key: ReminderKey, p: ReminderPref) {
    const next = { ...prefs, [key]: p };
    setPrefs(next);
    try {
      await api.updateSettings({ notification_prefs: { ...me.settings.notification_prefs, reminders: next } });
      await refresh();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Card className="space-y-3">
      <SectionTitle action={<Bell className="size-5 text-muted" />}>Reminders</SectionTitle>
      {perm !== "granted" ? (
        <div className="rounded-2xl border border-volt/30 bg-volt/5 p-4">
          <p className="text-sm font-semibold">Turn on notifications</p>
          <p className="mt-1 text-xs text-muted">
            {perm === "denied" ? "Notifications are blocked — re-enable them in your browser or iOS Settings → Notifications → 75 JO." : "Optional nudges for workouts, reading, journaling and squad milestones."}
          </p>
          {perm !== "denied" && (
            <Button size="sm" className="mt-3" onClick={enable}>
              Enable
            </Button>
          )}
        </div>
      ) : (
        <p className="text-xs text-volt">Notifications are on for this device.</p>
      )}
      {REMINDERS.map((r) => (
        <div key={r.key} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{r.label}</p>
            <p className="text-xs text-muted">{r.description}</p>
          </div>
          {r.key !== "milestones" && (
            <input
              type="time"
              value={prefs[r.key].time}
              onChange={(e) => save(r.key, { ...prefs[r.key], time: e.target.value })}
              className="h-9 rounded-lg border border-line bg-surface px-2 text-sm"
              aria-label={`${r.label} time`}
            />
          )}
          <Switch checked={prefs[r.key].on} onCheckedChange={(on) => save(r.key, { ...prefs[r.key], on })} aria-label={r.label} />
        </div>
      ))}
      <details className="rounded-2xl border border-line p-4 text-sm">
        <summary className="cursor-pointer font-semibold">iPhone setup</summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted">
          <li>Requires iOS 16.4 or later.</li>
          <li>Open 75 JO in Safari, tap Share, then “Add to Home Screen”.</li>
          <li>Launch 75 JO from your Home Screen icon (not Safari).</li>
          <li>Come back here and tap Enable, then Allow.</li>
          <li>Manage later in iOS Settings → Notifications → 75 JO.</li>
        </ol>
      </details>
    </Card>
  );
}

function InstallCard() {
  const [standalone, setStandalone] = React.useState(true);
  const [ios, setIos] = React.useState(false);
  React.useEffect(() => {
    setStandalone(isStandalone());
    setIos(isIos());
  }, []);
  if (standalone) return null;
  return (
    <Card className="flex gap-4">
      <Smartphone className="size-8 shrink-0 text-volt" />
      <div className="text-sm">
        <p className="font-semibold">Install 75 JO</p>
        {ios ? (
          <p className="mt-1 text-muted">
            In Safari tap <Share className="inline size-4" /> Share → <PlusSquare className="inline size-4" /> Add to Home Screen. It opens full-screen like a native app.
          </p>
        ) : (
          <p className="mt-1 text-muted">Use your browser menu → “Install app” or “Add to Home screen”.</p>
        )}
      </div>
    </Card>
  );
}

function DeleteAccount() {
  const { api } = useApp();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <>
      <Button variant="danger" className="w-full" onClick={() => setOpen(true)}>
        <Trash2 /> Delete account
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Delete your account?" description="This permanently deletes your profile, logs, workouts, journals, photos, posts and comments. It can't be undone. Export your data first if you want a copy.">
          <Field label='Type "DELETE" to confirm'>
            <Input value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="characters" />
          </Field>
          <Button
            variant="danger"
            size="lg"
            className="mt-5 w-full"
            disabled={text !== "DELETE"}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.deleteAccount();
                exitDemo();
                window.location.replace("/");
              } catch (e) {
                toast(errorMessage(e), "error");
                setBusy(false);
              }
            }}
          >
            Permanently delete
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

