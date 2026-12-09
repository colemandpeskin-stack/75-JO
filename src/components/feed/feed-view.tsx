"use client";
import * as React from "react";
import Link from "next/link";
import { Award, Dumbbell, Flame, ImagePlus, MessageCircle, Megaphone, PartyPopper, Send, Sun, Trash2, Trophy, Utensils, X, Camera } from "lucide-react";
import { haptic } from "@/components/ui/motion";
import { useApp } from "@/components/app/app-provider";
import { Card, Eyebrow } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Empty, FullPageSpinner, Segmented, Spinner } from "@/components/ui/misc";
import { ChirpsPanel } from "@/components/chirps/chirps";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { compressImage } from "@/lib/image";
import { useDraft } from "@/lib/use-draft";
import { BADGES } from "@/lib/badges";
import { Medal } from "@/components/badges/awards";
import { relativeTime } from "@/lib/dates";
import { REACTIONS, type Comment, type Post, type PostKind, type Reaction } from "@/lib/api/types";
import { cn, errorMessage } from "@/lib/utils";
import { ExerciseList } from "@/components/today/exercises";
import type { Exercise, WorkoutType } from "@/lib/api/types";
import { isCardio, isLift } from "@/lib/challenge";

const KINDS: { value: PostKind; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "text", label: "Update", icon: Megaphone },
  { value: "workout", label: "Workout", icon: Dumbbell },
  { value: "meal", label: "Meal", icon: Utensils },
  { value: "achievement", label: "PR", icon: Trophy },
  { value: "milestone", label: "Milestone", icon: Award },
  { value: "motivation", label: "Hype", icon: Flame },
];

const KIND_BADGE: Partial<Record<PostKind, { label: string; icon: React.ComponentType<{ className?: string }>; cls: string }>> = {
  workout: { label: "Workout", icon: Dumbbell, cls: "text-volt" },
  day_complete: { label: "Day complete", icon: PartyPopper, cls: "text-volt" },
  achievement: { label: "Achievement", icon: Trophy, cls: "text-flame" },
  meal: { label: "Meal", icon: Utensils, cls: "text-fg" },
  milestone: { label: "Milestone", icon: Award, cls: "text-flame" },
  motivation: { label: "Motivation", icon: Flame, cls: "text-flame" },
  photo: { label: "Progress", icon: Camera, cls: "text-rush" },
};

const PAGE = 30;

