-- =====================================================================
-- 80 HARD — initial schema
-- Tables, Row Level Security, server-side validation, RPCs and storage.
-- Run in Supabase SQL editor (or `supabase db push`). Idempotent-ish:
-- intended for a fresh project.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.gen_invite_code()
returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I
  -- gen_random_uuid() is built into Postgres (no extension/search_path needed).
  -- Skip bytes 6-9, which carry the UUID version/variant bits.
  bytes bytea := uuid_send(gen_random_uuid());
  idx constant int[] := array[0,1,2,3,4,5,10,11];
  code text := '';
  i int;
begin
  foreach i in array idx loop
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return code;
end $$;

-- ---------------------------------------------------------------------
-- profiles: public identity, visible to people you share a group with
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) between 1 and 40),
  avatar_url text check (char_length(avatar_url) <= 500),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- user_settings: private, owner-only (targets, body data, preferences)
create table public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  timezone text not null default 'America/New_York',
  birthdate date check (birthdate > date '1900-01-01'),
  start_weight numeric(5,1) check (start_weight between 50 and 700),
  fitness_goals text check (char_length(fitness_goals) <= 500),
  protein_target int not null default 180 check (protein_target between 50 and 400),
  water_target_oz int not null default 128 check (water_target_oz between 16 and 200),
  sleep_target numeric(3,1) not null default 8 check (sleep_target between 4 and 12),
  pages_target int not null default 10 check (pages_target between 1 and 200),
  creatine_enabled boolean not null default true,
  notification_prefs jsonb not null default '{}'::jsonb,
  active_group_id uuid,
  onboarded boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function public.validate_settings()
returns trigger language plpgsql as $$
begin
  -- raises "time zone not recognized" for invalid IANA names
  perform now() at time zone new.timezone;
  new.updated_at := now();
  return new;
end $$;
create trigger user_settings_validate before insert or update on public.user_settings
  for each row execute function public.validate_settings();

-- Create profile + settings when an auth user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data->>'display_name', ''), 40), ''));
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  avatar_url text check (char_length(avatar_url) <= 500),
  invite_code text not null unique default public.gen_invite_code(),
  admin_id uuid not null references public.profiles(id),
  start_date date not null,
  rush_dates date[] not null default '{}' check (cardinality(rush_dates) <= 5),
  disabled_tasks text[] not null default '{}'
    check (disabled_tasks <@ array['creatine','sleep','bed','no_social']::text[]),
  created_at timestamptz not null default now()
);

alter table public.user_settings
  add constraint user_settings_active_group_fk
  foreign key (active_group_id) references public.groups(id) on delete set null;

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members(user_id);

-- Additional lifestyle goals defined by a group admin before the start
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  label text not null check (char_length(label) between 2 and 60),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index tasks_group_idx on public.tasks(group_id);

-- Per-user enrollment in the 80-day challenge
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete set null,
  start_date date not null,
  end_date date generated always as (start_date + 79) stored,
  created_at timestamptz not null default now()
);

-- Membership helpers (security definer to avoid recursive RLS)
create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

create or replace function public.is_group_admin(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups where id = gid and admin_id = auth.uid());
$$;

create or replace function public.shares_group(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select other = auth.uid() or exists (
    select 1 from group_members a
    join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

create or replace function public.user_today(uid uuid)
returns date language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from user_settings where user_id = uid), 'UTC'))::date;
$$;

-- Lock challenge rules once a group's challenge has started.
create or replace function public.guard_group_update()
returns trigger language plpgsql as $$
declare
  today date := public.user_today(auth.uid());
begin
  if new.admin_id <> old.admin_id and not exists (
    select 1 from group_members where group_id = new.id and user_id = new.admin_id) then
    raise exception 'New admin must be a group member';
  end if;
  if old.start_date <= today then
    if new.start_date <> old.start_date then
      raise exception 'The challenge has started — the start date is locked';
    end if;
    if new.disabled_tasks is distinct from old.disabled_tasks then
      raise exception 'The challenge has started — lifestyle goals are locked';
    end if;
  end if;
  -- rush dates that already happened can never be changed
  if coalesce((select array_agg(d order by d) from unnest(old.rush_dates) d where d < today), '{}')
     is distinct from
     coalesce((select array_agg(d order by d) from unnest(new.rush_dates) d where d < today), '{}') then
    raise exception 'Past rush dates cannot be changed';
  end if;
  if exists (select 1 from unnest(new.rush_dates) d
             where d < new.start_date or d > new.start_date + 79) then
    raise exception 'Rush dates must fall within the 80-day challenge';
  end if;
  if (select count(distinct d) from unnest(new.rush_dates) d) <> cardinality(new.rush_dates) then
    raise exception 'Rush dates must be unique';
  end if;
  return new;
