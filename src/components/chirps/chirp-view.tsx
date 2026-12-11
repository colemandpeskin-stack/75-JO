"use client";
import * as React from "react";
import Link from "next/link";
import { Bird, Send, Shuffle } from "lucide-react";
import { getApi } from "@/lib/api";
import type { ChirpPreview } from "@/lib/api/types";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Spinner } from "@/components/ui/misc";
import { fireConfetti } from "@/components/ui/motion";
import { relativeTime } from "@/lib/dates";
import { cn, errorMessage } from "@/lib/utils";

const NAME_KEY = "lockin-chirp-name";

const IDEAS = [
  "Day 9 is coming for you 💀",
  "A gallon of water a day and still can't hydrate a single thought",
  "I've seen you skip leg day for less",
  "Bet you're reading the same 10 pages every night",
  "Animal-based? You fold for a Crumbl cookie",
  "Two workouts a day and you still walk to class like that?",
  "Can't wait to see the 'starting over Monday' post",
  "Screen time report says otherwise",
];

export function ChirpView({ code }: { code: string }) {
  const [state, setState] = React.useState<"loading" | "missing" | "ready">("loading");
  const [group, setGroup] = React.useState<ChirpPreview | null>(null);
  const [name, setName] = React.useState("");
  const [body, setBody] = React.useState("");
  const [target, setTarget] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const g = await getApi().chirpPreview(code);
      setGroup(g);
      setState(g ? "ready" : "missing");
    } catch {
      setState("missing");
    }
  }, [code]);

  React.useEffect(() => {
    setName(localStorage.getItem(NAME_KEY) ?? "");
    load();
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await getApi().postChirp(code, name.trim(), body.trim(), target);
      localStorage.setItem(NAME_KEY, name.trim());
      setBody("");
      setSent(true);
      fireConfetti({ count: 80, origin: { x: 0.5, y: 0.7 } });
      setTimeout(() => setSent(false), 2500);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const targetName = target ? group?.members.find((m) => m.id === target)?.display_name : null;

  return (
    <div className="pt-safe relative mx-auto flex min-h-dvh max-w-md flex-col px-5 py-8">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(closest-side,rgba(255,107,26,0.18),transparent)]" />
      <Link href="/" className="relative font-display text-3xl font-black">
        75 <span className="text-volt">JO</span>
      </Link>

      {state === "loading" && <Spinner className="mx-auto my-auto" />}
      {state === "missing" && (
        <div className="my-auto text-center">
          <h1 className="font-display text-4xl font-black italic">Chirp link not found</h1>
          <p className="mt-2 text-muted">This link is invalid or the squad reset it. Ask them for a new one. They&apos;ll gladly send it.</p>
        </div>
      )}

      {state === "ready" && group && (
        <div className="relative animate-rise pt-8">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-flame">
            <Bird className="size-4" /> Chirp the squad
          </p>
          <h1 className="mt-2 font-display text-5xl font-black italic leading-none">{group.name}</h1>
          <p className="mt-3 text-muted">
            They&apos;re trying to go 75 days straight: two workouts a day, clean eating, a gallon of water, no excuses. You&apos;re not in it. Your job is to make
            sure they don&apos;t quit. Roast accordingly.
          </p>

          {!group.enabled ? (
            <p className="mt-8 rounded-2xl border border-line bg-surface px-4 py-4 text-center text-muted">This squad turned chirps off. Guess they couldn&apos;t take it.</p>
          ) : (
            <form onSubmit={send} className="mt-7 space-y-4 rounded-3xl border border-line bg-surface p-4">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Who are you chirping?</p>
                <div className="-mx-1 flex flex-wrap gap-1.5">
                  <Chip active={target === null} onClick={() => setTarget(null)}>
                    Whole squad
                  </Chip>
                  {group.members.map((m) => (
                    <Chip key={m.id} active={target === m.id} onClick={() => setTarget(m.id)}>
                      <Avatar name={m.display_name} src={m.avatar_url} size={20} />
                      {m.display_name.split(" ")[0]}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Your chirp</p>
                  <button
                    type="button"
                    onClick={() => setBody(IDEAS[Math.floor(Math.random() * IDEAS.length)]!)}
                    className="flex items-center gap-1 text-xs font-semibold text-flame"
                  >
                    <Shuffle className="size-3.5" /> Need an idea?
                  </button>
                </div>
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={280}
                  rows={3}
                  placeholder={targetName ? `Say something to ${targetName.split(" ")[0]}…` : "Say something to the squad…"}
                  aria-label="Your chirp"
                />
                <p className="mt-1 text-right text-[11px] text-dim">{body.length}/280</p>
              </div>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Your name (they'll see it)" aria-label="Your name" />
              {error && <p className="text-sm text-danger">{error}</p>}
              <Button type="submit" size="lg" loading={busy} disabled={!name.trim() || !body.trim()} className="w-full bg-flame text-black hover:bg-flame/90">
                <Send /> {sent ? "Chirped 🐦" : "Send chirp"}
              </Button>
              <p className="text-center text-[11px] text-dim">Keep it funny, not cruel. The squad can delete chirps.</p>
            </form>
          )}

          {group.chirps.length > 0 && (
            <div className="mt-8">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Recent chirps</p>
              <div className="space-y-2">
                {group.chirps.map((c) => (
                  <div key={c.id} className="rounded-2xl border border-line bg-surface px-4 py-3">
                    <p className="text-xs">
                      <span className="font-semibold">{c.author_name}</span>
                      <span className="text-muted"> → </span>
                      <span className="font-semibold text-flame">{c.target_name ?? "the squad"}</span>
                      <span className="text-dim"> · {relativeTime(c.created_at)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="mt-10 pb-6 text-center text-xs text-dim">
            Want in instead?{" "}
            <Link href="/" className="font-semibold text-fg">
              Start your own 75 JO
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "m-0.5 inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition",
        active ? "border-flame bg-flame text-black" : "border-line bg-surface-2 text-fg hover:border-flame/50",
      )}
    >
      {children}
    </button>
  );
}
