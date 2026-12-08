"use client";
import * as React from "react";
import { Bird, Check, Copy, Share2, Trash2 } from "lucide-react";
import { useApp } from "@/components/app/app-provider";
import { Card, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Empty, Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { relativeTime } from "@/lib/dates";
import type { Chirp, Member } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function chirpUrl(code: string) {
  return typeof window !== "undefined" ? `${window.location.origin}/chirp/${code}` : `/chirp/${code}`;
}

async function shareChirpLink(groupName: string, code: string, toast: ReturnType<typeof useToast>) {
  const url = chirpUrl(code);
  const data = {
    title: `Chirp ${groupName}`,
    text: `We're doing 75 JO — 80 days, no days off. Think we'll fold? Chirp us here 👇`,
    url,
  };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return;
    } catch {
      /* cancelled */
    }
  }
  await navigator.clipboard.writeText(url);
  toast("Chirp link copied");
}

/** Card for the Squad tab: send the chirp link to friends who aren't doing the challenge. */
export function ChirpLinkCard() {
  const { me } = useApp();
  const toast = useToast();
  const [copied, setCopied] = React.useState(false);
  const g = me.group;
  if (!g) return null;

  return (
    <Card className="bg-gradient-to-br from-[#1f140c] to-surface">
      <SectionTitle action={<Bird className="size-5 text-flame" />}>Get chirped</SectionTitle>
      <p className="-mt-1 mb-3 text-sm text-muted">
        Send this to friends who <span className="text-fg">aren&apos;t</span> doing the challenge. No account needed. They can roast the squad, and you&apos;ll see it in the
        Chirps tab.
      </p>
      {g.chirps_enabled ? (
        <>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(chirpUrl(g.chirp_code));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-flame/40 px-4 py-3 text-left"
            aria-label="Copy chirp link"
          >
            <span className="truncate text-sm text-flame">{chirpUrl(g.chirp_code).replace(/^https?:\/\//, "")}</span>
            {copied ? <Check className="size-5 shrink-0 text-flame" /> : <Copy className="size-5 shrink-0 text-muted" />}
          </button>
          <Button className="mt-3 w-full bg-flame text-black hover:bg-flame/90" onClick={() => shareChirpLink(g.name, g.chirp_code, toast)}>
            <Share2 /> Share chirp link
          </Button>
          <p className="mt-2 text-center text-xs text-dim">This link can&apos;t be used to join the squad.</p>
        </>
      ) : (
        <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">Chirps are turned off. The squad admin can turn them back on in squad settings.</p>
      )}
    </Card>
  );
}

/** The Chirps tab in the feed. */
export function ChirpsPanel() {
  const { api, me, session, isAdmin } = useApp();
  const toast = useToast();
  const [chirps, setChirps] = React.useState<Chirp[] | null>(null);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const g = me.group;

  async function loadOlder() {
    if (!g || !chirps?.length) return;
    setLoadingMore(true);
    try {
      const older = await api.getChirps(g.id, chirps[chirps.length - 1]!.created_at, 50);
      setChirps((list) => [...(list ?? []), ...older]);
      setHasMore(older.length === 50);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setLoadingMore(false);
    }
  }

  const load = React.useCallback(async () => {
    if (!g) return;
    try {
      const [c, m] = await Promise.all([api.getChirps(g.id), api.getMembers(g.id)]);
      setChirps(c);
      setHasMore(c.length === 50);
      setMembers(m);
    } catch (e) {
      toast(errorMessage(e), "error");
      setChirps([]);
    }
  }, [api, g, toast]);
  React.useEffect(() => {
    load();
  }, [load]);

  if (!g) return null;
  if (!chirps) return <div className="grid h-40 place-items-center"><Spinner /></div>;

  const byId = new Map(members.map((m) => [m.user_id, m.profile]));

  async function remove(id: string) {
    if (!confirm("Delete this chirp?")) return;
    try {
      await api.deleteChirp(id);
      setChirps((list) => list?.filter((c) => c.id !== id) ?? null);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div className="space-y-3">
      <ChirpLinkCard />
      {chirps.length === 0 ? (
        <Empty icon={<Bird className="size-7" />} title="No chirps yet" body="Nobody's roasting you… yet. Share the chirp link with your friends who think you'll fold." />
      ) : (
        chirps.map((c) => {
          const target = c.target_id ? byId.get(c.target_id) : null;
          const mine = c.target_id === session.userId;
          return (
            <Card key={c.id} className={mine ? "border-flame/40" : undefined}>
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-flame/15 text-flame">
                  <Bird className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    <span className="font-semibold">{c.author_name}</span>
                    <span className="text-muted"> → </span>
                    {target ? (
                      <span className="inline-flex items-center gap-1 align-middle font-semibold text-flame">
                        <Avatar name={target.display_name} src={target.avatar_url} size={18} />
                        {mine ? "you" : target.display_name}
                      </span>
                    ) : (
                      <span className="font-semibold text-flame">the squad</span>
                    )}
                    <span className="text-dim"> · {relativeTime(c.created_at)}</span>
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-snug">{c.body}</p>
                </div>
                {(isAdmin || mine) && (
                  <button onClick={() => remove(c.id)} className="grid size-8 shrink-0 place-items-center rounded-full text-dim hover:text-danger" aria-label="Delete chirp">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            </Card>
          );
        })
      )}
      {hasMore && (
        <Button variant="secondary" className="w-full" loading={loadingMore} onClick={loadOlder}>
          Load older chirps
        </Button>
      )}
      <p className="pb-4 text-center text-xs text-dim">Chirps come from people outside the squad. {isAdmin ? "You can delete any chirp, or turn chirps off in squad settings." : "You can delete chirps aimed at you."}</p>
    </div>
  );
}