end $$;
create trigger groups_guard before update on public.groups
  for each row execute function public.guard_group_update();

create or replace function public.guard_task_change()
returns trigger language plpgsql as $$
declare
  gid uuid := coalesce(new.group_id, old.group_id);
begin
  if (select start_date from groups where id = gid) <= public.user_today(auth.uid()) then
    raise exception 'The challenge has started — goals are locked';
  end if;
  return coalesce(new, old);
end $$;
create trigger tasks_guard before insert or update or delete on public.tasks
  for each row execute function public.guard_task_change();

-- ---------------------------------------------------------------------
-- Daily tracking
-- ---------------------------------------------------------------------
create table public.daily_logs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  diet_ok boolean not null default false,
  water_oz int not null default 0 check (water_oz between 0 and 400),
  pages_read int not null default 0 check (pages_read between 0 and 2000),
  sleep_hours numeric(3,1) check (sleep_hours between 0 and 24),
  creatine boolean not null default false,
  bed_made boolean not null default false,
  no_social_am boolean not null default false,
  weight numeric(5,1) check (weight between 50 and 700),
  custom jsonb not null default '{}'::jsonb,
  status text not null default 'normal' check (status in ('normal','excused')),
  excuse_note text check (char_length(excuse_note) <= 280),
  -- server-managed (clients cannot write these; see trigger)
  rush_used boolean not null default false,
  protein_g int not null default 0,
  workout_count int not null default 0,
  workout_minutes int not null default 0,
  has_photo boolean not null default false,
  has_journal boolean not null default false,
  tasks_done int not null default 0,
  tasks_total int not null default 0,
  completion numeric(5,2) not null default 0,
  core_complete boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  type text not null check (type in ('lifting','running','walking','hockey','surfing','cycling','yoga','calisthenics','mobility','swimming','sports','other')),
  duration_min int not null check (duration_min between 1 and 600),
  outdoor boolean not null default false,
  started_at timestamptz not null,
  modified boolean not null default false, -- health-related / recovery modification
  notes text check (char_length(notes) <= 500),
  photo_path text check (char_length(photo_path) <= 300),
  -- [{ "name": "Bench press", "sets": 4, "reps": 8, "weight": 185 }, ...]
  exercises jsonb not null default '[]'::jsonb
    check (jsonb_typeof(exercises) = 'array' and jsonb_array_length(exercises) <= 30),
  created_at timestamptz not null default now()
);
create index workouts_user_date_idx on public.workouts(user_id, log_date);

create table public.nutrition_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  label text not null default 'Protein' check (char_length(label) between 1 and 60),
  protein_g int not null check (protein_g between 1 and 300),
  created_at timestamptz not null default now()
);
create index nutrition_user_date_idx on public.nutrition_logs(user_id, log_date);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  storage_path text not null unique check (char_length(storage_path) <= 300),
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index photos_user_date_idx on public.photos(user_id, log_date);

