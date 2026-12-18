# 80 HARD — The Generational Lock-In

A mobile-first social fitness challenge for college students and friend groups. Eighty consecutive days of a 45-minute lift and 45 minutes of cardio, an hour of productive work, a modified animal-based diet, water, reading, protein, progress photos and nightly journaling, with squads, leaderboards, a feed and rush passes.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS v4 · shadcn-style UI (Radix) · Supabase (Auth, Postgres + RLS, Storage) · Recharts · Web Push · PWA · Vercel. Every service runs on a free tier.

---

## Features

| Area | What's included |
|---|---|
| **Daily tracking** | Auto-saving checklist: 10 core standards plus lifestyle goals. Water, protein (meal entries), reading and sleep trackers, private weight, progress photos, journal with prompts and a discipline score. You can edit any past day. |
| **Workouts** | 13 categories (lift or cardio), duration, start time, notes, optional photo, health-modification flag. **Exercise log with sets × reps × weight**, volume, and a **Personal Records** board. Checks for a 45-minute lift and a 45-minute cardio session, any time of day. |
| **Squads** | Private groups, 8-character invite codes, shareable `/join/CODE` links, admin roles, member management, rush dates, configurable lifestyle goals and custom goals (locked once the challenge starts). |
| **Leaderboard** | Today / week / overall rankings on completion %, full days, current and longest streak, workouts, pages and today's status. **Never** ranks weight, physique or alcohol. |
| **Feed** | Voluntary posts (workouts with exercises, day complete, PRs, meals, milestones, hype) with images, five reactions, comments, and notifications. Nothing is auto-posted. |
| **Badges & crown** | 24 badges in bronze, silver, gold and legendary (streaks, perfect days, crowns, training, reading, grit, Squad MVP) with a full-screen unlock moment and one-tap "flex" to the feed. The **daily crown** goes to whoever finishes the 45-min lift, 45-min cardio and 1 hour of work earliest on their own local clock (it shows "leading" until nobody in a later timezone can beat it, then locks). |
| **Weekly crown wheel** | On challenge day 7, 14, 21… whoever won the most crowns in the days before (ties all spin) spins a wheel of extra work (+5–15 min lift/cardio, pages, water, study, protein) and hands it to someone else. It's added to that person's next day and enforced by the scoring. |
| **JO counter** | A daily tally under the journal. It doesn't affect the score, and the squad sees everyone's today and challenge totals. |
| **Coach** | Split builder: pick lifting days, goal, experience, equipment, session length and focus areas, and it builds a 7-day lifting rotation. Edit it, or type in your own. **Today** shows the planned session with suggested weights (progressive overload from your logged lifts) and a one-tap **Start this workout** that pre-fills the logger. Coach notes flag PRs, stalls and overdue muscle groups, with weekly sets per muscle. **Lifts** shows every exercise's history with an estimated-max trend. Rule-based, so it works offline and costs nothing. |
| **Chirps** | Friends who *aren't* doing the challenge get a public chirp link (`/chirp/CODE`). No account needed: they roast the whole squad or one person, and it shows in **Feed → Chirps**, with a notification for whoever got chirped. The link can't be used to join. It's rate-limited, admins can delete any chirp or turn chirps off and reset the link, and members can delete chirps aimed at them. |
| **Progress photos** | Private by default. Share an individual photo with your squad: it shows in the feed and in the **Squad progress** gallery. **Send to friends** opens the phone's share sheet (iMessage, Instagram…). Only your own photos can leave the squad. Starting vs latest side-by-side comparison and a chronological gallery. |
| **Progress** | Interactive 75-day calendar (complete / partial / missed / today / upcoming / rush / health-excused). Tap a day to review or edit it. Charts for consistency, weight, workouts, protein, sleep and reading. |
| **Rush passes** | 5 per person, designated rush dates only, 21+ only, confirmation modal with responsible-use messaging. Every other standard still applies. Enforced in the database. |
| **Recap** | Personalized stats and habit consistency, plus a generated 1080×1920 share graphic (optional before/after photos). |
| **Notifications** | Morning, workout, reading, unfinished-tasks and journal reminders, plus friend milestones. Local notifications while the app is open, and Web Push when it's closed. Includes iOS setup instructions. |
| **PWA** | Installable on an iPhone home screen. Standalone display, service worker, offline page, maskable icons. |
| **Account** | JSON data export and permanent account deletion (files included). |
| **Demo mode** | Runs with **no backend**, using a fictional seeded squad stored only in your browser. Marked by a persistent orange **DEMO MODE · FICTIONAL DATA** banner. |

