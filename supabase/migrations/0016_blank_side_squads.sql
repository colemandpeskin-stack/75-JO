-- 0016: side squads (e.g. a hometown group) start with a blank slate.
-- No preset core standard: the squad adds its own goals, can optionally count any of
-- the app's built-in trackers, and a day counts when every goal is done.
-- 75 JO squads are unchanged. Safe to run more than once.

-- Side squads that never picked goals start blank.
update public.groups set skip_tasks = array['diet','workout1','workout2','clean','water','reading','study','photo','protein','journal','creatine','sleep','bed','no_social']
where flex and skip_tasks = '{}';

create or replace function public.create_group(
  p_name text, p_start date, p_rush_dates date[] default '{}', p_disabled text[] default '{}',
  p_my_start date default null
) returns public.groups
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  uid uuid := auth.uid();
  side boolean;
  all_tasks text[] := array['diet','workout1','workout2','clean','water','reading','study','photo','protein','journal','creatine','sleep','bed','no_social'];
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  if p_start < public.user_today(uid) - 7 then
    raise exception 'Start date is too far in the past';
  end if;
  if exists (select 1 from unnest(p_rush_dates) d where d < p_start or d > p_start + 74) then
    raise exception 'Rush dates must fall within the 75-day challenge';
  end if;
  side := exists (select 1 from challenges where user_id = uid and group_id is not null);
  insert into groups (name, admin_id, start_date, rush_dates, disabled_tasks, flex, skip_tasks)
  values (btrim(p_name), uid, p_start, coalesce(p_rush_dates, '{}'), coalesce(p_disabled, '{}'), side,
          case when side then all_tasks else '{}' end)
  returning * into g;
  insert into group_members (group_id, user_id, role) values (g.id, uid, 'admin');
  insert into challenges (user_id, group_id, start_date)
  values (uid, g.id, coalesce(p_my_start, p_start))
  on conflict (user_id) do update set group_id = excluded.group_id, start_date = excluded.start_date
    where challenges.group_id is null;
  update user_settings set active_group_id = g.id where user_id = uid;
  return g;
end $$;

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
  -- plus anything your home squad doesn't track
  skip := coalesce(skip, '{}') || coalesce(grp.skip_tasks, '{}');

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

  -- crown timing: when lift + cardio were finished, by the times the person entered
  -- (start time + duration), as long as their hour of productive work is logged too.
  -- trio_local_sec = seconds after the person's own local midnight of that day (so timezones compare fairly).
  trio := has_lift and has_cardio and new.study_min >= 60 + b_study;
  tz := coalesce(st.timezone, 'UTC');
  if coalesce(current_setting('app.trio_backfill', true), '') = 'on' then
    null; -- manual fixes set these themselves
  elsif not trio then
    new.trio_done_at := null; new.trio_local_sec := null;
  else
    new.trio_done_at := public.trio_finish_at(new.user_id, new.log_date, b_lift, b_cardio);
    new.trio_local_sec := greatest(0, floor(extract(epoch from (new.trio_done_at at time zone tz) - new.log_date::timestamp)));
  end if;

  new.tasks_done := core_done + life_done;
  new.tasks_total := greatest(core_total + life_total, 1);
  new.completion := round(100.0 * new.tasks_done / new.tasks_total, 2);
  -- side squads have no core standard: every goal is required
  new.core_complete := case when coalesce(grp.flex, false)
                            then core_total + life_total > 0 and core_done + life_done = core_total + life_total
                            when core_total = 0 then life_total > 0 and life_done = life_total
                            else core_done = core_total end;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.squad_score(l public.daily_logs, g public.groups)
returns table (completion numeric, core_complete boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  st user_settings;
  b_lift int; b_cardio int; b_pages int; b_water int; b_study int; b_protein int;
  has_lift boolean; has_cardio boolean;
  skip text[] := coalesce(g.skip_tasks, '{}');
  off text[] := coalesce(g.disabled_tasks, '{}');
  k text; ok boolean;
  done int := 0; total int := 0; core_done int := 0; core_total int := 0;
  t record;
begin
  select * into st from user_settings where user_id = l.user_id;
  select coalesce(sum(case s.perk when 'gym5' then 5 when 'gym10' then 10 when 'gym15' then 15 else 0 end), 0),
         coalesce(sum(case s.perk when 'cardio5' then 5 when 'cardio10' then 10 when 'cardio15' then 15 else 0 end), 0),
         coalesce(sum(case s.perk when 'pages5' then 5 when 'pages10' then 10 else 0 end), 0),
         coalesce(sum(case s.perk when 'water16' then 16 when 'water32' then 32 else 0 end), 0),
         coalesce(sum(case s.perk when 'study15' then 15 when 'study30' then 30 else 0 end), 0),
         coalesce(sum(case s.perk when 'protein15' then 15 when 'protein25' then 25 else 0 end), 0)
    into b_lift, b_cardio, b_pages, b_water, b_study, b_protein
    from crown_spins s where s.target_id = l.user_id and s.applies_on = l.log_date;
  select coalesce(bool_or(duration_min >= 45 + b_lift and type in ('lifting','calisthenics')), false),
         coalesce(bool_or(duration_min >= 45 + b_cardio and type in ('cardio','running','walking','cycling','swimming','hockey','surfing','sports','other')), false)
    into has_lift, has_cardio
    from workouts w where w.user_id = l.user_id and w.log_date = l.log_date;

  for k, ok in select * from (values
      ('diet',     l.diet_ok),
      ('workout1', has_lift),
      ('workout2', has_cardio),
      ('clean',    l.clean_ok),
      ('water',    l.water_oz >= coalesce(st.water_target_oz, 128) + b_water),
      ('reading',  l.pages_read >= coalesce(st.pages_target, 10) + b_pages and l.proofs ? 'reading'),
      ('study',    l.study_min >= 60 + b_study),
      ('photo',    l.has_photo),
      ('protein',  l.protein_g >= coalesce(st.protein_target, 180) + b_protein),
      ('journal',  l.has_journal)) v(key, ok) loop
    if not (k = any(skip)) then
      core_total := core_total + 1; core_done := core_done + coalesce(ok, false)::int;
    end if;
  end loop;
  done := core_done; total := core_total;
  for k, ok in select * from (values
      ('creatine',  l.creatine and coalesce(st.creatine_enabled, true)),
      ('sleep',     coalesce(l.sleep_hours, 0) >= coalesce(st.sleep_target, 8)),
      ('bed',       l.bed_made and l.proofs ? 'bed'),
      ('no_social', l.no_social_am)) v(key, ok) loop
    if not (k = any(skip) or k = any(off)) and (k <> 'creatine' or coalesce(st.creatine_enabled, true)) then
      total := total + 1; done := done + coalesce(ok, false)::int;
    end if;
  end loop;
  for t in select id from tasks where group_id = g.id loop
    total := total + 1;
    done := done + (coalesce(l.custom ->> t.id::text, 'false') = 'true')::int;
  end loop;

  completion := case when total = 0 then 0 else round(100.0 * done / total, 2) end;
  core_complete := case when coalesce(g.flex, false) or core_total = 0 then total > 0 and done = total
                        else core_done = core_total end;
  return next;
end $$;
revoke execute on function public.squad_score(public.daily_logs, public.groups) from anon, public, authenticated;

-- re-score days of people whose home squad is a side squad
update public.daily_logs set updated_at = now()
where user_id in (select c.user_id from public.challenges c join public.groups g on g.id = c.group_id where g.flex);

notify pgrst, 'reload schema';
