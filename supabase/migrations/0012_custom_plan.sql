-- 0012: personal plans. Each person can choose which tasks they track
-- (e.g. a friend who wants a few habits, not the full 75 JO).
-- Safe to run more than once.

alter table public.challenges add column if not exists skip_tasks text[] not null default '{}';

alter table public.challenges drop constraint if exists challenges_skip_tasks_valid;
alter table public.challenges add constraint challenges_skip_tasks_valid check (
  skip_tasks <@ array['diet','workout1','workout2','clean','water','reading','study','photo','protein','journal',
                      'creatine','sleep','bed','no_social']::text[]
  and not (array['diet','workout1','workout2','clean','water','reading','study','photo','protein','journal']::text[] <@ skip_tasks)
);

-- the plan is locked once your challenge has started (no dropping tasks mid-way)
create or replace function public.challenges_plan_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.skip_tasks is distinct from old.skip_tasks
     and coalesce((select onboarded from user_settings where user_id = new.user_id), false)
     and new.start_date <= public.user_today(new.user_id)
     and old.start_date <= public.user_today(new.user_id) then
    raise exception 'Your plan is locked — your challenge has already started';
  end if;
  return new;
end $$;

drop trigger if exists challenges_plan_guard on public.challenges;
create trigger challenges_plan_guard before update on public.challenges
  for each row execute function public.challenges_plan_guard();

create or replace function public.daily_logs_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st user_settings;
  grp groups;
  has_lift boolean; has_cardio boolean; mins int; total_count int; k text;
  trio boolean; tz text;
  -- extra work a crown winner handed to this person for this day
  b_lift int := 0; b_cardio int := 0; b_pages int := 0; b_water int := 0; b_study int := 0; b_protein int := 0;
  core_done int := 0;
  life_done int := 0;
  life_total int := 0;
  t record;
  skip text[] := '{}';
  core_total int := 0;
  sk boolean;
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
  -- personal plan: tasks this person chose not to track
  select coalesce(c.skip_tasks, '{}') into skip from challenges c where c.user_id = new.user_id;
  skip := coalesce(skip, '{}');

  select coalesce(sum(case s.perk when 'gym5' then 5 when 'gym10' then 10 when 'gym15' then 15 else 0 end), 0),
         coalesce(sum(case s.perk when 'cardio5' then 5 when 'cardio10' then 10 when 'cardio15' then 15 else 0 end), 0),
         coalesce(sum(case s.perk when 'pages5' then 5 when 'pages10' then 10 else 0 end), 0),
         coalesce(sum(case s.perk when 'water16' then 16 when 'water32' then 32 else 0 end), 0),
         coalesce(sum(case s.perk when 'study15' then 15 when 'study30' then 30 else 0 end), 0),
         coalesce(sum(case s.perk when 'protein15' then 15 when 'protein25' then 25 else 0 end), 0)
    into b_lift, b_cardio, b_pages, b_water, b_study, b_protein
    from crown_spins s where s.target_id = new.user_id and s.applies_on = new.log_date;

  select coalesce(bool_or(duration_min >= 45 + b_lift and type in ('lifting','calisthenics')), false),
         coalesce(bool_or(duration_min >= 45 + b_cardio and type in ('cardio','running','walking','cycling','swimming','hockey','surfing','sports','other')), false),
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

  -- core requirements (minus any this person skips in their plan)
  for k, sk in select * from (values
      ('diet',     new.diet_ok),
      ('workout1', has_lift),
      ('workout2', has_cardio),
      ('clean',    new.clean_ok),
      ('water',    new.water_oz >= coalesce(st.water_target_oz, 128) + b_water),
      ('reading',  new.pages_read >= coalesce(st.pages_target, 10) + b_pages and new.proofs ? 'reading'),
      ('study',    new.study_min >= 60 + b_study),
      ('photo',    new.has_photo),
      ('protein',  new.protein_g >= coalesce(st.protein_target, 180) + b_protein),
      ('journal',  new.has_journal)) v(key, ok) loop
    if not (k = any(skip)) then
      core_total := core_total + 1;
      core_done := core_done + coalesce(sk, false)::int;
    end if;
  end loop;

  -- lifestyle goals
  if coalesce(st.creatine_enabled, true) and not ('creatine' = any(coalesce(grp.disabled_tasks, '{}')) or 'creatine' = any(skip)) then
    life_total := life_total + 1; life_done := life_done + new.creatine::int;
  end if;
  if not ('sleep' = any(coalesce(grp.disabled_tasks, '{}')) or 'sleep' = any(skip)) then
    life_total := life_total + 1;
    life_done := life_done + (coalesce(new.sleep_hours, 0) >= coalesce(st.sleep_target, 8))::int;
  end if;
  if not ('bed' = any(coalesce(grp.disabled_tasks, '{}')) or 'bed' = any(skip)) then
    life_total := life_total + 1; life_done := life_done + (new.bed_made and new.proofs ? 'bed')::int;
  end if;
  if not ('no_social' = any(coalesce(grp.disabled_tasks, '{}')) or 'no_social' = any(skip)) then
    life_total := life_total + 1; life_done := life_done + new.no_social_am::int;
  end if;
  if grp.id is not null then
    for t in select id from tasks where group_id = grp.id loop
      life_total := life_total + 1;
      life_done := life_done + (coalesce(new.custom ->> t.id::text, 'false') = 'true')::int;
    end loop;
  end if;

  -- crown timing: the moment lift + cardio + productive work are all done.
  -- trio_local_sec = seconds after the person's own local midnight of that day (so timezones compare fairly).
  trio := has_lift and has_cardio and new.study_min >= 60 + b_study;
  tz := coalesce(st.timezone, 'UTC');
  if coalesce(current_setting('app.trio_backfill', true), '') = 'on' then
    null; -- migration backfill sets these itself
  elsif not trio then
    new.trio_done_at := null; new.trio_local_sec := null;
  elsif tg_op = 'UPDATE' and old.trio_done_at is not null then
    new.trio_done_at := old.trio_done_at; new.trio_local_sec := old.trio_local_sec;
  else
    new.trio_done_at := now();
    new.trio_local_sec := floor(extract(epoch from (now() at time zone tz) - new.log_date::timestamp));
  end if;

  new.tasks_done := core_done + life_done;
  new.tasks_total := greatest(core_total + life_total, 1);
  new.completion := round(100.0 * new.tasks_done / new.tasks_total, 2);
  new.core_complete := core_done = core_total;
  new.updated_at := now();
  return new;
end $$;

notify pgrst, 'reload schema';