export function FeedView() {
  const { api, me } = useApp();
  const toast = useToast();
  const [posts, setPosts] = React.useState<Post[] | null>(null);
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [tab, setTab] = React.useState<"squad" | "chirps">(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "chirps" ? "chirps" : "squad",
  );

  const [hasMore, setHasMore] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const addUrls = React.useCallback(
    async (list: Post[]) => {
      const media = list.map((p) => p.media_path).filter((x): x is string => !!x);
      const photos = list.map((p) => p.photo_path).filter((x): x is string => !!x);
      const [a, b] = await Promise.all([
        media.length ? api.mediaUrls(media).catch(() => ({})) : {},
        photos.length ? api.photoUrls(photos).catch(() => ({})) : {},
      ]);
      setUrls((u) => ({ ...u, ...a, ...b }));
    },
    [api],
  );

  /** Fetches the newest page and merges it in, keeping any older pages already loaded. */
  const load = React.useCallback(
    async (quiet = false) => {
      if (!me.group) return setPosts([]);
      try {
        const fresh = await api.getFeed(me.group.id, null, PAGE);
        const oldest = fresh[fresh.length - 1]?.created_at;
        setPosts((prev) => {
          if (!prev || fresh.length < PAGE) {
            setHasMore(fresh.length === PAGE);
            return fresh;
          }
          return [...fresh, ...prev.filter((p) => oldest && p.created_at < oldest)];
        });
        setHasMore((h) => h || fresh.length === PAGE);
        await addUrls(fresh);
      } catch (e) {
        if (!quiet) toast(errorMessage(e), "error");
        setPosts((p) => p ?? []);
      }
    },
    [api, me.group, toast, addUrls],
  );

  async function loadOlder() {
    if (!me.group || !posts?.length || loadingMore) return;
    setLoadingMore(true);
    try {
      const older = await api.getFeed(me.group.id, posts[posts.length - 1]!.created_at, PAGE);
      setPosts((prev) => {
        const ids = new Set((prev ?? []).map((p) => p.id));
        return [...(prev ?? []), ...older.filter((p) => !ids.has(p.id))];
      });
      setHasMore(older.length === PAGE);
      await addUrls(older);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setLoadingMore(false);
    }
  }

  React.useEffect(() => {
    load();
  }, [load]);

  // keep the feed current: refresh when you come back to the app and every 20s while it's open
  React.useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && load(true);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const id = setInterval(refresh, 20000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      clearInterval(id);
    };
  }, [load]);

  if (!me.group)
    return (
      <Empty
        title="Join a squad to see the feed"
        body="The feed is private to your group."
        action={
          <Button asChild>
            <Link href="/squad">Find your squad</Link>
          </Button>
        }
      />
    );
  if (!posts) return <FullPageSpinner />;

  return (
    <div className="space-y-4 stagger">
      <header>
        <Eyebrow>{me.group.name}</Eyebrow>
        <h1 className="font-display text-5xl font-black italic">Feed</h1>
      </header>
      <Segmented
        value={tab}
        onChange={(v) => {
          setTab(v);
          window.history.replaceState(null, "", v === "chirps" ? "/feed?tab=chirps" : "/feed");
        }}
        options={[
          { value: "squad", label: "Squad" },
          { value: "chirps", label: "🐦 Chirps" },
        ]}
      />
      {tab === "chirps" ? (
        <ChirpsPanel />
      ) : (
        <>
      <Composer onPosted={load} />
      {posts.length === 0 ? (
        <Empty icon={<Sun className="size-7" />} title="Quiet in here" body="Be the first to post. Share a workout, a meal, or hype up your squad." />
      ) : (
        <>
          {posts.map((p) => (
            <PostCard key={p.id} post={p} urls={urls} onChange={load} onDeleted={() => setPosts((list) => list?.filter((x) => x.id !== p.id) ?? null)} />
          ))}
          {hasMore ? (
            <Button variant="secondary" className="w-full" loading={loadingMore} onClick={loadOlder}>
              Load older posts
            </Button>
          ) : (
            posts.length > 3 && <p className="text-center text-xs text-dim">That&apos;s everything. You&apos;re all caught up from day one.</p>
          )}
        </>
      )}
      <p className="pb-4 text-center text-xs text-dim">Nothing is posted automatically. Journals, weight and photos stay private unless you share them.</p>
        </>
      )}
    </div>
  );
}

function Composer({ onPosted }: { onPosted: () => void | Promise<void> }) {
  const { api, me } = useApp();
  const toast = useToast();
  const [kind, setKind] = React.useState<PostKind>("text");
  const [body, setBody, clearBody] = useDraft(`post:${me.group?.id ?? "none"}`);
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!file) return setPreview(null);
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  async function post() {
    if ((!body.trim() && !file) || busy) return;
    if (!me.group) return toast("Join a squad first", "error");
    setBusy(true);
    try {
      let media_path: string | null = null;
      if (file) {
        try {
          media_path = await api.uploadMedia(await compressImage(file, 1400));
        } catch (e) {
          throw new Error(`Couldn't upload that photo: ${errorMessage(e)}`);
        }
      }
      await api.createPost({ group_id: me.group.id, kind, body: body.trim().slice(0, 1000), media_path });
      clearBody();
      setFile(null);
      setKind("text");
      haptic(15);
      toast("Posted to the squad 🔥");
      await onPosted();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4">
      <div className="flex gap-3">
        <Avatar name={me.profile.display_name} src={me.profile.avatar_url} size={40} />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} placeholder="Share a win, a meal, or some hype…" className="min-h-20 border-0 bg-transparent px-0 py-2 focus:ring-0" />
      </div>
      {preview && (
        <div className="relative mt-2 overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Attachment preview" className="max-h-64 w-full object-cover" />
          <button onClick={() => setFile(null)} className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5" aria-label="Remove image">
            <X className="size-4" />
          </button>
        </div>
      )}
      <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4">
        {KINDS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setKind(value)}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold", kind === value ? "border-volt bg-volt/10 text-volt" : "border-line text-muted")}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted hover:text-fg">
          <ImagePlus className="size-5" /> Photo
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
        </label>
        <Button size="sm" onClick={post} loading={busy} disabled={!body.trim() && !file}>
          <Send /> Post
        </Button>
      </div>
    </Card>
  );
}

