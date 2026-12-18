"use client";
import * as React from "react";
import Link from "next/link";
import {
  Activity, Bike, Camera, ChevronRight, Dumbbell, Footprints, HeartPulse, ImagePlus, Lock, PartyPopper, PersonStanding, Plus,
  ShieldPlus, Sparkles, Sun, Trash2, Trophy, Waves, Home, Share2, Check,
} from "lucide-react";
import { Card, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Switch } from "@/components/ui/switch";
import { Avatar } from "@/components/ui/avatar";
import { Ring } from "@/components/ui/ring";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/app/app-provider";
import { JOURNAL_PROMPTS, MIN_WORKOUT, RUSH_PASSES, dayNumber, isCardio, isLift, workoutChecks } from "@/lib/challenge";
import { haptic } from "@/components/ui/motion";
import { PRESET_KEY } from "@/lib/coach";
import { ageOn, formatDate, hhmmInTz, timeInTz, zonedToIso } from "@/lib/dates";
import { compressImage } from "@/lib/image";
import { WORKOUT_TYPES, type DayStat, type Journal, type Member, type RushPass, type WorkoutType } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import type { DayData } from "./use-day";
import { ExerciseEditor, ExerciseList, emptyExercise, volume } from "./exercises";
import type { Exercise } from "@/lib/api/types";

export const WORKOUT_ICON: Record<WorkoutType, React.ComponentType<{ className?: string }>> = {
  lifting: Dumbbell,
  cardio: HeartPulse,
  running: Footprints,
  walking: Footprints,
  hockey: Trophy,
  surfing: Waves,
  cycling: Bike,
  yoga: PersonStanding,
  calisthenics: Activity,
  mobility: PersonStanding,
  swimming: Waves,
  sports: Trophy,
  other: Activity,
};

