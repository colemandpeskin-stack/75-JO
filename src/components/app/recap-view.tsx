"use client";
import * as React from "react";
import { Download, Share2, Sparkles } from "lucide-react";
import { useApp } from "./app-provider";
import { Card, Eyebrow, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bar } from "@/components/ui/ring";
import { FullPageSpinner } from "@/components/ui/misc";
import { ToggleRow } from "@/components/today/sections";
import { useToast } from "@/components/ui/toast";
import { computeStreaks, endDate } from "@/lib/challenge";
import { diffDays } from "@/lib/dates";
import { renderRecap, type RecapData } from "@/lib/recap";
import { errorMessage } from "@/lib/utils";

export function RecapView() {
  const { api, me, today, phase } = useApp();
  const toast = useToast();
  const [data, setData] = React.useState<RecapData | null>(null);
  const [photos, setPhotos] = React.useState<{ before: string; after: string } | null>(null);
  const [withPhotos, setWithPhotos] = React.useState(false);
  const [img, setImg] = React.useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const start = me.challenge?.start_date ?? today;

  React.useEffect(() => {
    const end = endDate(start);
    const last = today < end ? today : end;
    if (today < start) {
      setData(null);
      return;
    }
    Promise.all([api.getLogs(start, last), api.getWorkouts(start, last), api.getRushPasses(), api.listPhotos()]).then(async ([logs, workouts, passes, ph]) => {
      const elapsed = diffDays(last, start) + 1;
      const s = me.settings;
      const pct = (fn: (l: (typeof logs)[number]) => boolean) => (100 * logs.filter(fn).length) / elapsed;
      const streaks = computeStreaks(
        logs.map((l) => ({ log_date: l.log_date, completion: l.completion, core_complete: l.core_complete, excused: l.status === "excused" })),
        start,
        today,
      );
      setData({
        name: me.profile.display_name ?? me.profile.username ?? "Athlete",
        squad: me.group?.name ?? null,
        finished: phase === "finished",
        elapsed,
        daysCompleted: logs.filter((l) => l.core_complete).length,
        completionPct: logs.reduce((a, l) => a + l.completion, 0) / elapsed,
        workouts: workouts.length,
        workoutHours: Math.round(workouts.reduce((a, w) => a + w.duration_min, 0) / 6) / 10,
        pages: logs.reduce((a, l) => a + l.pages_read, 0),
        longestStreak: streaks.longest,
        alcoholFreeDays: elapsed - passes.length,
        habits: [
          { label: "Diet", pct: pct((l) => l.diet_ok) },
          { label: "Two workouts", pct: pct((l) => l.workout_count >= 2) },
          { label: "Productive hour", pct: pct((l) => (l.study_min ?? 0) >= 60) },
          { label: "Water", pct: pct((l) => l.water_oz >= s.water_target_oz) },
          { label: "Reading", pct: pct((l) => l.pages_read >= s.pages_target) },
          { label: "Protein", pct: pct((l) => l.protein_g >= s.protein_target) },
          { label: "Progress photo", pct: pct((l) => l.has_photo) },
          { label: "Journal", pct: pct((l) => l.has_journal) },
          { label: "Sleep", pct: pct((l) => (l.sleep_hours ?? 0) >= s.sleep_target) },
        ],
      });
      if (ph.length >= 2) {
        const urls = await api.photoUrls([ph[0]!.storage_path, ph[ph.length - 1]!.storage_path]).catch(() => ({}) as Record<string, string>);
        const b = urls[ph[0]!.storage_path];
        const a = urls[ph[ph.length - 1]!.storage_path];
        if (a && b) setPhotos({ before: b, after: a });
      }
    }).catch((e) => toast(errorMessage(e), "error"));
  }, [api, me, start, today, phase, toast]);

  React.useEffect(() => {
    if (!data) return;
    let url = "";
    renderRecap({ ...data, before: withPhotos ? photos?.before : null, after: withPhotos ? photos?.after : null })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setImg({ url, blob });
      })
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, withPhotos, photos]);

  if (today < start) {
    return (
      <div className="grid min-h-[50dvh] place-items-center text-center">
        <p className="text-muted">Your recap unlocks once the challenge starts.</p>
      </div>
    );
  }
  if (!data) return <FullPageSpinner />;

  async function share() {
    if (!img) return;
    setBusy(true);
    try {
      const file = new File([img.blob], "80hard-recap.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "My 75 JO recap" });
      } else {
        download();
      }
    } catch {
      /* cancelled */
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!img) return;
    const a = document.createElement("a");
    a.href = img.url;
    a.download = "80hard-recap.png";
    a.click();
  }

  return (
    <div className="space-y-4 stagger">
      <header>
        <Eyebrow>{data.finished ? "Challenge complete" : `Through day ${data.elapsed}`}</Eyebrow>
        <h1 className="font-display text-5xl font-black italic">{data.finished ? "You did it." : "Recap so far"}</h1>
      </header>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [data.daysCompleted, "Days completed"],
          [`${Math.round(data.completionPct)}%`, "Completion"],
          [data.workouts, "Workouts"],
          [data.workoutHours, "Workout hours"],
          [data.pages, "Pages read"],
          [data.longestStreak, "Longest streak"],
          [data.alcoholFreeDays, "Alcohol-free days"],
          [data.elapsed, "Days elapsed"],
        ].map(([v, l]) => (
          <Card key={String(l)} className="p-4">
            <p className="font-display text-4xl font-black tabular">{v}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{l}</p>
          </Card>
        ))}
      </div>
      <Card className="space-y-3">
        <SectionTitle>Habit consistency</SectionTitle>
        {data.habits.map((h) => (
          <div key={h.label}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-muted">{h.label}</span>
              <span className="font-semibold tabular">{Math.round(h.pct)}%</span>
            </div>
            <Bar value={h.pct / 100} />
          </div>
        ))}
      </Card>
      <Card className="space-y-4">
        <SectionTitle action={<Sparkles className="size-5 text-volt" />}>Share your recap</SectionTitle>
        {photos && <ToggleRow label="Include before & after photos" hint="Off by default. Your photos are only added to this image." checked={withPhotos} onChange={setWithPhotos} />}
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img.url} alt="Recap graphic preview" className="mx-auto w-full max-w-xs rounded-2xl border border-line" />
        ) : (
          <div className="mx-auto aspect-[9/16] w-full max-w-xs animate-pulse rounded-2xl bg-surface-2" />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={share} loading={busy} disabled={!img}>
            <Share2 /> Share
          </Button>
          <Button variant="secondary" onClick={download} disabled={!img}>
            <Download /> Save
          </Button>
        </div>
      </Card>
    </div>
  );
}