function PostCard({ post, urls, onChange, onDeleted }: { post: Post; urls: Record<string, string>; onChange: () => void; onDeleted: () => void }) {
  const { api, session, isAdmin } = useApp();
  const toast = useToast();
  const [reactions, setReactions] = React.useState(post.reactions);
  const [showComments, setShowComments] = React.useState(false);
  const [count, setCount] = React.useState(post.comment_count);
  React.useEffect(() => setReactions(post.reactions), [post.reactions]);

  const badge = KIND_BADGE[post.kind];
  const img = post.photo_path ? urls[post.photo_path] : post.media_path ? urls[post.media_path] : null;
  const mine = post.user_id === session.userId;

  async function toggle(emoji: Reaction) {
    const on = !reactions.some((r) => r.emoji === emoji && r.user_id === session.userId);
    setReactions((rs) => (on ? [...rs, { emoji, user_id: session.userId }] : rs.filter((r) => !(r.emoji === emoji && r.user_id === session.userId))));
    try {
      await api.setReaction(post.id, emoji, on);
    } catch (e) {
      toast(errorMessage(e), "error");
      setReactions(post.reactions);
    }
  }

  async function remove() {
    if (!confirm("Delete this post?")) return;
    try {
      await api.deletePost(post.id);
      onDeleted();
      onChange();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Card className="p-0 animate-rise">
      <div className="flex items-center gap-3 p-4 pb-3">
        <Avatar name={post.author.display_name} src={post.author.avatar_url} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{post.author.display_name ?? post.author.username}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            {badge && (
              <span className={cn("flex items-center gap-1 font-semibold", badge.cls)}>
                <badge.icon className="size-3" />
                {badge.label} ·
              </span>
            )}
            {relativeTime(post.created_at)}
          </p>
        </div>
        {(mine || isAdmin) && (
          <button onClick={remove} className="p-2 text-dim hover:text-danger" aria-label="Delete post">
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {post.kind === "day_complete" && (
        <div className="mx-4 mb-3 rounded-2xl bg-gradient-to-br from-[#0d2a1a] to-surface-2 p-5">
          <p className="font-display text-4xl font-black italic text-volt">DAY {String(post.meta.day ?? "")}</p>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Locked in</p>
        </div>
      )}
      {typeof post.meta.badge === "string" && BADGES.some((b) => b.id === post.meta.badge) && (
        <div className="mx-4 mb-3 flex items-center gap-4 rounded-2xl bg-gradient-to-br from-[#2a2205] to-surface-2 p-4">
          <Medal r={{ def: BADGES.find((b) => b.id === post.meta.badge)!, earned: true, value: 1, progress: 1 }} size={56} />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ffd166]">Badge unlocked</p>
            <p className="font-display text-2xl font-black italic">{BADGES.find((b) => b.id === post.meta.badge)!.name}</p>
          </div>
        </div>
      )}
      {post.meta.crown === true && (
        <div className="mx-4 mb-3 flex items-center gap-4 rounded-2xl bg-gradient-to-br from-[#2a2205] to-surface-2 p-4">
          <span className="text-5xl animate-crown">👑</span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ffd166]">Today&apos;s crown</p>
            <p className="font-display text-2xl font-black italic">First to finish</p>
          </div>
        </div>
      )}
      {post.body && <p className="whitespace-pre-wrap px-4 pb-3 text-[15px] leading-relaxed">{post.body}</p>}
      {post.kind === "workout" && typeof post.meta.duration === "number" && (
        <div className="mx-4 mb-3 flex gap-2 text-xs">
          <span className="rounded-full bg-surface-2 px-3 py-1 font-semibold capitalize">{String(post.meta.type)}</span>
          <span className="rounded-full bg-surface-2 px-3 py-1 font-semibold">{post.meta.duration} min</span>
          {isLift(post.meta.type as WorkoutType) && <span className="rounded-full bg-volt/15 px-3 py-1 font-semibold text-volt">Lift</span>}
          {isCardio(post.meta.type as WorkoutType) && post.meta.type !== "cardio" && <span className="rounded-full bg-flame/15 px-3 py-1 font-semibold text-flame">Cardio</span>}
        </div>
      )}
      {post.kind === "workout" && Array.isArray(post.meta.exercises) && post.meta.exercises.length > 0 && (
        <div className="mx-4 mb-3 rounded-2xl bg-surface-2 p-3">
          <ExerciseList list={post.meta.exercises as Exercise[]} className="space-y-1.5" />
        </div>
      )}
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="max-h-[480px] w-full object-cover" loading="lazy" />
      )}
      <div className="flex items-center gap-1.5 px-3 py-3">
        {REACTIONS.map((e) => {
          const n = reactions.filter((r) => r.emoji === e).length;
          const on = reactions.some((r) => r.emoji === e && r.user_id === session.userId);
          return (
            <button
              key={e}
              onClick={() => toggle(e)}
              aria-pressed={on}
              aria-label={`React ${e}`}
              className={cn("flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm transition duration-200 active:scale-75", on ? "border-volt/50 bg-volt/10 shadow-[0_0_12px_rgba(44,245,139,0.25)]" : "border-line", !n && !on && "opacity-60")}
            >
              <span key={on ? "on" : "off"} className={cn("inline-block", on && "animate-check")}>
                {e}
              </span>
              {n > 0 && <span className="text-xs font-semibold tabular">{n}</span>}
            </button>
          );
        })}
        <button onClick={() => setShowComments((s) => !s)} className="ml-auto flex items-center gap-1.5 px-2 text-sm text-muted hover:text-fg">
          <MessageCircle className="size-4" /> {count}
        </button>
      </div>
      {showComments && <Comments postId={post.id} onCount={setCount} />}
    </Card>
  );
}