create table public.journals (
  user_id uuid not null references public.profiles(id) on delete cascade,
  log_date date not null,
  prompts jsonb not null default '{}'::jsonb,
  body text not null default '' check (char_length(body) <= 10000),
  discipline int check (discipline between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

create table public.rush_passes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete set null,
  rush_date date not null,
  used_at timestamptz not null default now(),
  unique (user_id, rush_date)
);

-- Validate a log date for a user: within their challenge and not in the future.
create or replace function public.assert_log_date(uid uuid, d date)
returns void language plpgsql stable security definer set search_path = public as $$
declare
  ch challenges;
begin
  select * into ch from challenges where user_id = uid;
  if ch.id is null then
    raise exception 'Join a challenge before logging';
  end if;
  if d < ch.start_date or d > ch.end_date then
    raise exception 'Date % is outside your 80-day challenge', d;
  end if;
  if d > public.user_today(uid) then
    raise exception 'You cannot log future days';
  end if;
end $$;

-- The authoritative day evaluation. Mirrors src/lib/challenge.ts.
create or replace function public.daily_logs_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st user_settings;
  grp groups;
  q_count int; q_outdoor boolean; spaced boolean; mins int; total_count int;
  core_done int := 0;
  life_done int := 0;
  life_total int := 0;
  t record;
begin
  if tg_op = 'INSERT' or new.log_date <> old.log_date or new.user_id <> old.user_id then
    perform public.assert_log_date(new.user_id, new.log_date);
  end if;

  -- server-managed columns: only the rush pass RPC may flip rush_used
  if coalesce(current_setting('app.rush_pass', true), '') <> 'on' then
    new.rush_used := case when tg_op = 'INSERT' then false else old.rush_used end;
  end if;

  select * into st from user_settings where user_id = new.user_id;
  select g.* into grp from challenges c join groups g on g.id = c.group_id where c.user_id = new.user_id;

  select count(*) filter (where duration_min >= 45),
         coalesce(bool_or(outdoor and duration_min >= 45), false),
         coalesce(sum(duration_min), 0),
         count(*)
    into q_count, q_outdoor, mins, total_count
    from workouts where user_id = new.user_id and log_date = new.log_date;

  select exists (
    select 1 from workouts a join workouts b
      on a.user_id = b.user_id and a.log_date = b.log_date and a.id <> b.id
    where a.user_id = new.user_id and a.log_date = new.log_date
      and a.duration_min >= 45 and b.duration_min >= 45
      and b.started_at >= a.started_at + interval '3 hours'
  ) into spaced;

  new.workout_count := total_count;
  new.workout_minutes := mins;
  new.protein_g := coalesce((select sum(protein_g) from nutrition_logs
                             where user_id = new.user_id and log_date = new.log_date), 0);
  new.has_photo := exists (select 1 from photos where user_id = new.user_id and log_date = new.log_date);
  new.has_journal := exists (select 1 from journals where user_id = new.user_id and log_date = new.log_date
                             and (char_length(btrim(body)) > 0 or prompts <> '{}'::jsonb));

  -- 10 core requirements
  core_done := (new.diet_ok)::int
             + (q_count >= 1)::int
             + (q_count >= 2)::int
             + (q_outdoor)::int
             + (spaced)::int
             + (new.water_oz >= coalesce(st.water_target_oz, 128))::int
             + (new.pages_read >= coalesce(st.pages_target, 10))::int
             + (new.has_photo)::int
             + (new.protein_g >= coalesce(st.protein_target, 180))::int
             + (new.has_journal)::int;

  -- lifestyle goals
  if coalesce(st.creatine_enabled, true) and not ('creatine' = any(coalesce(grp.disabled_tasks, '{}'))) then
    life_total := life_total + 1; life_done := life_done + new.creatine::int;
  end if;
  if not ('sleep' = any(coalesce(grp.disabled_tasks, '{}'))) then
    life_total := life_total + 1;
    life_done := life_done + (coalesce(new.sleep_hours, 0) >= coalesce(st.sleep_target, 8))::int;
  end if;
  if not ('bed' = any(coalesce(grp.disabled_tasks, '{}'))) then
    life_total := life_total + 1; life_done := life_done + new.bed_made::int;
  end if;
  if not ('no_social' = any(coalesce(grp.disabled_tasks, '{}'))) then
    life_total := life_total + 1; life_done := life_done + new.no_social_am::int;
  end if;
  if grp.id is not null then
    for t in select id from tasks where group_id = grp.id loop
      life_total := life_total + 1;
      life_done := life_done + (coalesce(new.custom ->> t.id::text, 'false') = 'true')::int;
    end loop;
  end if;

  new.tasks_done := core_done + life_done;
  new.tasks_total := 10 + life_total;
  new.completion := round(100.0 * new.tasks_done / new.tasks_total, 2);
  new.core_complete := core_done = 10;
  new.updated_at := now();
  return new;
end $$;
create trigger daily_logs_compute before insert or update on public.daily_logs
  for each row execute function public.daily_logs_compute();

-- Child-table changes re-evaluate the parent day (upsert fires compute trigger)
create or replace function public.touch_daily_log()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record := coalesce(new, old);
begin
  if tg_op <> 'DELETE' then
    perform public.assert_log_date(r.user_id, r.log_date);
  end if;
  insert into daily_logs (user_id, log_date) values (r.user_id, r.log_date)
  on conflict (user_id, log_date) do update set updated_at = now();
  if tg_op = 'UPDATE' and (old.log_date <> new.log_date) then
    update daily_logs set updated_at = now() where user_id = old.user_id and log_date = old.log_date;
  end if;
  return r;
exception when others then
  -- deletes during account removal must never be blocked
  if tg_op = 'DELETE' then return r; end if;
  raise;
end $$;

create trigger workouts_touch after insert or update or delete on public.workouts
  for each row execute function public.touch_daily_log();
create trigger nutrition_touch after insert or update or delete on public.nutrition_logs
  for each row execute function public.touch_daily_log();
create trigger photos_touch after insert or delete on public.photos
  for each row execute function public.touch_daily_log();
create trigger journals_touch after insert or update or delete on public.journals
  for each row execute function public.touch_daily_log();

create or replace function public.validate_workout()
returns trigger language plpgsql security definer set search_path = public as $$
declare tz text;
begin
  select timezone into tz from user_settings where user_id = new.user_id;
  if (new.started_at at time zone coalesce(tz, 'UTC'))::date <> new.log_date then
    raise exception 'Workout start time must be on the logged day';
  end if;
  if new.started_at > now() + interval '5 minutes' then
    raise exception 'Workout cannot start in the future';
  end if;
  if exists (
    select 1 from jsonb_array_elements(new.exercises) e
    where jsonb_typeof(e) <> 'object'
       or char_length(coalesce(e->>'name', '')) not between 1 and 60
       or coalesce((e->>'sets')::numeric, 0) not between 0 and 50
       or coalesce((e->>'reps')::numeric, 0) not between 0 and 500
       or coalesce((e->>'weight')::numeric, 0) not between 0 and 2000
  ) then
    raise exception 'Each exercise needs a name (max 60 chars) and sensible sets, reps and weight';
  end if;
  return new;
end $$;
create trigger workouts_validate before insert or update on public.workouts
  for each row execute function public.validate_workout();

-- ---------------------------------------------------------------------
-- Social
-- ---------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('text','workout','day_complete','achievement','meal','motivation','milestone','photo')),
  body text not null default '' check (char_length(body) <= 1000),
  media_path text check (char_length(media_path) <= 300),
  photo_id uuid references public.photos(id) on delete cascade,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index posts_group_created_idx on public.posts(group_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments(post_id, created_at);

create table public.reactions (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('🔥','💪','👏','🙌','💯')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  read boolean not null default false,
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Notify on reactions/comments
create or replace function public.notify_engagement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
  actor text;
begin
  select user_id into owner from posts where id = new.post_id;
  if owner is null or owner = new.user_id then return new; end if;
  select coalesce(display_name, username, 'Someone') into actor from profiles where id = new.user_id;
  if tg_table_name = 'reactions' then
    insert into notifications (user_id, kind, title, body, link)
    values (owner, 'reaction', actor || ' reacted ' || new.emoji, 'to your post', '/feed');
  else
    insert into notifications (user_id, kind, title, body, link)
    values (owner, 'comment', actor || ' commented', left(new.body, 120), '/feed');
  end if;
  return new;
end $$;
create trigger reactions_notify after insert on public.reactions
  for each row execute function public.notify_engagement();
create trigger comments_notify after insert on public.comments
  for each row execute function public.notify_engagement();

-- Friend milestones: notify group-mates at completed-day milestones
create or replace function public.notify_milestone()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n int;
  who text;
  gid uuid;
begin
  if new.core_complete and (tg_op = 'INSERT' or not old.core_complete) then
    select count(*) into n from daily_logs where user_id = new.user_id and core_complete;
    if n in (1, 7, 14, 21, 30, 40, 50, 60, 70, 75, 80) then
      select coalesce(display_name, username, 'A friend') into who from profiles where id = new.user_id;
      select group_id into gid from challenges where user_id = new.user_id;
      insert into notifications (user_id, kind, title, body, link)
      select gm.user_id, 'milestone', who || ' hit ' || n || case when n = 1 then ' locked-in day' else ' locked-in days' end,
             'Send some encouragement.', '/feed'
      from group_members gm where gm.group_id = gid and gm.user_id <> new.user_id;
    end if;
  end if;
  return new;
end $$;
create trigger daily_logs_milestone after insert or update on public.daily_logs
  for each row execute function public.notify_milestone();

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------
create or replace function public.username_available(name text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from profiles where username = lower(name) and id <> auth.uid());
$$;

create or replace function public.create_group(
  p_name text, p_start date, p_rush_dates date[] default '{}', p_disabled text[] default '{}',
  p_my_start date default null
) returns public.groups
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if p_start < public.user_today(uid) - 7 then
    raise exception 'Start date is too far in the past';
  end if;
  if exists (select 1 from unnest(p_rush_dates) d where d < p_start or d > p_start + 79) then
    raise exception 'Rush dates must fall within the 80-day challenge';
  end if;
  insert into groups (name, admin_id, start_date, rush_dates, disabled_tasks)
  values (btrim(p_name), uid, p_start, coalesce(p_rush_dates, '{}'), coalesce(p_disabled, '{}'))
  returning * into g;
  insert into group_members (group_id, user_id, role) values (g.id, uid, 'admin');
  insert into challenges (user_id, group_id, start_date)
  values (uid, g.id, coalesce(p_my_start, p_start))
  on conflict (user_id) do update set group_id = excluded.group_id, start_date = excluded.start_date;
  update user_settings set active_group_id = g.id where user_id = uid;
  return g;
end $$;

create or replace function public.preview_group(p_code text)
returns table (id uuid, name text, avatar_url text, start_date date, member_count bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.avatar_url, g.start_date,
         (select count(*) from group_members m where m.group_id = g.id)
  from groups g where g.invite_code = upper(btrim(p_code));
$$;

create or replace function public.join_group(p_code text, p_my_start date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  g groups;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into g from groups where invite_code = upper(btrim(p_code));
  if g.id is null then raise exception 'Invite code not found'; end if;
  if (select count(*) from group_members where group_id = g.id) >= 50 then
    raise exception 'This group is full (50 members max)';
  end if;
  insert into group_members (group_id, user_id) values (g.id, uid) on conflict do nothing;
  insert into challenges (user_id, group_id, start_date)
  values (uid, g.id, coalesce(p_my_start, g.start_date))
  on conflict (user_id) do update set group_id = excluded.group_id
    where challenges.group_id is null;
  update user_settings set active_group_id = g.id where user_id = uid;
  return g.id;
end $$;

create or replace function public.regenerate_invite(gid uuid)
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not public.is_group_admin(gid) then raise exception 'Admins only'; end if;
  update groups set invite_code = public.gen_invite_code() where id = gid returning invite_code into code;
  return code;
end $$;

create or replace function public.leave_group(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  heir uuid;
begin
  if public.is_group_admin(gid) then
    select user_id into heir from group_members
      where group_id = gid and user_id <> uid order by joined_at limit 1;
    if heir is null then
      delete from groups where id = gid;
      return;
    end if;
    update groups set admin_id = heir where id = gid;
    update group_members set role = 'admin' where group_id = gid and user_id = heir;
  end if;
  delete from group_members where group_id = gid and user_id = uid;
  update challenges set group_id = null where user_id = uid and group_id = gid;
  update user_settings set active_group_id = null where user_id = uid and active_group_id = gid;
end $$;

create or replace function public.remove_member(gid uuid, member uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_group_admin(gid) then raise exception 'Admins only'; end if;
  if member = auth.uid() then raise exception 'Use leave group instead'; end if;
  delete from group_members where group_id = gid and user_id = member;
  update challenges set group_id = null where user_id = member and group_id = gid;
  update user_settings set active_group_id = null where user_id = member and active_group_id = gid;
end $$;

-- Aggregated, non-sensitive daily stats for leaderboards (no weight,
-- no alcohol, no photos, no journals).
create or replace function public.group_day_stats(gid uuid)
returns table (
  user_id uuid, log_date date, completion numeric, core_complete boolean,
  excused boolean, workouts int, workout_minutes int, pages int
) language sql stable security definer set search_path = public as $$
  select l.user_id, l.log_date, l.completion, l.core_complete,
         l.status = 'excused', l.workout_count, l.workout_minutes, l.pages_read
  from daily_logs l
  join group_members m on m.user_id = l.user_id and m.group_id = gid
  where public.is_group_member(gid);
$$;

create or replace function public.use_rush_pass(p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  st user_settings;
  ch challenges;
  g groups;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into st from user_settings where user_id = uid;
  if st.birthdate is null or age(public.user_today(uid), st.birthdate) < interval '21 years' then
    raise exception 'Rush passes are only available to members of legal drinking age (21+)';
  end if;
  select * into ch from challenges where user_id = uid;
  select * into g from groups where id = ch.group_id;
  if g.id is null then raise exception 'Join a group first'; end if;
  if not (p_date = any(g.rush_dates)) then
    raise exception 'Passes can only be used on designated rush dates';
  end if;
  if p_date > public.user_today(uid) then
    raise exception 'You can only activate a pass on the rush date itself';
  end if;
  if p_date < public.user_today(uid) - 1 then
    raise exception 'This rush date has passed';
  end if;
  if (select count(*) from rush_passes where user_id = uid) >= 5 then
    raise exception 'All 5 rush passes have been used';
  end if;
  perform public.assert_log_date(uid, p_date);
  insert into rush_passes (user_id, group_id, rush_date) values (uid, g.id, p_date);
  perform set_config('app.rush_pass', 'on', true);
  insert into daily_logs (user_id, log_date, rush_used) values (uid, p_date, true)
  on conflict (user_id, log_date) do update set rush_used = true;
  perform set_config('app.rush_pass', '', true);
exception when unique_violation then
  raise exception 'You already used a pass on this date';
end $$;

-- Called by /api/account before deleting the auth user
create or replace function public.prepare_account_deletion()
returns void language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
begin
  for gid in select id from groups where admin_id = auth.uid() loop
    perform public.leave_group(gid);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.tasks enable row level security;
alter table public.challenges enable row level security;
alter table public.daily_logs enable row level security;
alter table public.workouts enable row level security;
alter table public.nutrition_logs enable row level security;
alter table public.photos enable row level security;
alter table public.journals enable row level security;
alter table public.rush_passes enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

-- profiles
create policy "profiles: read self and group-mates" on public.profiles
  for select to authenticated using (public.shares_group(id));
create policy "profiles: update self" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and is_demo = false);

-- user_settings (owner only)
create policy "settings: owner read" on public.user_settings
  for select to authenticated using (user_id = auth.uid());
create policy "settings: owner update" on public.user_settings
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and (active_group_id is null or public.is_group_member(active_group_id)));

-- groups
create policy "groups: members read" on public.groups
  for select to authenticated using (public.is_group_member(id));
create policy "groups: admin update" on public.groups
  for update to authenticated using (admin_id = auth.uid()) with check (public.is_group_member(id));
create policy "groups: admin delete" on public.groups
  for delete to authenticated using (admin_id = auth.uid());

-- group members
create policy "members: read own groups" on public.group_members
  for select to authenticated using (public.is_group_member(group_id));
create policy "members: admin role update" on public.group_members
  for update to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));

-- tasks
create policy "tasks: members read" on public.tasks
  for select to authenticated using (public.is_group_member(group_id));
create policy "tasks: admin insert" on public.tasks
  for insert to authenticated with check (public.is_group_admin(group_id));
create policy "tasks: admin update" on public.tasks
  for update to authenticated using (public.is_group_admin(group_id)) with check (public.is_group_admin(group_id));
create policy "tasks: admin delete" on public.tasks
  for delete to authenticated using (public.is_group_admin(group_id));

-- challenges
create policy "challenges: read self and group-mates" on public.challenges
  for select to authenticated using (user_id = auth.uid() or (group_id is not null and public.is_group_member(group_id)));
create policy "challenges: update own start" on public.challenges
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));

-- owner-only tables
create policy "logs: owner all" on public.daily_logs
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "workouts: owner all" on public.workouts
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "nutrition: owner all" on public.nutrition_logs
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "journals: owner all" on public.journals
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "rush: owner read" on public.rush_passes
  for select to authenticated using (user_id = auth.uid());
create policy "notifications: owner read" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications: owner update" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: owner delete" on public.notifications
  for delete to authenticated using (user_id = auth.uid());
create policy "push: owner all" on public.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- photos: private by default, readable by group-mates only when shared
create policy "photos: owner all" on public.photos
  for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and storage_path like auth.uid()::text || '/%');