### Security model
- **Row Level Security on every table.** Logs, workouts, nutrition, journals, photos, rush passes and settings are owner-only. Group data is visible to members only.
- **Weight, birthdate and targets** live in the owner-only `user_settings` table. Squad-mates see only `profiles` (name, username, avatar).
- **Leaderboard stats** come from a `security definer` RPC that returns only aggregate, non-sensitive columns.
- **Server-side validation** in Postgres triggers:
  - Day completion is computed by the database, so clients can't fake it.
  - No logging future days or days outside your 75.
  - A workout's start time must fall on the logged day.
  - Exercise entries are validated.
  - Rush passes go through an RPC that checks dates, age and the 5-pass limit.
  - Squad rules lock once the challenge starts.
- **Private storage buckets.** Paths are `<user_id>/…`. Group-mates can read a progress photo only after it's explicitly shared.
- **Invite codes** use 8 characters from `gen_random_bytes` with no ambiguous characters. Admins can regenerate them.
- **The service-role key is used only in server route handlers** (`/api/account`, `/api/push/dispatch`) and never reaches the browser.

---

## Run locally

Requires Node 20.9+.

```bash
cd 80hard
npm install
cp .env.example .env.local      # leave Supabase vars blank for demo mode
npm run dev                     # http://localhost:3000
```

With no Supabase keys the app runs entirely in **demo mode**. Click **Explore the demo**.

Other scripts: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, `npm run vapid`.

---

## Supabase setup (exact steps)

1. **Create a project** at <https://supabase.com/dashboard> (free plan). Pick a region near your users and save the database password.
2. **Run the schema.** Dashboard → **SQL Editor** → **New query**. Paste the whole of [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) and click **Run**. Then do the same with [`0002_chirps.sql`](supabase/migrations/0002_chirps.sql) , [`0003_rules_proofs_coach.sql`](supabase/migrations/0003_rules_proofs_coach.sql) and [`0004_lift_cardio_study.sql`](supabase/migrations/0004_lift_cardio_study.sql), then [`0009_crowns_weekly_wheel.sql`](supabase/migrations/0009_crowns_weekly_wheel.sql) (it replaces 0005–0007, skip those), then [`0010_75_days_food_macros.sql`](supabase/migrations/0010_75_days_food_macros.sql) , [`0011_photo_poses_slider.sql`](supabase/migrations/0011_photo_poses_slider.sql) , [`0012_custom_plan.sql`](supabase/migrations/0012_custom_plan.sql) , [`0013_crown_by_workout_time.sql`](supabase/migrations/0013_crown_by_workout_time.sql) , [`0014_multi_squad.sql`](supabase/migrations/0014_multi_squad.sql) , [`0015_squad_goals.sql`](supabase/migrations/0015_squad_goals.sql) , [`0016_blank_side_squads.sql`](supabase/migrations/0016_blank_side_squads.sql) , [`0017_points_squads.sql`](supabase/migrations/0017_points_squads.sql) , [`0018_level_up.sql`](supabase/migrations/0018_level_up.sql) and [`0019_level_up_game.sql`](supabase/migrations/0019_level_up_game.sql). This creates:
   - all tables, triggers, RPCs and RLS policies;
   - the storage buckets `avatars` (public), `progress-photos` (private) and `feed-media` (private), with their policies.

   *Using the CLI instead:* `npx supabase link --project-ref <ref>` then `npx supabase db push`.
3. **Auth URLs.** **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` for now, then your Vercel URL later.
   - **Redirect URLs:** add `http://localhost:3000/auth/callback` and `https://<your-app>.vercel.app/auth/callback`.
