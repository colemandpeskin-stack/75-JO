"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Camera, Check, Users, Plus } from "lucide-react";
import { useApp } from "./app-provider";
import { TargetsFields, type Targets } from "./targets-fields";
import { PlanPicker } from "./plan-picker";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { Segmented } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { CORE_RULES, LIFESTYLE_GOALS, PLAN_LABELS, endDate, isFullPlan, type PlanKey } from "@/lib/challenge";
import { addDays, detectTimeZone, formatDate, formatLong } from "@/lib/dates";
import { compressImage } from "@/lib/image";
import type { GroupPreview } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";

const STEPS = ["Profile", "Squad", "Plan", "Challenge", "Targets", "Rules"];
export const PENDING_INVITE = "lockin-pending-invite";

export function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const { api, me, today, refresh } = useApp();
  const toast = useToast();
  const [step, setStep] = React.useState(0);
  const [busy, setBusy] = React.useState(false);

  // profile
  const [name, setName] = React.useState(me.profile.display_name ?? "");
  const [username, setUsername] = React.useState(me.profile.username ?? "");
  const [avatar, setAvatar] = React.useState(me.profile.avatar_url);
  const [usernameOk, setUsernameOk] = React.useState<boolean | null>(null);

  // squad
  const [squadMode, setSquadMode] = React.useState<"create" | "join">("create");
  const [groupName, setGroupName] = React.useState("");
  const [groupStart, setGroupStart] = React.useState(today);
  const [code, setCode] = React.useState("");
  const [preview, setPreview] = React.useState<GroupPreview | null>(null);
  const [groupId, setGroupId] = React.useState(me.group?.id ?? null);
  const [groupLabel, setGroupLabel] = React.useState(me.group?.name ?? "");

  // plan: which tasks you track
  const [skip, setSkip] = React.useState<string[]>(me.challenge?.skip_tasks ?? []);

  // challenge
  const [myStart, setMyStart] = React.useState(me.challenge?.start_date ?? me.group?.start_date ?? today);
  const [birthdate, setBirthdate] = React.useState(me.settings.birthdate ?? "");
  const [weight, setWeight] = React.useState(me.settings.start_weight?.toString() ?? "");
  const [goals, setGoals] = React.useState(me.settings.fitness_goals ?? "");

  // targets
  const [targets, setTargets] = React.useState<Targets>({
    protein_target: me.settings.protein_target,
    water_target_oz: me.settings.water_target_oz,
    sleep_target: me.settings.sleep_target,
    pages_target: me.settings.pages_target,
    creatine_enabled: me.settings.creatine_enabled,
  });
  const [agree, setAgree] = React.useState(false);

  React.useEffect(() => {
    if (me.settings.onboarded) router.replace("/today");
    const pending = params.get("code") || localStorage.getItem(PENDING_INVITE);
    if (pending && !me.group) {
      setSquadMode("join");
      setCode(pending.toUpperCase());
    }
    // make sure "today" is computed in the right zone for server-side checks
    const tz = detectTimeZone();
    if (tz !== me.settings.timezone) api.updateSettings({ timezone: tz }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    const u = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return setUsernameOk(null);
    const t = setTimeout(() => api.usernameAvailable(u).then(setUsernameOk).catch(() => setUsernameOk(null)), 350);
    return () => clearTimeout(t);
  }, [username, api]);

  React.useEffect(() => {
    if (squadMode !== "join" || code.trim().length < 6) return setPreview(null);
    const t = setTimeout(() => api.previewGroup(code.trim()).then(setPreview).catch(() => setPreview(null)), 300);
    return () => clearTimeout(t);
  }, [code, squadMode, api]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  const rules = CORE_RULES.filter((r) => !skip.includes(r.key));
  const lifestyle = LIFESTYLE_GOALS.filter((g) => !skip.includes(g.key) && !(me.group?.disabled_tasks ?? []).includes(g.key));

  // joining a side squad (not a 75 JO challenge): no plan or targets steps
  const flex = !!me.home.group?.flex;
  const hiddenSteps = flex ? [2, 4] : [];
  const visible = STEPS.map((_, i) => i).filter((i) => !hiddenSteps.includes(i));
  const next = () => setStep((s) => visible.find((i) => i > s) ?? s);
  const back = () => setStep((s) => [...visible].reverse().find((i) => i < s) ?? 0);
  const squadGoals = [
    ...(Object.keys(PLAN_LABELS) as PlanKey[]).filter((k) => !(me.home.group?.skip_tasks ?? []).includes(k)).map((k) => `${PLAN_LABELS[k].emoji} ${PLAN_LABELS[k].label}`),
    ...me.home.tasks.map((t) => t.label),
  ];

  const saveProfile = () =>
    run(async () => {
      const u = username.trim().toLowerCase();
      if (!name.trim()) throw new Error("Add your name");
      if (!/^[a-z0-9_]{3,20}$/.test(u)) throw new Error("Username: 3–20 lowercase letters, numbers or _");
      if (usernameOk === false) throw new Error("That username is taken");
      await api.updateProfile({ display_name: name.trim(), username: u, avatar_url: avatar });
      next();
    });

  const saveSquad = () =>
    run(async () => {
      if (groupId) return next();
      if (squadMode === "create") {
        if (groupName.trim().length < 2) throw new Error("Name your squad");
        const g = await api.createGroup({ name: groupName.trim(), start_date: groupStart });
        setGroupId(g.id);
        setGroupLabel(g.name);
        setMyStart(g.start_date);
      } else {
        if (!preview) throw new Error("Enter a valid invite code");
        await api.joinGroup(code.trim());
        setGroupId(preview.id);
        setGroupLabel(preview.name);
        setMyStart(preview.start_date);
        localStorage.removeItem(PENDING_INVITE);
      }
      await refresh();
      next();
    });

  const savePlan = () =>
    run(async () => {
      await api.updatePlan(skip);
      next();
    });

  const saveChallenge = () =>
    run(async () => {
      const w = weight ? Number(weight) : null;
      if (w !== null && (Number.isNaN(w) || w < 50 || w > 700)) throw new Error("Weight should be between 50 and 700 lb");
      if (birthdate && birthdate > today) throw new Error("Birthdate can't be in the future");
      await api.updateChallengeStart(myStart);
      await api.updateSettings({ birthdate: birthdate || null, start_weight: w, fitness_goals: goals.trim() || null });
      next();
    });

  const saveTargets = () =>
    run(async () => {
      await api.updateSettings({ ...targets });
      next();
    });

  const finish = () =>
    run(async () => {
      if (!agree) throw new Error("Confirm you've read the rules");
      await api.updateSettings({ onboarded: true });
      await refresh();
      router.replace("/today");
    });

  async function pickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    await run(async () => setAvatar(await api.uploadAvatar(await compressImage(f, 400, 0.85))));
  }

  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10">
      <div className="flex items-center gap-3 py-5">
        {step > 0 ? (
          <button onClick={back} className="-ml-2 rounded-full p-2 text-muted hover:text-fg" aria-label="Back">
            <ArrowLeft className="size-5" />
          </button>
        ) : (
          <span className="font-display text-xl font-black">
            75 <span className="text-volt">JO</span>
          </span>
        )}
        <div className="flex flex-1 gap-1.5">
          {visible.map((i) => (
            <div key={STEPS[i]} className={cn("h-1 flex-1 rounded-full transition-colors", i <= step ? "bg-volt" : "bg-line")} />
          ))}
        </div>
        <span className="text-xs font-semibold text-muted tabular">
          {visible.indexOf(step) + 1}/{visible.length}
        </span>
      </div>

      <div key={step} className="flex flex-1 flex-col animate-rise">
        {step === 0 && (
          <>
            <Heading title="Who's locking in?" body="This is how your squad sees you." />
            <label className="mx-auto mb-6 cursor-pointer">
              <div className="relative">
                <Avatar name={name || "You"} src={avatar} size={104} />
                <span className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full bg-volt text-black">
                  <Camera className="size-4" />
                </span>
              </div>
              <input type="file" accept="image/*" className="sr-only" onChange={pickAvatar} />
            </label>
            <div className="space-y-4">
              <Field label="Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Alex Rivera" />
              </Field>
              <Field
                label="Username"
                hint={
                  usernameOk === false ? (
                    <span className="text-danger">Taken — try another</span>
                  ) : usernameOk ? (
                    <span className="text-volt">Available</span>
                  ) : (
                    "3–20 characters: a–z, 0–9, _"
                  )
                }
              >
                <Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={20} placeholder="alexlocksin" autoCapitalize="none" />
              </Field>
            </div>
            <Footer onClick={saveProfile} busy={busy} />
          </>
        )}

        {step === 1 && (
          <>
            <Heading title="Find your squad" body="Accountability is the whole point. Create a private group or join your friends." />
            {groupId ? (
              <div className="rounded-2xl border border-volt/30 bg-volt/5 p-5">
                <Check className="size-6 text-volt" />
                <p className="mt-2 font-semibold">You&apos;re in {groupLabel}</p>
                <p className="text-sm text-muted">You can invite friends from the Squad tab.</p>
              </div>
            ) : (
              <>
                <Segmented
                  value={squadMode}
                  onChange={setSquadMode}
                  options={[
                    { value: "create", label: "Create" },
                    { value: "join", label: "Join" },
                  ]}
                  className="mb-6"
                />
                {squadMode === "create" ? (
                  <div className="space-y-4">
                    <Field label="Squad name">
                      <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={40} placeholder="Dorm 4B Lock-In" />
                    </Field>
                    <Field label="Challenge start date" hint={`Day 75 lands on ${formatLong(endDate(groupStart))}. You'll set rush dates and extra goals in squad settings.`}>
                      <Input type="date" value={groupStart} min={addDays(today, -7)} onChange={(e) => setGroupStart(e.target.value)} />
                    </Field>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Field label="Invite code">
                      <Input
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                        maxLength={8}
                        placeholder="ABCD2345"
                        className="font-display text-2xl tracking-[0.3em]"
                        autoCapitalize="characters"
                      />
                    </Field>
                    {preview && (
                      <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 animate-rise">
                        <Avatar name={preview.name} src={preview.avatar_url} size={48} />
                        <div>
                          <p className="font-semibold">{preview.name}</p>
                          <p className="text-xs text-muted">
                            <Users className="mr-1 inline size-3" />
                            {preview.member_count} members · starts {formatDate(preview.start_date)}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            <Footer onClick={saveSquad} busy={busy} label={groupId ? "Continue" : squadMode === "create" ? "Create squad" : "Join squad"} icon={groupId ? undefined : <Plus />} />
          </>
        )}

        {step === 2 && (
          <>
            <Heading title="Pick your plan" body="Doing the whole thing, or just want some of it? Choose what you track every day. Locked once your challenge starts." />
            <PlanPicker skip={skip} onChange={setSkip} hidden={me.group?.disabled_tasks ?? []} />
            <Footer onClick={savePlan} busy={busy} />
          </>
        )}

        {step === 3 && (
          <>
            <Heading title="Your challenge" body="Optional details stay private — never on leaderboards." />
            <div className="space-y-4">
              <Field label="Your start date" hint={flex ? "Usually the same as your squad." : `Your 75 days: ${formatDate(myStart)} → ${formatDate(endDate(myStart))}. Usually the same as your squad.`}>
                <Input type="date" value={myStart} min={addDays(today, -7)} onChange={(e) => setMyStart(e.target.value)} />
              </Field>
              <Field label="Birthdate (optional)" hint="Only used to check rush pass eligibility (21+). Never shown to anyone.">
                <Input type="date" value={birthdate} max={today} onChange={(e) => setBirthdate(e.target.value)} />
              </Field>
              <Field label="Starting weight, lb (optional)" hint="Private. Used only for your own trend chart.">
                <Input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="175" />
              </Field>
              <Field label="Fitness goals (optional)">
                <Textarea value={goals} onChange={(e) => setGoals(e.target.value)} maxLength={500} placeholder="Run a sub-25 5K. Build the habit of reading daily." />
              </Field>
            </div>
            <Footer onClick={saveChallenge} busy={busy} />
          </>
        )}

        {step === 4 && (
          <>
            <Heading title="Set your targets" body="Personalize nutrition and hydration. You can change these anytime in settings." />
            <TargetsFields value={targets} onChange={setTargets} skip={skip} />
            <p className="mt-4 text-xs text-muted">
              Not medical advice. If you have a health condition, are pregnant, or take medication, talk to a professional about water, protein, creatine and training load.
            </p>
            <Footer onClick={saveTargets} busy={busy} />
          </>
        )}

        {step === 5 && flex && (
          <>
            <Heading title={`${groupLabel || "Squad"} goals`} body="Your squad sets these and can change them any time. A day counts when every goal is done." />
            {squadGoals.length ? (
              <ul className="space-y-2">
                {squadGoals.map((label) => (
                  <li key={label} className="rounded-2xl border border-line bg-surface p-4 font-semibold">
                    {label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">No goals yet. Your squad admin adds them in squad settings.</p>
            )}
            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 accent-[#2cf58b]" />
              <span className="text-sm">I&apos;m in.</span>
            </label>
            <Footer onClick={finish} busy={busy} label="Let's go" disabled={!agree} />
          </>
        )}

        {step === 5 && !flex && (
          <>
            <Heading
              title={isFullPlan(skip) ? "The standard" : "Your plan"}
              body={
                isFullPlan(skip)
                  ? "Ten core requirements every day. Miss one and the day doesn't count toward your streak."
                  : `${rules.length} daily must-do${rules.length === 1 ? "" : "s"}. Hit them all and the day counts toward your streak.`
              }
            />
            <ol className="space-y-2">
              {rules.map((r, i) => (
                <li key={r.title} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
                  <span className="font-display text-lg font-bold text-volt">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-sm text-muted">{r.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            {lifestyle.length > 0 && <p className="mb-2 mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Lifestyle goals</p>}
            <ul className="space-y-1 text-sm text-muted">
              {lifestyle.map((g) => (
                <li key={g.key}>• {g.label}</li>
              ))}
            </ul>
            {!skip.includes("clean") && (
            <div className="mt-6 rounded-2xl border border-rush/30 bg-rush/5 p-4 text-sm">
              <p className="font-semibold text-rush">Rush passes</p>
              <p className="mt-1 text-muted">
                Five optional alcohol exceptions, only on squad-designated rush dates and only for members 21+. All other requirements still apply. Drinking is never required.
              </p>
            </div>
            )}
            <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-4">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 accent-[#2cf58b]" />
              <span className="text-sm">I&apos;ve read the rules and I&apos;m ready to lock in with my squad.</span>
            </label>
            <Footer onClick={finish} busy={busy} label="I'm locked in" disabled={!agree} />
          </>
        )}
      </div>
    </div>
  );
}

function Heading({ title, body }: { title: string; body: string }) {
  return (
    <div className="mb-8 mt-4">
      <h1 className="font-display text-4xl font-black italic leading-none">{title}</h1>
      <p className="mt-3 text-muted">{body}</p>
    </div>
  );
}

function Footer({ onClick, busy, label = "Continue", icon, disabled }: { onClick: () => void; busy: boolean; label?: string; icon?: React.ReactNode; disabled?: boolean }) {
  return (
    <div className="mt-auto pt-8">
      <Button size="lg" className="w-full" onClick={onClick} loading={busy} disabled={disabled}>
        {icon}
        {label}
      </Button>
    </div>
  );
}
