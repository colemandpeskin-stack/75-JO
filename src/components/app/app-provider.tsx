"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { getApi } from "@/lib/api";
import type { Api, MeBundle, Session } from "@/lib/api/types";
import { challengePhase, dayNumber, type Phase } from "@/lib/challenge";
import { detectTimeZone, todayInTz } from "@/lib/dates";
import { FullPageSpinner } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/utils";

export interface AppState {
  api: Api;
  session: Session;
  me: MeBundle;
  today: string;
  tz: string;
  phase: Phase;
  day: number;
  isAdmin: boolean;
  refresh: () => Promise<void>;
}

const Ctx = React.createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside <AppProvider>");
  return v;
}

function useToday(tz: string | undefined) {
  const [today, setToday] = React.useState(() => todayInTz(tz ?? "UTC"));
  React.useEffect(() => {
    if (!tz) return;
    const update = () => setToday(todayInTz(tz));
    update();
    const id = setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [tz]);
  return today;
}

/**
 * Loads the session + profile bundle. Redirects signed-out users to /login
 * and users who haven't finished onboarding to /onboarding.
 */
export function AppProvider({ children, requireOnboarded = true }: { children: React.ReactNode; requireOnboarded?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const apiRef = React.useRef<Api | null>(null);
  const [api, setApi] = React.useState<Api | null>(null);
  const [session, setSession] = React.useState<Session | null>(null);
  const [me, setMe] = React.useState<MeBundle | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const api = (apiRef.current ??= getApi());
    try {
      const s = await api.getSession();
      if (!s) {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      const bundle = await api.getMe();
      if (requireOnboarded && !bundle.settings.onboarded) {
        router.replace("/onboarding");
        return;
      }
      // keep "today" in the zone the phone is actually in (people travel / live in different zones)
      const deviceTz = detectTimeZone();
      if (bundle.settings.onboarded && deviceTz && deviceTz !== bundle.settings.timezone) {
        try {
          await api.updateSettings({ timezone: deviceTz });
          bundle.settings = { ...bundle.settings, timezone: deviceTz };
        } catch {
          /* keep the saved zone */
        }
      }
      setApi(api);
      setSession(s);
      setMe(bundle);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [router, pathname, requireOnboarded]);

  React.useEffect(() => {
    load();
    // load once on mount; pages call refresh() after mutations
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tz = me?.settings.timezone ?? "UTC";
  const today = useToday(me?.settings.timezone);

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="font-display text-2xl font-bold">Couldn&apos;t load your challenge</p>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <Button className="mt-6" onClick={() => load()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  if (!session || !me || !api) return <FullPageSpinner />;

  const start = me.challenge?.start_date ?? me.group?.start_date ?? today;
  const value: AppState = {
    api,
    session,
    me,
    today,
    tz,
    phase: me.home.group?.flex ? (today < start ? "upcoming" : "active") : challengePhase(start, today),
    day: dayNumber(start, today),
    isAdmin: !!me.group && me.group.admin_id === session.userId,
    refresh: load,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
