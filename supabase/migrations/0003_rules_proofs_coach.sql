-- =====================================================================
-- 75 JO — v2 rules, proof photos and the Coach.
--  * "Workouts 3 hours apart" is gone; "No booze / smoking / nicotine" is a
--    core standard (rush passes still allow alcohol on rush dates).
--  * Bed made needs a photo of the bed; reading needs a photo of the page.
--  * splits: each user's saved workout split (Coach tab).
-- Safe to run more than once.
-- =====================================================================

alter table public.daily_logs add column if not exists clean_ok boolean not null default false;
alter table public.daily_logs add column if not exists proofs jsonb not null default '{}'::jsonb;

-- The authoritative day evaluation (v2). Mirrors src/lib/challenge.ts.
-- Core: diet, workout 1, workout 2, outdoor, no booze/smoking/nicotine, water,
-- reading (with page photo), progress photo, protein, journal.
-- Lifestyle 'bed made' needs a photo of the bed.
create or replace function public.daily_logs_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st user_settings;
  grp groups;
  q_count int; q_outdoor boolean; mins int; total_count int; k text;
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

  -- proof photos: only {bed, reading}, and only paths inside the owner's folder
  if jsonb_typeof(new.proofs) <> 'object' then raise exception 'Invalid proofs'; end if;
  for k in select jsonb_object_keys(new.proofs) loop
    if k not in ('bed','reading') or jsonb_typeof(new.proofs -> k) <> 'string'
       or (new.proofs ->> k) not like new.user_id::text || '/%' or char_length(new.proofs ->> k) > 300 then
      raise exception 'Invalid proof photo';
    end if;
  end loop;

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
             + (new.clean_ok)::int
             + (new.water_oz >= coalesce(st.water_target_oz, 128))::int
             + (new.pages_read >= coalesce(st.pages_target, 10) and new.proofs ? 'reading')::int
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
    life_total := life_total + 1; life_done := life_done + (new.bed_made and new.proofs ? 'bed')::int;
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

-- Existing days keep their scores; a day is re-scored the next time it's edited.

-- ---------------------------------------------------------------------
-- splits: one saved workout split per user (owner-only)
-- days = [{ "name": "Push", "focus": "Chest · shoulders · triceps",
--           "exercises": [{ "name": "Bench press", "sets": 4, "reps": "6-8" }] }, ...]
-- ---------------------------------------------------------------------
create table if not exists public.splits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  goal text not null default '' check (char_length(goal) <= 40),
  days jsonb not null check (jsonb_typeof(days) = 'array' and jsonb_array_length(days) between 1 and 14
                             and octet_length(days::text) <= 30000),
  started_on date not null default current_date,
  updated_at timestamptz not null default now()
);
alter table public.splits enable row level security;
drop policy if exists splits_owner on public.splits;
create policy splits_owner on public.splits for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.splits to authenticated;
grant all on public.splits to service_role;

notify pgrst, 'reload schema';
