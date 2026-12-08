"use client";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { getBrowserSupabase } from "../supabase/client";
import { uid as newId } from "../utils";
import type {
  Api,
  AppNotification,
  Challenge,
  Chirp,
  ChirpPreview,
  Split,
  Comment,
  DailyLog,
  DayStat,
  Group,
  Journal,
  Member,
  NutritionEntry,
  Photo,
  Post,
  Profile,
  Reaction,
  RushPass,
  Settings,
  Task,
  Workout,
} from "./types";

type Res<T> = { data: T | null; error: PostgrestError | null };

/** Turns "the database is behind the app" errors into something a person can act on. */
function friendly(message: string) {
  if (/schema cache|does not exist|violates check constraint "(workouts_type_check|daily_logs_study_min_check)"/i.test(message))
    return `The database needs its latest update (run the newest SQL in Supabase). Details: ${message}`;
  return message;
}

function must<T>(res: Res<T>): T {
  if (res.error) throw new Error(friendly(res.error.message));
  return res.data as T;
}

const PROFILE_COLS = "id, username, display_name, avatar_url, is_demo";

type UrlCache = Map<string, { url: string; exp: number }>;

async function signedUrls(sb: SupabaseClient, bucket: string, paths: string[], cache: UrlCache) {
  const now = Date.now();
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const p of new Set(paths.filter(Boolean))) {
    const hit = cache.get(`${bucket}/${p}`);
    if (hit && hit.exp > now) out[p] = hit.url;
    else missing.push(p);
  }
  if (missing.length) {
    const { data, error } = await sb.storage.from(bucket).createSignedUrls(missing, 3600);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      if (row.signedUrl && row.path) {
        out[row.path] = row.signedUrl;
        cache.set(`${bucket}/${row.path}`, { url: row.signedUrl, exp: now + 50 * 60000 });
      }
    }
  }
  return out;
}