create policy "photos: group-mates read shared" on public.photos
  for select to authenticated using (shared and public.shares_group(user_id));

-- posts
create policy "posts: members read" on public.posts
  for select to authenticated using (public.is_group_member(group_id));
create policy "posts: members create" on public.posts
  for insert to authenticated with check (
    user_id = auth.uid() and public.is_group_member(group_id)
    and (media_path is null or media_path like auth.uid()::text || '/%')
    and (photo_id is null or exists (select 1 from photos p where p.id = photo_id and p.user_id = auth.uid() and p.shared))
  );
create policy "posts: author or admin delete" on public.posts
  for delete to authenticated using (user_id = auth.uid() or public.is_group_admin(group_id));

-- comments
create policy "comments: members read" on public.comments
  for select to authenticated using (exists (select 1 from posts p where p.id = post_id and public.is_group_member(p.group_id)));
create policy "comments: members create" on public.comments
  for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id and public.is_group_member(p.group_id)));
create policy "comments: author delete" on public.comments
  for delete to authenticated using (user_id = auth.uid());

-- reactions
create policy "reactions: members read" on public.reactions
  for select to authenticated using (exists (select 1 from posts p where p.id = post_id and public.is_group_member(p.group_id)));
create policy "reactions: members create" on public.reactions
  for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id and public.is_group_member(p.group_id)));