4. **Email auth.** **Authentication → Providers → Email** is on by default. For faster local testing you can turn off **Confirm email**. Leave it on in production.
5. **Copy keys.** **Project Settings → API** (or **API Keys**) into `.env.local`:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / publishable key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` / secret key → `SUPABASE_SERVICE_ROLE_KEY` (server only)
6. Restart `npm run dev`. The app is now live: sign up, onboard, create a squad.

### Optional: push reminders when the app is closed
1. Generate keys with `npm run vapid`. Put the public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and the private key in `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT=mailto:you@…`.
2. Set `CRON_SECRET` to a long random string (`openssl rand -hex 32`).
3. Schedule an **hourly** call to the dispatcher. Supabase's free plan includes `pg_cron` and `pg_net`, so run this in the SQL Editor after deploying, replacing the URL and secret:
   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select cron.schedule('80hard-push', '0 * * * *', $$
     select net.http_post(
       url := 'https://<your-app>.vercel.app/api/push/dispatch',
       headers := '{"Authorization": "Bearer <CRON_SECRET>", "Content-Type": "application/json"}'::jsonb
     );
   $$);
   ```
   Each user's reminders fire in their own time zone, at most once per day per reminder. "Unfinished tasks" is skipped if the day is already locked in.

> **iPhone notifications** need iOS 16.4+. Add 80 HARD to the Home Screen from Safari, open it from the icon, then go to **Me → Reminders → Enable**.

---

## Deploy to Vercel

1. Push the project to GitHub:
   ```bash
   cd 80hard
   git init && git add -A && git commit -m "80 HARD"
   gh repo create 80hard --private --source=. --push     # or create it on github.com and push
   ```
2. Go to <https://vercel.com/new>, **import** the repo, and keep the framework preset as **Next.js**.
3. Under **Environment Variables**, add everything from `.env.example`. Set `NEXT_PUBLIC_SITE_URL` to `https://<your-app>.vercel.app`.
4. Click **Deploy**.
5. Back in Supabase → **Authentication → URL Configuration**, set **Site URL** to your Vercel URL and confirm the `/auth/callback` redirect is listed.
6. Optional: run the `pg_cron` SQL above for push reminders.

CLI alternative:
```bash
npm i -g vercel
vercel link
vercel env add NEXT_PUBLIC_SUPABASE_URL      # repeat for each variable
vercel --prod
```

**Install on iPhone:** open the URL in Safari → Share → **Add to Home Screen**.

---

## Project structure

```
supabase/migrations/0001_init.sql   schema, RLS, triggers, RPCs, storage policies
src/proxy.ts                        Supabase session refresh (Next 16 "proxy", formerly middleware)
src/app/
  page.tsx                          landing
  login, signup, onboarding, join/[code], diet, rules     public / pre-app pages
  (app)/today|progress|feed|squad|squad/settings|me|recap  authenticated app (bottom nav shell)
  api/export, api/account, api/push/dispatch, auth/callback   server routes
  manifest.ts                       PWA manifest
src/lib/
  api/types.ts                      the Api interface used by every screen
  api/supabase.ts                   live implementation (browser client + RLS)
  api/demo.ts                       demo implementation (localStorage, fictional data)
  challenge.ts                      rules engine: scoring, streaks, stats (mirrors SQL)
  dates.ts                          time-zone-aware day math
public/sw.js                        service worker (offline, notifications, push)
```

### Design decisions
- **The database is the source of truth for scoring.** `daily_logs_compute()` evaluates every day server-side. `src/lib/challenge.ts` mirrors it for instant UI feedback and for demo mode.
- **Days are calendar dates in each user's time zone** (`user_settings.timezone`), used by both the client and the database.
- **Streaks:** consecutive fully completed days. Health-excused days pause a streak rather than breaking it. An unfinished "today" never resets it.
- **Proof photos:** "bed made" needs a photo of the bed and reading needs a photo of the page. Both are stored privately and enforced by the database.
- **Demo vs real data:** demo mode never talks to Supabase. Demo profiles carry `is_demo`, and the UI shows a permanent banner.

*Not medical advice. Water, protein, creatine and training targets are adjustable; check with a professional before starting an intense program.*
