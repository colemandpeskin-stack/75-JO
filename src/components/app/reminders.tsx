"use client";
import * as React from "react";
import { hhmmInTz } from "@/lib/dates";
import { REMINDER_COPY, resolvePrefs, showLocalNotification, notificationsSupported } from "@/lib/notifications";
import type { ReminderKey } from "@/lib/api/types";
import { useApp } from "./app-provider";

/**
 * In-app reminder scheduler. Fires local notifications while the app is open
 * (or recently backgrounded). Server push via /api/push/dispatch covers the
 * app-closed case when VAPID keys are configured.
 */
export function ReminderScheduler() {
  const { me, api, tz, today, phase } = useApp();
  const prefs = me.settings.notification_prefs;

  React.useEffect(() => {
    if (!notificationsSupported() || phase !== "active") return;
    const check = async () => {
      if (Notification.permission !== "granted") return;
      const now = hhmmInTz(new Date(), tz);
      const resolved = resolvePrefs(prefs);
      for (const key of Object.keys(resolved) as ReminderKey[]) {
        const p = resolved[key];
        if (!p.on || key === "milestones") continue;
        const flag = `lockin-rem-${key}-${today}`;
        if (localStorage.getItem(flag)) continue;
        const [h, m] = p.time.split(":").map(Number);
        const [nh, nm] = now.split(":").map(Number);
        const diff = nh! * 60 + nm! - (h! * 60 + m!);
        if (diff < 0 || diff > 45) continue;
        if (key === "unfinished") {
          const log = await api.getLog(today).catch(() => null);
          if (log?.core_complete) continue;
        }
        localStorage.setItem(flag, "1");
        await showLocalNotification(REMINDER_COPY[key].title, REMINDER_COPY[key].body);
      }
    };
    check();
    const id = setInterval(check, 60000);
    return () => clearInterval(id);
  }, [prefs, tz, today, api, phase]);

  return null;
}