// ---------------------------------------------------------------------
// Workouts
// ---------------------------------------------------------------------
export function WorkoutsCard({ day, date, readOnly }: { day: DayData; date: string; readOnly?: boolean }) {
  const { api, tz, me } = useApp();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [preset, setPreset] = React.useState<{ name: string; exercises: Exercise[] } | null>(null);
  const checks = workoutChecks(day.workouts, day.bonus);

  // "Start this workout" from the Coach lands here with a pre-filled session
  React.useEffect(() => {
    if (readOnly || !new URLSearchParams(window.location.search).has("log")) return;
    const raw = sessionStorage.getItem(PRESET_KEY);
    sessionStorage.removeItem(PRESET_KEY);
    window.history.replaceState(null, "", "/today");
    try {
      if (raw) setPreset(JSON.parse(raw));
    } catch {
      /* ignore */
    }
    setOpen(true);
    document.getElementById("workouts")?.scrollIntoView({ block: "center" });
  }, [readOnly]);

  async function remove(id: string) {
    if (!confirm("Delete this workout?")) return;
    try {
      await api.deleteWorkout(id);
      await day.reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Card id="workouts" className="scroll-mt-24">
      <SectionTitle
        action={
          !readOnly && (
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus /> Log
            </Button>
          )
        }
      >
        Workouts
      </SectionTitle>
      <div className="mb-4 grid grid-cols-2 gap-2 text-center text-[11px] font-semibold uppercase tracking-wider">
        {[
          { ok: checks.lift, label: `${checks.lift ? "✓ " : ""}${checks.liftMin}m lift${day.bonus.lift ? " 👑" : ""}` },
          { ok: checks.cardio, label: `${checks.cardio ? "✓ " : ""}${checks.cardioMin}m cardio${day.bonus.cardio ? " 👑" : ""}` },
        ].map((c) => (
          <div key={c.label} className={cn("rounded-xl border px-2 py-2", c.ok ? "border-volt/40 bg-volt/10 text-volt" : "border-line text-muted")}>
            {c.label}
          </div>
        ))}
      </div>
      {day.workouts.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">{me.home.group?.flex ? "No sessions logged yet. Every 10 minutes is a point." : "No sessions logged yet. One 45-min lift + one 45-min cardio."}</p>
      ) : (
        <ul className="space-y-2">
          {day.workouts.map((w) => {
            const Icon = WORKOUT_ICON[w.type] ?? Activity;
            return (
              <li key={w.id} className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3">
                <div className={cn("grid size-11 place-items-center rounded-xl", w.duration_min >= MIN_WORKOUT ? "bg-volt/15 text-volt" : "bg-line text-muted")}>
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold capitalize">
                    {w.type} <span className="font-normal text-muted">· {w.duration_min} min</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted">
                    <span className={cn("font-semibold", isLift(w.type) ? "text-volt" : isCardio(w.type) ? "text-flame" : "text-dim")}>
                      {isLift(w.type) ? "Lift" : isCardio(w.type) ? "Cardio" : "Doesn't count"}
                    </span>
                    · {timeInTz(w.started_at, tz)}
                    {w.modified && <span className="text-excused">· modified</span>}
                  </p>
                  <ExerciseList list={w.exercises ?? []} />
                  {w.exercises?.some((e) => e.weight > 0) && <p className="mt-1 text-[11px] text-dim">Volume {volume(w.exercises).toLocaleString()} lb</p>}
                  {w.notes && <p className="mt-1 truncate text-xs text-dim">{w.notes}</p>}
                </div>
                {!readOnly && (
                  <button onClick={() => remove(w.id)} className="p-2 text-dim hover:text-danger" aria-label="Delete workout">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <WorkoutDialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setPreset(null);
        }}
        date={date}
        onSaved={day.reload}
        preset={preset}
        suggest={checks.lift && !checks.cardio ? "cardio" : !checks.lift && checks.cardio ? "lifting" : undefined}
      />
    </Card>
  );
}

function WorkoutDialog({
  open, onOpenChange, date, onSaved, preset, suggest,
}: { open: boolean; onOpenChange: (o: boolean) => void; date: string; onSaved: () => Promise<void>; preset?: { name: string; exercises: Exercise[] } | null; suggest?: WorkoutType }) {
  const { api, tz, today, me } = useApp();
  const toast = useToast();
  const [type, setType] = React.useState<WorkoutType>("lifting");
  const [duration, setDuration] = React.useState(45);
  const [time, setTime] = React.useState("07:00");
  const [modified, setModified] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [exercises, setExercises] = React.useState<Exercise[]>([]);
  const [photo, setPhoto] = React.useState<File | null>(null);
  const [share, setShare] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (date === today) {
      const d = new Date(Date.now() - 45 * 60000);
      d.setMinutes(Math.floor(d.getMinutes() / 5) * 5);
      setTime(hhmmInTz(d, tz));
    } else setTime("07:00");
    setNotes(preset ? `${preset.name} day` : "");
    setExercises(preset?.exercises ?? []);
    if (preset) {
      setType("lifting");
      setDuration(60);
    } else if (suggest) setType(suggest);
    setPhoto(null);
    setModified(false);
    setShare(false);
  }, [open, date, today, tz, preset, suggest]);

  async function save() {
    setBusy(true);
    try {
      const started = zonedToIso(date, time, tz);
      if (new Date(started).getTime() > Date.now() + 5 * 60000) throw new Error("Start time can't be in the future");
      let photo_path: string | null = null;
      if (photo) photo_path = await api.uploadMedia(await compressImage(photo, 1400));
      const cleaned = exercises.filter((e) => e.name.trim()).map((e) => ({ ...e, name: e.name.trim() }));
      await api.addWorkout({ log_date: date, type, duration_min: duration, outdoor: false, started_at: started, modified, notes: notes.trim() || null, photo_path, exercises: cleaned });
      // the workout is saved now; a failed share shouldn't make you log it twice
      let shareError: string | null = null;
      if (share && me.group) {
        try {
          await api.createPost({
            group_id: me.group.id,
            kind: "workout",
            body: (notes.trim() || `${duration} min ${type}.`).slice(0, 1000),
            media_path: photo_path,
            meta: { type, duration, exercises: cleaned },
          });
        } catch (e) {
          shareError = errorMessage(e);
        }
      }
      await onSaved();
      onOpenChange(false);
      if (shareError) toast(`Workout saved, but sharing failed: ${shareError}`, "error");
      else toast(duration >= MIN_WORKOUT ? (share && me.group ? "Workout logged & shared 💪" : "Workout logged 💪") : `Logged — sessions need ${MIN_WORKOUT}+ min to count`);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Log workout" description={formatDate(date, { weekday: "long", month: "short", day: "numeric" })}>
        <div className="space-y-5">
          <div className="grid grid-cols-4 gap-2">
            {WORKOUT_TYPES.map((t) => {
              const Icon = WORKOUT_ICON[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    if (["lifting", "calisthenics"].includes(t) && exercises.length === 0) setExercises([emptyExercise()]);
                  }}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-2xl border py-3 text-[10px] font-semibold uppercase tracking-wide transition",
                    type === t ? "border-volt bg-volt/10 text-volt" : "border-line text-muted hover:text-fg",
                  )}
                >
                  <Icon className="size-5" />
                  {t}
                </button>
              );
            })}
          </div>
          <p className={cn("-mt-2 text-center text-xs font-semibold", isLift(type) ? "text-volt" : isCardio(type) ? "text-flame" : "text-muted")}>
            {isLift(type) ? "Counts as your 45-min lift" : isCardio(type) ? "Counts as your 45-min cardio" : "Logged, but doesn't count as lift or cardio"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Duration (min)">
              <NumberInput min={1} max={600} value={duration} onValueChange={setDuration} aria-label="Duration in minutes" />
            </Field>
            <Field label="Start time">
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>
          <div className="space-y-2">
            <ToggleRow
              icon={<ShieldPlus className="size-5 text-excused" />}
              label="Health modification"
              hint="Recovery-focused or modified for injury/illness. Still counts."
              checked={modified}
              onChange={setModified}
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Exercises & weight (optional)</p>
            <ExerciseEditor value={exercises} onChange={setExercises} />
          </div>
          <Field label="Notes (optional)">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="5 miles, negative splits." className="min-h-20" />
          </Field>
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line p-4 text-sm text-muted hover:text-fg">
            <ImagePlus className="size-5" />
            {photo ? photo.name : "Add a photo (optional)"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
          {me.group && <ToggleRow icon={<Share2 className="size-5" />} label="Share to squad feed" hint="Only your squad can see it" checked={share} onChange={setShare} />}
          <Button size="lg" className="w-full" onClick={save} loading={busy}>
            Save workout
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ToggleRow({ icon, label, hint, checked, onChange }: { icon?: React.ReactNode; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3.5">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{label}</p>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

// ---------------------------------------------------------------------
// Progress photo
// ---------------------------------------------------------------------
export function PhotoCard({ day, date, readOnly }: { day: DayData; date: string; readOnly?: boolean }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  const latest = day.photos[day.photos.length - 1];
  const start = me.challenge?.start_date ?? me.group?.start_date ?? null;

  async function shareLatest() {
    if (!latest || !me.group || sharing) return;
    setSharing(true);
    try {
      const n = start ? dayNumber(start, date) : null;
      if (!latest.shared) await api.setPhotoShared(latest.id, true);
      await api.createPost({ group_id: me.group.id, kind: "photo", body: n ? `Day ${n} progress 📸` : "Progress 📸", photo_id: latest.id, meta: n ? { day: n } : {} });
      await day.reload();
      haptic(15);
      toast("Shared with your squad 🔥");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSharing(false);
    }
  }

  React.useEffect(() => {
    const paths = day.photos.map((p) => p.storage_path);
    if (paths.length) api.photoUrls(paths).then(setUrls).catch(() => {});
  }, [day.photos, api]);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    try {
      for (const f of files.slice(0, 4)) await api.uploadPhoto(date, await compressImage(f));
      await day.reload();
      toast("Photo saved privately");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="photo" className="scroll-mt-24">
      <SectionTitle
        action={
          <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            <Lock className="size-3" /> Private
          </span>
        }
      >
        Progress photo
      </SectionTitle>
      <div className="flex gap-3 overflow-x-auto no-scrollbar">
        {day.photos.map((p) => (
          <Link key={p.id} href="/progress?tab=photos" className="relative aspect-[3/4] w-24 shrink-0 overflow-hidden rounded-2xl bg-surface-2">
            {urls[p.storage_path] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[p.storage_path]} alt="Progress photo" className="h-full w-full object-cover" />
            )}
          </Link>
        ))}
        {!readOnly && (
          <label
            className={cn(
              "grid aspect-[3/4] w-24 shrink-0 cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-line text-muted transition hover:border-volt/50 hover:text-fg",
              busy && "animate-pulse",
            )}
          >
            <div className="flex flex-col items-center gap-1 text-[11px] font-semibold uppercase">
              <Camera className="size-6" />
              {busy ? "Saving" : "Add"}
            </div>
            <input type="file" accept="image/*" multiple className="sr-only" onChange={upload} disabled={busy} />
          </label>
        )}
      </div>
      {!readOnly && latest && me.group && (
        latest.shared ? (
          <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-volt">
            <Check className="size-3.5" /> Latest photo shared with your squad
          </p>
        ) : (
          <Button size="sm" variant="secondary" className="mt-3 w-full" loading={sharing} onClick={shareLatest}>
            <Share2 /> Share this photo to the squad feed
          </Button>
        )
      )}
      <p className="mt-3 text-xs text-dim">Photos are private until you share one. Sharing only posts that one photo.</p>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------
export function JournalCard({ day, date, readOnly }: { day: DayData; date: string; readOnly?: boolean }) {
  const { api } = useApp();
  const toast = useToast();
  const [entry, setEntry] = React.useState<Journal>(() => day.journal ?? { log_date: date, prompts: {}, body: "", discipline: null });
  const [openPrompt, setOpenPrompt] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<"idle" | "saving" | "saved">("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = React.useRef(false);

  React.useEffect(() => {
    if (!dirty.current) setEntry(day.journal ?? { log_date: date, prompts: {}, body: "", discipline: null });
  }, [day.journal, date]);

  const save = React.useCallback(
    async (e: Journal) => {
      const prompts = Object.fromEntries(Object.entries(e.prompts).filter(([, v]) => v.trim()));
      setStatus("saving");
      try {
        await api.saveJournal({ ...e, prompts });
        dirty.current = false;
        setStatus("saved");
        day.setJournal({ ...e, prompts });
      } catch (err) {
        setStatus("idle");
        toast(errorMessage(err), "error");
      }
    },
    [api, toast, day],
  );

  function update(p: Partial<Journal>) {
    const next = { ...entry, ...p };
    setEntry(next);
    dirty.current = true;
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), 900);
  }

  return (
    <Card id="journal" className="scroll-mt-24">
      <SectionTitle
        action={
          <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
            {status === "saving" ? "Saving…" : status === "saved" ? <><Check className="size-3 text-volt" /> Saved</> : <><Lock className="size-3" /> Private</>}
          </span>
        }
      >
        Journal
      </SectionTitle>
      <div className="space-y-2">
        {JOURNAL_PROMPTS.map((p) => {
          const val = entry.prompts[p.key] ?? "";
          const isOpen = openPrompt === p.key || !!val;
          return (
            <div key={p.key} className="rounded-2xl border border-line bg-surface-2">
              <button type="button" onClick={() => setOpenPrompt(openPrompt === p.key ? null : p.key)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold">
                {p.label}
                <ChevronRight className={cn("size-4 text-dim transition", isOpen && "rotate-90")} />
              </button>
              {isOpen && (
                <textarea
                  value={val}
                  readOnly={readOnly}
                  onChange={(e) => update({ prompts: { ...entry.prompts, [p.key]: e.target.value } })}
                  rows={2}
                  maxLength={1000}
                  className="w-full resize-none bg-transparent px-4 pb-3 text-[16px] outline-none placeholder:text-dim"
                  placeholder="Write freely…"
                />
              )}
            </div>
          );
        })}
      </div>
      <Textarea
        value={entry.body}
        readOnly={readOnly}
        onChange={(e) => update({ body: e.target.value })}
        maxLength={10000}
        placeholder="Anything else on your mind tonight?"
        className="mt-3 min-h-28"
      />
      <div className="mt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Discipline today</p>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              disabled={readOnly}
              onClick={() => update({ discipline: n })}
              className={cn(
                "h-9 rounded-lg text-sm font-bold tabular transition",
                entry.discipline && n <= entry.discipline ? "bg-volt text-black" : "bg-surface-2 text-muted",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Rush passes
// ---------------------------------------------------------------------
export function RushPassCard({ date, passes, onUsed, readOnly }: { date: string; passes: RushPass[]; onUsed: () => void; readOnly?: boolean }) {
  const { api, me, today } = useApp();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const remaining = RUSH_PASSES - passes.length;
  const rushDates = [...(me.home.group?.rush_dates ?? [])].sort();
  const eligible = !!me.settings.birthdate && ageOn(me.settings.birthdate, today) >= 21;
  const isRushDay = rushDates.includes(date);
  const usedToday = passes.some((p) => p.rush_date === date);
  const next = rushDates.find((d) => d >= today);

  async function activate() {
    setBusy(true);
    try {
      await api.useRushPass(date);
      setOpen(false);
      toast("Rush pass activated. Every other standard still applies.");
      onUsed();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-rush/25 bg-gradient-to-br from-[#16121f] to-surface">
      <SectionTitle action={<Sparkles className="size-5 text-rush" />}>Rush passes</SectionTitle>
      <div className="flex items-center gap-2">
        {Array.from({ length: RUSH_PASSES }, (_, i) => (
          <div key={i} className={cn("h-10 flex-1 rounded-xl border", i < remaining ? "border-rush/60 bg-rush/20" : "border-line bg-surface-2 opacity-50")} />
        ))}
      </div>
      <p className="mt-3 text-sm">
        <span className="font-display text-2xl font-black tabular text-rush">{remaining}</span>
        <span className="text-muted"> of {RUSH_PASSES} remaining</span>
        {next && <span className="text-muted"> · next rush {next === today ? "today" : formatDate(next)}</span>}
      </p>
      {!eligible ? (
        <p className="mt-3 text-xs text-muted">Rush passes are only available to members 21+. Add your birthdate in settings if that&apos;s you.</p>
      ) : usedToday ? (
        <p className="mt-3 text-xs text-rush">Pass active for this day. Diet, workouts, water and everything else still count.</p>
      ) : isRushDay && remaining > 0 && !readOnly ? (
        <Button variant="secondary" className="mt-4 w-full border-rush/40" onClick={() => setOpen(true)}>
          Activate pass for {date === today ? "today" : formatDate(date)}
        </Button>
      ) : (
        <p className="mt-3 text-xs text-dim">Passes can only be activated on designated rush dates. Using one is always optional.</p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Activate a rush pass?" description="This uses one of your five passes and can't be undone.">
          <ul className="space-y-3 text-sm">
            {[
              "It covers alcohol only. Your diet, both workouts, water, reading, photo, protein and journal still need to happen.",
              "Drinking is optional — never required, and never rewarded in rankings.",
              "Know your limits, eat first, hydrate, and look out for your friends.",
              "Never drink and drive. Plan your ride before you go out.",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <Check className="mt-0.5 size-4 shrink-0 text-rush" />
                <span className="text-muted">{t}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Not tonight
            </Button>
            <Button className="bg-rush text-black hover:bg-rush/90" onClick={activate} loading={busy}>
              Use pass
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Health-related excused day
// ---------------------------------------------------------------------
export function ExcuseCard({ day, readOnly }: { day: DayData; readOnly?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState(day.log?.excuse_note ?? "");
  const excused = day.log?.status === "excused";

  if (excused) {
    return (
      <Card className="border-excused/30 bg-excused/5">
        <div className="flex items-start gap-3">
          <HeartPulse className="mt-0.5 size-5 shrink-0 text-excused" />
          <div className="flex-1">
            <p className="font-semibold">Health-excused day</p>
            <p className="mt-1 text-sm text-muted">{day.log?.excuse_note || "Recovery first."}</p>
            <p className="mt-2 text-xs text-dim">Your streak is paused, not broken. Do what you safely can.</p>
          </div>
          {!readOnly && (
            <Button size="sm" variant="ghost" onClick={() => day.patch({ status: "normal", excuse_note: null })}>
              Undo
            </Button>
          )}
        </div>
      </Card>
    );
  }
  if (readOnly) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left text-sm text-muted hover:text-fg">
        <HeartPulse className="size-4 text-excused" />
        Sick or injured? Mark a health-related day
        <ChevronRight className="ml-auto size-4" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Health-related day" description="For illness, injury or medical guidance. Your streak pauses instead of resetting. Squad-mates see it as excused, never the reason.">
          <Field label="What's going on? (private)">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} placeholder="Rolled my ankle — PT says rest and mobility only." />
          </Field>
          <Button
            className="mt-5 w-full"
            size="lg"
            disabled={!note.trim()}
            onClick={() => {
              day.patch({ status: "excused", excuse_note: note.trim() });
              setOpen(false);
            }}
          >
            Mark day as excused
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------
// Day complete celebration
// ---------------------------------------------------------------------
export function DayCompleteCard({ dayNumber, date }: { dayNumber: number; date: string }) {
  const { api, me, today } = useApp();
  const toast = useToast();
  const key = `lockin-shared-${date}`;
  const [shared, setShared] = React.useState(false);
  React.useEffect(() => setShared(!!localStorage.getItem(key)), [key]);

  async function share() {
    if (!me.group) return;
    try {
      await api.createPost({ group_id: me.group.id, kind: "day_complete", body: `Day ${dayNumber} locked in. Every box checked.`, meta: { day: dayNumber } });
      localStorage.setItem(key, "1");
      setShared(true);
      toast("Shared with your squad");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Card className="relative overflow-hidden border-volt/40 bg-gradient-to-br from-[#0d2a1a] to-surface animate-rise">
      <div className="absolute -right-8 -top-8 size-40 rounded-full bg-volt/20 blur-3xl animate-[glow-soft_3s_ease-in-out_infinite]" />
      <span className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shine" aria-hidden />
      <PartyPopper className="relative size-7 text-volt animate-float" />
      <p className="mt-3 font-display text-3xl font-black italic">Day {dayNumber} locked in.</p>
      <p className="mt-1 text-sm text-muted">{date === today ? "Every core standard done. That's how it's built." : "Every core standard done for this day."}</p>
      {me.group && date === today && (
        <Button className="mt-4" onClick={share} disabled={shared}>
          {shared ? (
            <>
              <Check /> Shared
            </>
          ) : (
            <>
              <Share2 /> Share with squad
            </>
          )}
        </Button>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Squad activity summary
// ---------------------------------------------------------------------
export function GroupSummary() {
  const { api, me, today } = useApp();
  const [members, setMembers] = React.useState<Member[]>([]);
  const [stats, setStats] = React.useState<DayStat[]>([]);

  React.useEffect(() => {
    if (!me.group) return;
    Promise.all([api.getMembers(me.group.id), api.groupDayStats(me.group.id)])
      .then(([m, s]) => {
        setMembers(m);
        setStats(s.filter((x) => x.log_date === today));
      })
      .catch(() => {});
  }, [api, me.group, today]);

  if (!me.group) {
    return (
      <Card>
        <p className="font-semibold">No squad yet</p>
        <p className="mt-1 text-sm text-muted">Accountability hits different with friends.</p>
        <Button asChild className="mt-4" size="sm">
          <Link href="/squad">Join or create a squad</Link>
        </Button>
      </Card>
    );
  }
  const done = stats.filter((s) => s.core_complete).length;
  return (
    <Link href="/squad" className="block">
      <Card className="transition hover:border-fg/20">
        <SectionTitle action={<ChevronRight className="size-5 text-dim" />}>{me.group.name}</SectionTitle>
        <p className="text-sm text-muted">
          <span className="font-semibold text-volt">{done}</span> of {members.length} locked in today
        </p>
        <div className="no-scrollbar -mx-5 mt-4 flex gap-4 overflow-x-auto px-5">
          {members.map((m) => {
            const s = stats.find((x) => x.user_id === m.user_id);
            return (
              <div key={m.user_id} className="flex w-14 shrink-0 flex-col items-center gap-1.5">
                <Ring value={(s?.completion ?? 0) / 100} size={56} stroke={3} color={s?.core_complete ? "var(--color-volt)" : "var(--color-flame)"}>
                  <Avatar name={m.profile.display_name} src={m.profile.avatar_url} size={44} />
                </Ring>
                <span className="w-full truncate text-center text-[10px] text-muted">{m.profile.display_name?.split(" ")[0]}</span>
              </div>
            );
          })}
        </div>
      </Card>
    </Link>
  );
}
