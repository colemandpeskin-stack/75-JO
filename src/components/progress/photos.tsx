"use client";
import * as React from "react";
import { Camera, Globe, Lock, Trash2, Send } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Empty, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { diffDays, formatDate } from "@/lib/dates";
import type { Photo, Pose } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import { POSES, TransformationCard } from "./transformation";

export function PhotoGallery({ start }: { start: string }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [photos, setPhotos] = React.useState<Photo[] | null>(null);
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [open, setOpen] = React.useState<Photo | null>(null);

  const load = React.useCallback(async () => {
    try {
      const list = await api.listPhotos();
      setPhotos(list);
      if (list.length) setUrls(await api.photoUrls(list.map((p) => p.storage_path)));
    } catch (e) {
      toast(errorMessage(e), "error");
      setPhotos([]);
    }
  }, [api, toast]);
  React.useEffect(() => {
    load();
  }, [load]);

  if (!photos) return <div className="grid h-40 place-items-center"><Spinner /></div>;
  if (!photos.length) return <Empty icon={<Camera className="size-7" />} title="No progress photos yet" body="Add one from Today. They're private unless you choose to share." />;

  const dayOf = (p: Photo) => diffDays(p.log_date, start) + 1;
  const groups = new Map<string, Photo[]>();
  for (const p of [...photos].reverse()) groups.set(p.log_date, [...(groups.get(p.log_date) ?? []), p]);

  return (
    <div className="space-y-4">
      <TransformationCard key={JSON.stringify(me.settings.slider ?? {})} photos={photos} urls={urls} start={start} />

      <div>
        <SectionTitle>Gallery</SectionTitle>
        <div className="space-y-4">
          {[...groups.entries()].map(([date, list]) => (
            <div key={date}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                Day {diffDays(date, start) + 1} · {formatDate(date)}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {list.map((p) => (
                  <button key={p.id} onClick={() => setOpen(p)} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-surface-2">
                    {urls[p.storage_path] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={urls[p.storage_path]} alt={`Progress photo ${formatDate(p.log_date)}`} className="h-full w-full object-cover" loading="lazy" />
                    )}
                    {p.pose && (
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[11px]">{POSES.find((x) => x.value === p.pose)?.emoji}</span>
                    )}
                    <span className={cn("absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full", p.shared ? "bg-volt text-black" : "bg-black/70 text-fg")}>
                      {p.shared ? <Globe className="size-3" /> : <Lock className="size-3" />}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <PhotoDialog key={open?.id ?? "none"} photo={open} url={open ? urls[open.storage_path] : undefined} onClose={() => setOpen(null)} onChanged={load} canShare={!!me.group} day={open ? dayOf(open) : 0} />
    </div>
  );
}

function PhotoDialog({ photo, url, onClose, onChanged, canShare, day }: { photo: Photo | null; url?: string; onClose: () => void; onChanged: () => void; canShare: boolean; day: number }) {
  const { api, me, refresh } = useApp();
  const toast = useToast();
  const [caption, setCaption] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [pose, setPose] = React.useState<Pose | null | undefined>(undefined);
  if (!photo) return null;
  const currentPose = pose === undefined ? (photo.pose ?? null) : pose;
  const slider = me.settings.slider ?? {};

  async function tag(next: Pose | null) {
    const prev = currentPose;
    setPose(next);
    try {
      await api.setPhotoPose(photo!.id, next);
      onChanged();
    } catch (e) {
      setPose(prev);
      toast(errorMessage(e), "error");
    }
  }

  async function pickFor(side: "before" | "after") {
    try {
      await api.updateSettings({ slider: { ...slider, [side]: photo!.id } });
      await refresh();
      toast(side === "before" ? "Set as your Before photo" : "Set as your After photo");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function run(fn: () => Promise<void>, msg: string) {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      onChanged();
      onClose();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Day ${day}`} description={photo.shared ? "Visible to your squad" : "Private — only you can see this"}>
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Progress photo" className="max-h-[50dvh] w-full rounded-2xl object-contain" />
        )}
        <div className="mt-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Pose</span>
            {POSES.map((o) => (
              <button
                key={o.value}
                onClick={() => tag(currentPose === o.value ? null : o.value)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition active:scale-95",
                  currentPose === o.value ? "border-volt bg-volt/15 text-volt" : "border-line text-muted hover:text-fg",
                )}
              >
                {o.emoji} {o.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="sm" onClick={() => pickFor("before")} disabled={slider.before === photo.id}>
              {slider.before === photo.id ? "✓ Before photo" : "Use as Before"}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => pickFor("after")} disabled={slider.after === photo.id}>
              {slider.after === photo.id ? "✓ After photo" : "Use as After"}
            </Button>
          </div>
          {!photo.shared && canShare && (
            <>
              <Input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} placeholder="Caption (optional)" />
              <Button
                className="w-full"
                loading={busy}
                onClick={() =>
                  run(async () => {
                    await api.setPhotoShared(photo.id, true);
                    await api.createPost({ group_id: me.group!.id, kind: "photo", body: caption.trim(), photo_id: photo.id, meta: { day } });
                  }, "Shared with your squad")
                }
              >
                <Globe /> Share this photo with squad
              </Button>
              <p className="text-center text-xs text-dim">Only this photo is shared. Everything else stays private.</p>
            </>
          )}
          {photo.shared && (
            <Button variant="secondary" className="w-full" loading={busy} onClick={() => run(() => api.setPhotoShared(photo.id, false), "Photo is private again")}>
              <Lock /> Make private
            </Button>
          )}
          {url && (
            <Button variant="secondary" className="w-full" disabled={busy} onClick={() => sendImage(url, `80hard-day-${day}.jpg`, `Day ${day} of 75 JO 💪`).catch((e) => toast(errorMessage(e), "error"))}>
              <Send /> Send to friends
            </Button>
          )}
          <Button
            variant="danger"
            className="w-full"
            disabled={busy}
            onClick={() => confirm("Delete this photo permanently?") && run(() => api.deletePhoto(photo), "Photo deleted")}
          >
            <Trash2 /> Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Opens the native share sheet (iMessage, Instagram, Snapchat…) with the image.
 * Only happens when the user taps it; falls back to downloading the file.
 */
export async function sendImage(url: string, filename: string, text: string) {
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], filename, { type: blob.type || "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
    } catch {
      /* user cancelled */
    }
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