function Comments({ postId, onCount }: { postId: string; onCount: (n: number) => void }) {
  const { api, session } = useApp();
  const toast = useToast();
  const [list, setList] = React.useState<Comment[] | null>(null);
  const [body, setBody, clearBody] = useDraft(`comment:${postId}`);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    const c = await api.getComments(postId);
    setList(c);
    onCount(c.length);
  }, [api, postId, onCount]);
  React.useEffect(() => {
    load().catch(() => setList([]));
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await api.addComment(postId, body);
      clearBody();
      await load();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-line px-4 py-3">
      {!list ? (
        <Spinner />
      ) : (
        <ul className="space-y-3">
          {list.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <Avatar name={c.author.display_name} src={c.author.avatar_url} size={28} />
              <div className="min-w-0 flex-1 rounded-2xl bg-surface-2 px-3 py-2">
                <p className="text-xs font-semibold">
                  {c.author.display_name} <span className="font-normal text-dim">· {relativeTime(c.created_at)}</span>
                </p>
                <p className="text-sm">{c.body}</p>
              </div>
              {c.user_id === session.userId && (
                <button
                  onClick={() => api.deleteComment(c.id).then(load).catch((err) => toast(errorMessage(err), "error"))}
                  className="self-center p-1 text-dim hover:text-danger"
                  aria-label="Delete comment"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          placeholder="Encourage them…"
          className="h-10 flex-1 rounded-full border border-line bg-surface-2 px-4 text-[16px] outline-none focus:border-volt/50"
        />
        <Button type="submit" size="icon" loading={busy} aria-label="Send comment">
          {!busy && <Send />}
        </Button>
      </form>
    </div>
  );
}
