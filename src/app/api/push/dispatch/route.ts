import { NextResponse, type NextRequest } from "next/server";
import * as webpush from "web-push";
import { getAdminSupabase } from "@/lib/supabase/server";
import { REMINDER_COPY, resolvePrefs } from "@/lib/reminders";
import { dateInTz, hhmmInTz } from "@/lib/dates";
import type { NotificationPrefs, ReminderKey } from "@/lib/api/types";

export const dynamic = "force-dynamic";

/**
 * Sends due reminders + recent social notifications as Web Push.
 * Call hourly (Supabase pg_cron, Vercel Cron or any scheduler) with
 *   Authorization: Bearer $CRON_SECRET
 */
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return NextResponse.json({ error: "VAPID keys not configured" }, { status: 500 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", pub, priv);

  const db = getAdminSupabase();
  const { data: subs, error } = await db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const byUser = new Map<string, typeof subs>();
  for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  const userIds = [...byUser.keys()];
  if (!userIds.length) return NextResponse.json({ sent: 0 });

  const { data: settings } = await db.from("user_settings").select("user_id, timezone, notification_prefs").in("user_id", userIds);
  const since = new Date(Date.now() - 2 * 3600000).toISOString();
  const { data: pending } = await db
    .from("notifications")
    .select("id, user_id, title, body, link")
    .eq("pushed", false)
    .gte("created_at", since)
    .in("user_id", userIds);

  let sent = 0;
  const dead: string[] = [];
  const send = async (userId: string, payload: { title: string; body: string; url: string }) => {
    for (const s of byUser.get(userId) ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.id);
      }
    }
  };

  const now = new Date();
  for (const st of settings ?? []) {
    const prefs = (st.notification_prefs ?? {}) as NotificationPrefs & { last_sent?: Record<string, string> };
    const resolved = resolvePrefs(prefs);
    const today = dateInTz(now, st.timezone);
    const [nh, nm] = hhmmInTz(now, st.timezone).split(":").map(Number);
    const nowMin = nh! * 60 + nm!;
    const lastSent = { ...(prefs.last_sent ?? {}) };
    let changed = false;

    for (const key of Object.keys(resolved) as ReminderKey[]) {
      const p = resolved[key];
      if (!p.on || key === "milestones" || lastSent[key] === today) continue;
      const [h, m] = p.time.split(":").map(Number);
      const diff = nowMin - (h! * 60 + m!);
      if (diff < 0 || diff >= 60) continue;
      if (key === "unfinished") {
        const { data: log } = await db.from("daily_logs").select("core_complete").eq("user_id", st.user_id).eq("log_date", today).maybeSingle();
        if (log?.core_complete) continue;
      }
      await send(st.user_id, { ...REMINDER_COPY[key], url: "/today" });
      lastSent[key] = today;
      changed = true;
    }
    if (changed) await db.from("user_settings").update({ notification_prefs: { ...prefs, last_sent: lastSent } }).eq("user_id", st.user_id);

    if (resolved.milestones.on) {
      for (const n of (pending ?? []).filter((x) => x.user_id === st.user_id)) {
        await send(st.user_id, { title: n.title, body: n.body, url: n.link ?? "/feed" });
      }
    }
  }

  if (pending?.length) await db.from("notifications").update({ pushed: true }).in("id", pending.map((n) => n.id));
  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
  return NextResponse.json({ sent, removed: dead.length });
}

export const GET = handle;
export const POST = handle;