create policy "reactions: owner delete" on public.reactions
  for delete to authenticated using (user_id = auth.uid());

-- Only expose RPCs to signed-in users
revoke execute on all functions in schema public from anon, public;
grant execute on function public.username_available(text) to authenticated;
grant execute on function public.create_group(text, date, date[], text[], date) to authenticated;
grant execute on function public.preview_group(text) to authenticated, anon;
grant execute on function public.join_group(text, date) to authenticated;
grant execute on function public.regenerate_invite(uuid) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.group_day_stats(uuid) to authenticated;
grant execute on function public.use_rush_pass(date) to authenticated;
grant execute on function public.prepare_account_deletion() to authenticated;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_admin(uuid) to authenticated;
grant execute on function public.shares_group(uuid) to authenticated;
grant execute on function public.user_today(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: avatars (public), progress-photos + feed-media (private)
-- Files live under "<user_id>/..." so ownership is path-based.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('progress-photos', 'progress-photos', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('feed-media', 'feed-media', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "storage: own uploads" on storage.objects
  for insert to authenticated with check (
    bucket_id in ('avatars','progress-photos','feed-media')
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "storage: own updates" on storage.objects
  for update to authenticated using (
    bucket_id in ('avatars','progress-photos','feed-media')
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "storage: own deletes" on storage.objects
  for delete to authenticated using (
    bucket_id in ('avatars','progress-photos','feed-media')
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "storage: read own files" on storage.objects
  for select to authenticated using (
    bucket_id in ('avatars','progress-photos','feed-media')
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "storage: read shared progress photos" on storage.objects
  for select to authenticated using (
    bucket_id = 'progress-photos'
    and exists (select 1 from public.photos p
                where p.storage_path = name and p.shared and public.shares_group(p.user_id)));
create policy "storage: read group feed media" on storage.objects
  for select to authenticated using (
    bucket_id = 'feed-media'
    and public.shares_group(((storage.foldername(name))[1])::uuid));

-- Table privileges. Newer Supabase projects no longer grant these automatically;
-- RLS policies above still decide which rows each user can touch.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
