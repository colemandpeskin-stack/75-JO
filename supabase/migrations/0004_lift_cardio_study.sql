-- =====================================================================
-- 75 JO — v3 rules.
--  * Workout #1 = 45 min lift, workout #2 = 45 min cardio. No outdoor
--    requirement and no time gap between sessions.
--  * New core standard: 1 hour of productive studying or work (study_min).
--  * New workout type: 'cardio'.
-- Safe to run more than once.
-- =====================================================================

-- (from 0003, repeated so this file also works on its own)
alter table public.daily_logs add column if not exists clean_ok boolean not null default false;
alter table public.daily_logs add column if not exists proofs jsonb not null default '{}'::jsonb;

alter table public.daily_logs add column if not exists study_min int not null default 0;
alter table public.daily_logs drop constraint if exists daily_logs_study_min_check;
alter table public.daily_logs add constraint daily_logs_study_min_check check (study_min between 0 and 1440);

alter table public.workouts drop constraint if exists workouts_type_check;
alter table public.workouts add constraint workouts_type_check check (type in
  ('lifting','cardio','running','walking','hockey','surfing','cycling','yoga','calisthenics','mobility','swimming','sports','other'));

-- The authoritative day evaluation (v3). Mirrors src/lib/challenge.ts.
-- Core (10): diet, 45-min lift, 45-min cardio, no booze/smoking/nicotine, water,
-- reading (with page photo), 60 min productive work, progress photo, protein, journal.
create or replace function public.daily_logs_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st user_settings;
  grp groups;
  has_lift boolean; has_cardio boolean; mins int; total_count int; k text;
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

  select coalesce(bool_or(duration_min >= 45 and type in ('lifting','calisthenics')), false),
         coalesce(bool_or(duration_min >= 45 and type in ('cardio','running','walking','cycling','swimming','hockey','surfing','sports','other')), false),
         coalesce(sum(duration_min), 0),
         count(*)
    into has_lift, has_cardio, mins, total_count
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
             + (has_lift)::int
             + (has_cardio)::int
             + (new.clean_ok)::int
             + (new.water_oz >= coalesce(st.water_target_oz, 128))::int
             + (new.pages_read >= coalesce(st.pages_target, 10) and new.proofs ? 'reading')::int
             + (new.study_min >= 60)::int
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


-- Re-score today and the days ahead so the new rules show up right away.
update public.daily_logs set updated_at = now() where log_date >= current_date - 1;

notify pgrst, 'reload schema';
