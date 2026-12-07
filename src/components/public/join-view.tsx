"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { getApi } from "@/lib/api";
import type { GroupPreview } from "@/lib/api/types";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { formatDate } from "@/lib/dates";
import { errorMessage } from "@/lib/utils";

const PENDING_INVITE = "lockin-pending-invite";

export function JoinView({ code }: { code: string }) {
  const router = useRouter();
  const [state, setState] = React.useState<"loading" | "missing" | "ready">("loading");
  const [group, setGroup] = React.useState<GroupPreview | null>(null);
  const [signedIn, setSignedIn] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const api = getApi();
    localStorage.setItem(PENDING_INVITE, code);
    Promise.all([api.previewGroup(code), api.getSession()])
      .then(([g, s]) => {
        setGroup(g);
        setSignedIn(!!s);
        setState(g ? "ready" : "missing");
      })
      .catch(() => setState("missing"));
  }, [code]);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const api = getApi();
      const me = await api.getMe();
      if (!me.settings.onboarded) return router.push(`/onboarding?code=${code}`);
      if (me.group?.id !== group?.id) await api.joinGroup(code);
      localStorage.removeItem(PENDING_INVITE);
      window.location.replace("/squad");
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="pt-safe relative mx-auto flex min-h-dvh max-w-sm flex-col px-6 py-10">
      <Link href="/" className="font-display text-3xl font-black">
        80<span className="text-volt">HARD</span>
      </Link>
      <div className="my-auto py-10 text-center">
        {state === "loading" && <Spinner className="mx-auto" />}
        {state === "missing" && (
          <>
            <h1 className="font-display text-4xl font-black italic">Invite not found</h1>
            <p className="mt-2 text-muted">The code {code} is invalid or was reset by the squad admin. Ask them for a new link.</p>
          </>
        )}
        {state === "ready" && group && (
          <div className="animate-rise">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-volt">You&apos;re invited</p>
            <Avatar name={group.name} src={group.avatar_url} size={96} className="mx-auto mt-6" />
            <h1 className="mt-5 font-display text-5xl font-black italic leading-none">{group.name}</h1>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-muted">
              <Users className="size-4" /> {group.member_count} {group.member_count === 1 ? "member" : "members"} · starts {formatDate(group.start_date, { month: "long", day: "numeric" })}
            </p>
            <p className="mt-6 text-muted">80 days. Two workouts a day. Clean eating, real reading, and a squad that won&apos;t let you quit.</p>
            {error && <p className="mt-4 text-sm text-danger">{error}</p>}
            <div className="mt-8 space-y-3">
              {signedIn ? (
                <Button size="lg" className="w-full" onClick={join} loading={busy}>
                  Join {group.name}
                </Button>
              ) : (
                <>
                  <Button asChild size="lg" className="w-full">
                    <Link href={`/signup?next=/onboarding`}>Create account & join</Link>
                  </Button>
                  <Button asChild size="lg" variant="secondary" className="w-full">
                    <Link href={`/login?next=/join/${code}`}>I have an account</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
