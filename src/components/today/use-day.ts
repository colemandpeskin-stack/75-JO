"use client";
import * as React from "react";
import { useApp } from "@/components/app/app-provider";
import { useToast } from "@/components/ui/toast";
import { bonusFor, evaluateDay } from "@/lib/challenge";
import type { CrownSpin, DailyLog, Journal, LogPatch, NutritionEntry, Photo, Workout } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export const AWARDS_REFRESH = "lockin-awards-refresh";
export const SPIN_DONE = "lockin-spin-done";

export type SaveState = "idle" | "saving" | "saved" | "error";

export function useDay(date: string) {
  const { api, me, session } = useApp();
  const toast = useToast();
  const [loading, setLoading] = React.useState(true);
  const [log, setLog] = React.useState<Partial<DailyLog> | null>(null);
  const [workouts, setWorkouts] = React.useState<Workout[]>([]);
  const [nutrition, setNutrition] = React.useState<NutritionEntry[]>([]);
  const [journal, setJournal] = React.useState<Journal | null>(null);
  const [photos, setPhotos] = React.useState<Photo[]>([]);
  const [saveState, setSaveState] = React.useState<SaveState>("idle");
  const [perkSpins, setPerkSpins] = React.useState<CrownSpin[]>([]);

  // extra work a crown winner handed to me for this day
  const loadPerks = React.useCallback(async () => {
    const spins = await api.getMySpins(date).catch(() => []);
    setPerkSpins(spins.filter((s) => s.target_id === session.userId && s.applies_on === date));
  }, [api, session.userId, date]);
  React.useEffect(() => {
    loadPerks();
    window.addEventListener(SPIN_DONE, loadPerks);
    return () => window.removeEventListener(SPIN_DONE, loadPerks);
  }, [loadPerks]);
  const perks = React.useMemo(() => perkSpins.map((s) => s.perk), [perkSpins]);
  const bonus = React.useMemo(() => bonusFor(perks), [perks]);

  const pending = React.useRef<LogPatch>({});
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = React.useCallback(async () => {
    try {
      const [l, w, n, j, p] = await Promise.all([
        api.getLog(date),
        api.getWorkouts(date, date),
        api.getNutrition(date),
        api.getJournal(date),
        api.listPhotos(),
      ]);
      setLog(l);
      window.dispatchEvent(new Event(AWARDS_REFRESH));
      setWorkouts(w);
      setNutrition(n);
      setJournal(j);
      setPhotos(p.filter((x) => x.log_date === date));
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setLoading(false);
    }
  }, [api, date, toast]);

  // DayView is keyed by date, so this runs once per day shown
  React.useEffect(() => {
    reload();
  }, [reload]);

  const flush = React.useCallback(async () => {
    const patch = pending.current;
    pending.current = {};
    if (!Object.keys(patch).length) return;
    setSaveState("saving");
    try {
      const saved = await api.saveLog(date, patch);
      window.dispatchEvent(new Event(AWARDS_REFRESH));
      // keep any edits made while the request was in flight
      setLog((prev) => ({ ...saved, ...prev, ...pending.current, rush_used: saved.rush_used, completion: saved.completion, core_complete: saved.core_complete }));
      setSaveState("saved");
    } catch (e) {
      setSaveState("error");
      toast(errorMessage(e), "error");
      reload();
    }
  }, [api, date, toast, reload]);

  const patch = React.useCallback(
    (p: LogPatch) => {
      setLog((prev) => ({ ...(prev ?? {}), ...p }));
      pending.current = { ...pending.current, ...p };
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 500);
    },
    [flush],
  );

  // flush on unmount / tab hide so nothing is lost
  React.useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      if (timer.current) clearTimeout(timer.current);
      flush();
    };
  }, [flush]);

  const protein = nutrition.reduce((a, n) => a + n.protein_g, 0);
  const hasJournal = !!journal && (journal.body.trim().length > 0 || Object.values(journal.prompts).some((v) => v.trim()));
  const evaluation = evaluateDay({
    log,
    workouts,
    protein,
    hasPhoto: photos.length > 0,
    hasJournal,
    settings: me.settings,
    group: me.home.group,
    tasks: me.home.tasks,
    bonus,
    skip: [...(me.challenge?.skip_tasks ?? []), ...(me.home.group?.skip_tasks ?? [])],
    allRequired: !!me.home.group?.flex,
  });

  return {
    date,
    loading,
    log,
    workouts,
    setWorkouts,
    nutrition,
    journal,
    setJournal,
    photos,
    setPhotos,
    protein,
    evaluation,
    bonus,
    perks,
    perkSpins,
    patch,
    reload,
    saveState,
  };
}

export type DayData = ReturnType<typeof useDay>;
