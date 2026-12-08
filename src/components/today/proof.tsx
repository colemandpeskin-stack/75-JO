"use client";
import * as React from "react";
import { Camera, RefreshCw } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { useToast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/misc";
import { compressImage } from "@/lib/image";
import { PROOF_ITEMS, type ProofKey } from "@/lib/challenge";
import type { LogPatch } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import type { DayData } from "./use-day";

/**
 * Opens the camera, uploads the photo privately and attaches it to the day.
 * `extra` is merged into the same save (e.g. { bed_made: true }).
 */
export function useProofCapture(day: DayData, date: string) {
  const { api } = useApp();
  const toast = useToast();
  const input = React.useRef<HTMLInputElement | null>(null);
  const pendingFor = React.useRef<{ key: ProofKey; extra?: LogPatch } | null>(null);
  const [busy, setBusy] = React.useState<ProofKey | null>(null);

  const capture = React.useCallback((key: ProofKey, extra?: LogPatch) => {
    pendingFor.current = { key, extra };
    if (input.current) {
      input.current.value = "";
      input.current.click();
    }
  }, []);

  async function onFile(file: File | undefined) {
    const target = pendingFor.current;
    if (!file || !target) return;
    setBusy(target.key);
    try {
      const path = await api.uploadProof(date, target.key, await compressImage(file, 1000, 0.75));
      day.patch({ ...target.extra, proofs: { ...(day.log?.proofs ?? {}), [target.key]: path } });
      toast(`${PROOF_ITEMS[target.key].label} proof added 📸`);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(null);
    }
  }

  const element = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      capture="environment"
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => onFile(e.target.files?.[0])}
    />
  );
  return { capture, busy, element };
}

/** Thumbnail of an attached proof photo, or a button to take one. */
export function ProofPhoto({ day, date, k, readOnly, extra }: { day: DayData; date: string; k: ProofKey; readOnly?: boolean; extra?: LogPatch }) {
  const { api } = useApp();
  const path = day.log?.proofs?.[k];
  const [url, setUrl] = React.useState<string | null>(null);
  const { capture, busy, element } = useProofCapture(day, date);

  React.useEffect(() => {
    let live = true;
    if (!path) return;
    api
      .photoUrls([path])
      .then((m) => live && setUrl(m[path] ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [api, path]);

  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl border border-dashed border-line p-3">
      {element}
      <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2">
        {busy ? (
          <Spinner />
        ) : path && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`${PROOF_ITEMS[k].label} proof`} className="h-full w-full object-cover" />
        ) : (
          <Camera className={cn("size-5", path ? "text-volt" : "text-muted")} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{path ? "Proof added" : "Photo required"}</p>
        <p className="text-xs text-muted">{path ? "Private. Only you can see it." : PROOF_ITEMS[k].prompt}</p>
      </div>
      {!readOnly && (
        <button
          type="button"
          onClick={() => capture(k, extra)}
          disabled={!!busy}
          className={cn(
            "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold",
            path ? "border border-line text-muted" : "bg-volt text-black",
          )}
        >
          {path ? <RefreshCw className="size-3.5" /> : <Camera className="size-3.5" />}
          {path ? "Retake" : "Snap"}
        </button>
      )}
    </div>
  );
}