export function createSupabaseApi(): Api {
  const sb = getBrowserSupabase();
  const cache: UrlCache = new Map();

  async function me(): Promise<string> {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error("You're signed out. Please sign in again.");
    return id;
  }

  async function upload(bucket: string, path: string, file: Blob) {
    const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
    if (error) throw new Error(error.message);
  }

  return {
    mode: "live",

    async getSession() {
      const { data } = await sb.auth.getSession();
      const u = data.session?.user;
      return u ? { userId: u.id, email: u.email ?? null } : null;
    },
    async signUp(email, password, displayName) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        },
      });
      if (error) throw new Error(error.message);
      return { needsConfirmation: !data.session };
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
    },
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/me`,
      });
      if (error) throw new Error(error.message);
    },
    async signOut() {
      await sb.auth.signOut();
      cache.clear();
    },

    async getMe() {
      const id = await me();
      const [profile, settings, challenge] = await Promise.all([
        sb.from("profiles").select(PROFILE_COLS).eq("id", id).single().then((r) => must<Profile>(r)),
        sb.from("user_settings").select("*").eq("user_id", id).single().then((r) => must<Settings>(r)),
        sb.from("challenges").select("*").eq("user_id", id).maybeSingle().then((r) => must<Challenge | null>(r)),
      ]);
      const gid = settings.active_group_id ?? challenge?.group_id ?? null;
      let group: Group | null = null;
      let tasks: Task[] = [];
      if (gid) {
        group = must<Group | null>(await sb.from("groups").select("*").eq("id", gid).maybeSingle());
        if (group) tasks = must<Task[]>(await sb.from("tasks").select("*").eq("group_id", gid).order("sort").order("created_at"));
      }
      return { profile, settings: { ...settings, notification_prefs: settings.notification_prefs ?? {} }, challenge, group, tasks };
    },
    async updateProfile(patch) {
      const id = await me();
      const clean = { ...patch };
      if (clean.username) clean.username = clean.username.toLowerCase();
      const res = await sb.from("profiles").update(clean).eq("id", id);
      if (res.error?.code === "23505") throw new Error("That username is taken");
      must(res);
    },
    async usernameAvailable(name) {
      return must<boolean>(await sb.rpc("username_available", { name }));
    },
    async updateSettings(patch) {
      const id = await me();
      must(await sb.from("user_settings").update(patch).eq("user_id", id));
    },
    async updateChallengeStart(date) {
      const id = await me();
      must(await sb.from("challenges").update({ start_date: date }).eq("user_id", id));
    },
    async uploadAvatar(file) {
      const id = await me();
      const path = `${id}/avatar-${Date.now()}.jpg`;
      await upload("avatars", path, file);
      return sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    },

    async createGroup(input) {
      return must<Group>(
        await sb.rpc("create_group", {
          p_name: input.name,
          p_start: input.start_date,
          p_rush_dates: input.rush_dates ?? [],
          p_disabled: input.disabled_tasks ?? [],
          p_my_start: input.my_start ?? null,
        }),
      );
    },
    async previewGroup(code) {
      const rows = must<{ id: string; name: string; avatar_url: string | null; start_date: string; member_count: number }[]>(
        await sb.rpc("preview_group", { p_code: code }),
      );
      const r = rows?.[0];
      return r ? { ...r, member_count: Number(r.member_count) } : null;
    },
    async joinGroup(code, myStart) {
      return must<string>(await sb.rpc("join_group", { p_code: code, p_my_start: myStart ?? null }));
    },
    async updateGroup(id, patch) {
      must(await sb.from("groups").update(patch).eq("id", id));
    },
    async uploadGroupAvatar(groupId, file) {
      const id = await me();
      const path = `${id}/group-${groupId}-${Date.now()}.jpg`;
      await upload("avatars", path, file);
      return sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    },
    async regenerateInvite(groupId) {
      return must<string>(await sb.rpc("regenerate_invite", { gid: groupId }));
    },
    async getMembers(groupId) {
      const [rows, starts] = await Promise.all([
        sb
          .from("group_members")
          .select(`user_id, role, joined_at, profile:profiles(${PROFILE_COLS})`)
          .eq("group_id", groupId)
          .order("joined_at")
          .then((r) => must<{ user_id: string; role: "admin" | "member"; joined_at: string; profile: Profile | Profile[] }[]>(r)),
        sb
          .from("challenges")
          .select("user_id, start_date")
          .eq("group_id", groupId)
          .then((r) => must<{ user_id: string; start_date: string }[]>(r)),
      ]);
      const startMap = new Map(starts.map((s) => [s.user_id, s.start_date]));
      return rows.map(
        (r): Member => ({
          user_id: r.user_id,
          role: r.role,
          joined_at: r.joined_at,
          profile: Array.isArray(r.profile) ? r.profile[0]! : r.profile,
          start_date: startMap.get(r.user_id) ?? null,
        }),
      );
    },
    async removeMember(groupId, userId) {
      must(await sb.rpc("remove_member", { gid: groupId, member: userId }));
    },
    async transferAdmin(groupId, userId) {
      const id = await me();
      must(await sb.from("group_members").update({ role: "admin" }).eq("group_id", groupId).eq("user_id", userId));
      must(await sb.from("group_members").update({ role: "member" }).eq("group_id", groupId).eq("user_id", id));
      must(await sb.from("groups").update({ admin_id: userId }).eq("id", groupId));
    },
    async leaveGroup(groupId) {
      must(await sb.rpc("leave_group", { gid: groupId }));
    },
    async addTask(groupId, label) {
      must(await sb.from("tasks").insert({ group_id: groupId, label }));
    },
    async deleteTask(id) {
      must(await sb.from("tasks").delete().eq("id", id));
    },
    async groupDayStats(groupId) {
      const rows = must<DayStat[]>(await sb.rpc("group_day_stats", { gid: groupId }));
      return rows.map((r) => ({ ...r, completion: Number(r.completion) }));
    },

    async getLog(date) {
      const id = await me();
      return must<DailyLog | null>(await sb.from("daily_logs").select("*").eq("user_id", id).eq("log_date", date).maybeSingle());
    },
    async getLogs(from, to) {
      const id = await me();
      const rows = must<DailyLog[]>(
        await sb.from("daily_logs").select("*").eq("user_id", id).gte("log_date", from).lte("log_date", to).order("log_date"),
      );
      return rows.map((r) => ({ ...r, completion: Number(r.completion), sleep_hours: r.sleep_hours == null ? null : Number(r.sleep_hours), weight: r.weight == null ? null : Number(r.weight) }));
    },
    async saveLog(date, patch) {
      const id = await me();
      const row = must<DailyLog>(
        await sb
          .from("daily_logs")
          .upsert({ user_id: id, log_date: date, ...patch }, { onConflict: "user_id,log_date" })
          .select("*")
          .single(),
      );
      return { ...row, completion: Number(row.completion) };
    },
    async getWorkouts(from, to) {
      const id = await me();
      return must<Workout[]>(
        await sb.from("workouts").select("*").eq("user_id", id).gte("log_date", from).lte("log_date", to).order("started_at"),
      );
    },
    async addWorkout(input) {
      const id = await me();
      const res = await sb.from("workouts").insert({ ...input, user_id: id }).select("*").single();
      // Databases that haven't run migration 0004 don't know the "cardio" type yet.
      // Save it as "other" (which also counts as cardio) instead of failing.
      if (res.error && /workouts_type_check/.test(res.error.message) && input.type === "cardio") {
        const notes = input.notes ? `Cardio · ${input.notes}` : "Cardio";
        return must<Workout>(await sb.from("workouts").insert({ ...input, type: "other", notes, user_id: id }).select("*").single());
      }
      return must<Workout>(res);
    },
    async deleteWorkout(id) {
      must(await sb.from("workouts").delete().eq("id", id));
    },
    async getNutrition(date) {
      const id = await me();
      return must<NutritionEntry[]>(
        await sb.from("nutrition_logs").select("id, log_date, label, protein_g, created_at").eq("user_id", id).eq("log_date", date).order("created_at"),
      );
    },
    async addNutrition(date, label, protein) {
      const id = await me();
      must(await sb.from("nutrition_logs").insert({ user_id: id, log_date: date, label, protein_g: protein }));
    },
    async deleteNutrition(id) {
      must(await sb.from("nutrition_logs").delete().eq("id", id));
    },
    async getJournal(date) {
      const id = await me();
      return must<Journal | null>(
        await sb.from("journals").select("log_date, prompts, body, discipline").eq("user_id", id).eq("log_date", date).maybeSingle(),
      );
    },
    async saveJournal(entry) {
      const id = await me();
      must(await sb.from("journals").upsert({ user_id: id, ...entry }, { onConflict: "user_id,log_date" }));
    },

    async listPhotos() {
      const id = await me();
      return must<Photo[]>(await sb.from("photos").select("*").eq("user_id", id).order("log_date").order("created_at"));
    },
    async uploadPhoto(date, file) {
      const id = await me();
      const path = `${id}/${date}-${newId()}.jpg`;
      await upload("progress-photos", path, file);
      const res = await sb.from("photos").insert({ user_id: id, log_date: date, storage_path: path }).select("*").single();
      if (res.error) {
        await sb.storage.from("progress-photos").remove([path]);
        throw new Error(res.error.message);
      }
      return res.data as Photo;
    },
    async deletePhoto(photo) {
      must(await sb.from("photos").delete().eq("id", photo.id));
      await sb.storage.from("progress-photos").remove([photo.storage_path]);
    },
    async setPhotoShared(id, shared) {
      must(await sb.from("photos").update({ shared }).eq("id", id));
    },
    photoUrls(paths) {
      return signedUrls(sb, "progress-photos", paths, cache);
    },
    async uploadMedia(file) {
      const id = await me();
      const path = `${id}/${newId()}.jpg`;
      await upload("feed-media", path, file);
      return path;
    },
    mediaUrls(paths) {
      return signedUrls(sb, "feed-media", paths, cache);
    },

    async getRushPasses() {
      const id = await me();
      return must<RushPass[]>(await sb.from("rush_passes").select("id, rush_date, used_at").eq("user_id", id).order("rush_date"));
    },
    async useRushPass(date) {
      must(await sb.rpc("use_rush_pass", { p_date: date }));
    },

    async getFeed(groupId, before, limit = 30) {
      type Row = Omit<Post, "author" | "photo_path" | "comment_count"> & {
        photo_id: string | null;
        author: Profile | Profile[];
        photo: { storage_path: string } | { storage_path: string }[] | null;
        comments: { count: number }[];
      };
      let q = sb
        .from("posts")
        .select(`*, author:profiles(${PROFILE_COLS}), photo:photos(storage_path), reactions(emoji, user_id), comments(count)`)
        .eq("group_id", groupId);
      if (before) q = q.lt("created_at", before);
      const rows = must<Row[]>(await q.order("created_at", { ascending: false }).limit(limit));
      return rows.map((r) => {
        const photo = Array.isArray(r.photo) ? r.photo[0] : r.photo;
        return {
          id: r.id,
          group_id: r.group_id,
          user_id: r.user_id,
          kind: r.kind,
          body: r.body,
          media_path: r.media_path,
          photo_path: photo?.storage_path ?? null,
          meta: r.meta ?? {},
          created_at: r.created_at,
          author: Array.isArray(r.author) ? r.author[0]! : r.author,
          reactions: r.reactions ?? [],
          comment_count: r.comments?.[0]?.count ?? 0,
        };
      });
    },
    async createPost(input) {
      const id = await me();
      must(await sb.from("posts").insert({ ...input, user_id: id }));
    },
    async deletePost(id) {
      must(await sb.from("posts").delete().eq("id", id));
    },
    async setReaction(postId, emoji: Reaction, on) {
      const id = await me();
      if (on) {
        const res = await sb.from("reactions").insert({ post_id: postId, user_id: id, emoji });
        if (res.error && res.error.code !== "23505") throw new Error(res.error.message);
      } else {
        must(await sb.from("reactions").delete().eq("post_id", postId).eq("user_id", id).eq("emoji", emoji));
      }
    },
    async getComments(postId) {
      const rows = must<(Omit<Comment, "author"> & { author: Profile | Profile[] })[]>(
        await sb.from("comments").select(`*, author:profiles(${PROFILE_COLS})`).eq("post_id", postId).order("created_at"),
      );
      return rows.map((r) => ({ ...r, author: Array.isArray(r.author) ? r.author[0]! : r.author }));
    },
    async addComment(postId, body) {
      const id = await me();
      must(await sb.from("comments").insert({ post_id: postId, user_id: id, body: body.trim() }));
    },
    async deleteComment(id) {
      must(await sb.from("comments").delete().eq("id", id));
    },

    async uploadProof(date, key, file) {
      const id = await me();
      const path = `${id}/proof-${date}-${key}-${newId()}.jpg`;
      await upload("progress-photos", path, file);
      return path;
    },
    async getSplit() {
      const id = await me();
      return must<Split | null>(await sb.from("splits").select("*").eq("user_id", id).maybeSingle());
    },
    async saveSplit(input) {
      const id = await me();
      return must<Split>(
        await sb.from("splits").upsert({ user_id: id, ...input, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).select("*").single(),
      );
    },
    async deleteSplit() {
      const id = await me();
      must(await sb.from("splits").delete().eq("user_id", id));
    },
    async getChirps(groupId, before, limit = 50) {
      let q = sb.from("chirps").select("*").eq("group_id", groupId);
      if (before) q = q.lt("created_at", before);
      return must<Chirp[]>(await q.order("created_at", { ascending: false }).limit(limit));
    },
    async deleteChirp(id) {
      must(await sb.from("chirps").delete().eq("id", id));
    },
    async chirpPreview(code) {
      return must<ChirpPreview | null>(await sb.rpc("chirp_preview", { p_code: code }));
    },
    async postChirp(code, name, body, targetId) {
      must(await sb.rpc("post_chirp", { p_code: code, p_name: name, p_body: body, p_target: targetId }));
    },
    async regenerateChirpCode(groupId) {
      return must<string>(await sb.rpc("regenerate_chirp_code", { gid: groupId }));
    },
    async getNotifications() {
      const id = await me();
      return must<AppNotification[]>(
        await sb.from("notifications").select("id, kind, title, body, link, read, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(50),
      );
    },
    async markNotificationsRead() {
      const id = await me();
      must(await sb.from("notifications").update({ read: true }).eq("user_id", id).eq("read", false));
    },
    async savePushSubscription(sub) {
      const id = await me();
      if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error("Invalid push subscription");
      must(
        await sb
          .from("push_subscriptions")
          .upsert({ user_id: id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: "endpoint" }),
      );
    },

    async exportData() {
      const res = await fetch("/api/export");
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Export failed");
      return res.json();
    },
    async deleteAccount() {
      const res = await fetch("/api/account", { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Could not delete account");
      await sb.auth.signOut();
    },
  };
}
