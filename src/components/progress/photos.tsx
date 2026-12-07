"use client";
import * as React from "react";
import { Camera, Globe, Lock, Trash2, Columns2, Send } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Empty, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { diffDays, formatDate } from "@/lib/dates";
import type { Photo } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";

export function PhotoGallery({ start }: { start: string }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [photos, setPhotos] = React.useState<Photo[] | null>(null);
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [left, setLeft] = React.useState<string | null>(null);
  const [right, setRight] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<Photo | null>(null);

  const load = React.useCallback(async () => {
    try {
      const list = await api.listPhotos();
      setPhotos(list);
      if (list.length) setUrls(await api.photoUrls(list.map((p) => p.storage_path)));
      setLeft((l) => l ?? list[0]?.id ?? null);
      setRight((r) => r ?? list[list.length - 1]?.id ?? null);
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

  const byId = new Map(photos.map((p) => [p.id, p]));
  const L = left ? byId.get(left) : undefined;
  const R = right ? byId.get(right) : undefined;
  const dayOf = (p: Photo) => diffDays(p.log_date, start) + 1;
  const groups = new Map<string, Photo[]>();
  for (const p of [...photos].reverse()) groups.set(p.log_date, [...(groups.get(p.log_date) ?? []), p]);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <SectionTitle action={<Columns2 className="size-5 text-muted" />}>Compare</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          {[
            { p: L, set: setLeft, label: "Before" },
            { p: R, set: setRight, label: "After" },
          ].map(({ p, set, label }) => (
            <div key={label}>
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface-2">
                {p && urls[p.storage_path] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[p.storage_path]} alt={`${label} photo`} className="h-full w-full object-cover" />
                )}
                <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                  {label} · Day {p ? dayOf(p) : "–"}
                </span>
              </div>
              <select
                value={p?.id ?? ""}
                onChange={(e) => set(e.target.value)}
                className="mt-2 h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm"
                aria-label={`${label} photo`}
              >
                {photos.map((x) => (
                  <option key={x.id} value={x.id}>
                    Day {dayOf(x)} · {formatDate(x.log_date)}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-dim">Defaults to your starting photo vs. your latest.</p>
      </Card>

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
      <PhotoDialog photo={open} url={open ? urls[open.storage_path] : undefined} onClose={() => setOpen(null)} onChanged={load} canShare={!!me.group} day={open ? dayOf(open) : 0} />
    </div>
  );
}

function PhotoDialog({ photo, url, onClose, onChanged, canShare, day }: { photo: Photo | null; url?: string; onClose: () => void; onChanged: () => void; canShare: boolean; day: number }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [caption, setCaption] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  if (!photo) return null;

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
            <Button variant="secondary" className="w-full" disabled={busy} onClick={() => sendImage(url, `80hard-day-${day}.jpg`, `Day ${day} of 80 HARD 💪`).catch((e) => toast(errorMessage(e), "error"))}>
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
