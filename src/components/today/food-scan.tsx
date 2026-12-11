"use client";
import * as React from "react";
import { Camera, RefreshCw, Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/app/app-provider";
import { blobToDataUrl, compressImage } from "@/lib/image";
import type { FoodScan } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";

type Draft = { label: string; protein: number; calories: number; carbs: number; fat: number };

const CONFIDENCE: Record<FoodScan["confidence"], string> = {
  high: "text-volt border-volt/40",
  medium: "text-amber-300 border-amber-300/40",
  low: "text-danger border-danger/40",
};

/** "Scan food" button: photo → AI macro guess → edit → add to the day's protein log. */
export function FoodScanButton({ date, onAdded, disabled }: { date: string; onAdded: () => Promise<void> | void; disabled?: boolean }) {
  const { api } = useApp();
  const toast = useToast();
  const fileRef = React.useRef<HTMLInputElement>(null);
  const run = React.useRef(0);
  const [open, setOpen] = React.useState(false);
  const [photo, setPhoto] = React.useState<{ url: string; b64: string; type: string } | null>(null);
  const [scan, setScan] = React.useState<FoodScan | null>(null);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [scanning, setScanning] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  async function estimate(p: { b64: string; type: string }, hint: string) {
    const id = ++run.current;
    setScanning(true);
    setError(null);
    try {
      const s = await api.scanFood(p.b64, p.type, hint || undefined);
      if (id !== run.current) return;
      setScan(s);
      setDraft({ label: s.label, protein: s.protein_g, calories: s.calories, carbs: s.carbs_g, fat: s.fat_g });
    } catch (e) {
      if (id === run.current) setError(errorMessage(e));
    } finally {
      if (id === run.current) setScanning(false);
    }
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      const blob = await compressImage(file, 1024, 0.8);
      const url = await blobToDataUrl(blob);
      const p = { url, b64: url.slice(url.indexOf(",") + 1), type: blob.type || "image/jpeg" };
      setPhoto(p);
      setScan(null);
      setDraft(null);
      setNote("");
      setOpen(true);
      estimate(p, "");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  function close(next: boolean) {
    setOpen(next);
    if (!next) {
      run.current++; // ignore a scan that finishes after closing
      setScanning(false);
    }
  }

  async function add() {
    if (!draft) return;
    if (draft.protein === 0 && draft.calories === 0) return toast("Nothing to add yet", "error");
    setSaving(true);
    try {
      await api.addNutrition(date, draft.label.trim() || "Meal", Math.round(draft.protein), {
        calories: Math.round(draft.calories),
        carbs_g: Math.round(draft.carbs),
        fat_g: Math.round(draft.fat),
      });
      await onAdded();
      toast(`Added ${draft.protein} g protein`);
      close(false);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  }

  const set = (k: keyof Draft) => (v: number | string) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Button type="button" variant="secondary" className="mt-4 w-full" disabled={disabled} onClick={() => fileRef.current?.click()}>
        <Camera className="size-4" /> Scan food with AI
      </Button>

      <Dialog open={open} onOpenChange={close}>
        <DialogContent title="Food scan" description="AI's best guess. Fix anything that looks off before adding.">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt="Your meal" className="mb-4 max-h-56 w-full rounded-2xl border border-line object-cover" />
          )}

          {scanning && (
            <div className="flex items-center justify-center gap-3 rounded-2xl border border-line bg-surface-2 py-8 text-sm text-muted">
              <Spinner className="text-volt" /> Reading your plate…
            </div>
          )}

          {!scanning && error && (
            <div className="space-y-3">
              <p className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm">{error}</p>
              {photo && (
                <Button variant="secondary" className="w-full" onClick={() => estimate(photo, note.trim())}>
                  <RefreshCw className="size-4" /> Try again
                </Button>
              )}
            </div>
          )}

          {!scanning && !error && draft && scan && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Input value={draft.label} onChange={(e) => set("label")(e.target.value)} maxLength={60} className="h-11" aria-label="Meal name" />
                <span className={cn("shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider", CONFIDENCE[scan.confidence])}>
                  {scan.confidence}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <Macro label="Protein" unit="g" value={draft.protein} max={300} onChange={set("protein")} accent />
                <Macro label="Calories" unit="" value={draft.calories} max={5000} onChange={set("calories")} />
                <Macro label="Carbs" unit="g" value={draft.carbs} max={1000} onChange={set("carbs")} />
                <Macro label="Fat" unit="g" value={draft.fat} max={500} onChange={set("fat")} />
              </div>

              {scan.items.length > 0 && (
                <ul className="divide-y divide-line rounded-2xl border border-line text-sm">
                  {scan.items.map((i, n) => (
                    <li key={n} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate">{i.name}</span>
                        <span className="text-xs text-dim">{i.portion}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted tabular">
                        <span className="font-semibold text-fg">{i.protein_g}g P</span> · {i.calories} cal
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {scan.notes && <p className="text-xs text-muted">{scan.notes}</p>}

              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (photo && note.trim()) estimate(photo, note.trim());
                }}
              >
                <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Not right? e.g. 8 oz chicken, no rice" className="h-11" />
                <Button type="submit" variant="secondary" size="icon" className="h-11 w-11 shrink-0" disabled={!note.trim()} aria-label="Re-scan with details">
                  <RefreshCw className="size-4" />
                </Button>
              </form>

              <Button className="w-full" loading={saving} onClick={add}>
                {!saving && <Sparkles className="size-4" />} Add {draft.protein} g protein
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Macro({ label, unit, value, max, onChange, accent }: { label: string; unit: string; value: number; max: number; onChange: (n: number) => void; accent?: boolean }) {
  return (
    <label className={cn("rounded-2xl border bg-surface-2 p-2 text-center", accent ? "border-volt/50" : "border-line")}>
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      <span className="mt-1 flex items-baseline justify-center gap-0.5">
        <NumberInput
          unstyled
          value={value}
          onValueChange={onChange}
          min={0}
          max={max}
          inputMode="numeric"
          className={cn("w-full bg-transparent text-center font-display text-xl font-black tabular outline-none", accent && "text-volt")}
        />
        {unit && <span className="text-xs text-muted">{unit}</span>}
      </span>
    </label>
  );
}
