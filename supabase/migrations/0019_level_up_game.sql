-- 0019: Level Up is its own game, separate from 75 JO.
--   * No caps and no daily goal: every minute and page you log is XP.
--   * Lifts and cardio are scored separately.
--   * 75 JO posts (day complete, crowns, milestones, …) no longer copy into Level Up squads,
--     and old copies are removed from them. Your own posts, workouts and photos still copy.
-- 75 JO squads are unchanged. Safe to run more than once. Mirrors src/lib/points.ts.
--
--   Lifts                   1 XP per minute
--   Cardio / sports         1 XP per minute
--   Productive work         1 XP per 2 minutes
--   Reading                 2 XP per page
--   Bed made (photo proof)  25 XP
--   Nutrition self-rating   10 XP per star (1–5)
--   Sleep: in bed by 10pm/11pm/midnight 30/20/10 · up by 6am/7am/8am 30/20/10 · 7+ hrs 20

alter table public.daily_logs add column if not exists bedtime time;
alter table public.daily_logs add column if not exists wake_time time;

drop function if exists public.group_points(uuid);
drop function if exists public.points_calc(uuid, date, int, int, boolean, int);
drop function if exists public.points_calc(uuid, date, int, int, boolean, int, numeric, time, time);
create function public.points_calc(
  uid uuid, d date, p_study int, p_pages int, p_bed boolean, p_rating int,
  p_sleep numeric, p_bedtime time, p_wake time
) returns table (lift int, cardio int, work int, reading int, bed int, nutrition int, sleep int, total int)
language plpgsql stable security definer set search_path = public as $$
declare
  bm int; wm int;
begin
  select coalesce(sum(duration_min) filter (where type in ('lifting', 'calisthenics')), 0)::int,
         coalesce(sum(duration_min) filter (where type not in ('lifting', 'calisthenics')), 0)::int
    into lift, cardio
  from workouts where user_id = uid and log_date = d;
  work := greatest(0, coalesce(p_study, 0)) / 2;
  reading := greatest(0, coalesce(p_pages, 0)) * 2;
  bed := case when coalesce(p_bed, false) then 25 else 0 end;
  nutrition := greatest(0, least(5, coalesce(p_rating, 0))) * 10;
  sleep := 0;
  if p_bedtime is not null then
    -- minutes after noon, so 11:30 pm and 12:30 am compare the right way
    bm := ((extract(hour from p_bedtime)::int * 60 + extract(minute from p_bedtime)::int) - 720 + 1440) % 1440;
    sleep := sleep + case when bm <= 600 then 30 when bm <= 660 then 20 when bm <= 720 then 10 else 0 end;
  end if;
  if p_wake is not null then
    wm := extract(hour from p_wake)::int * 60 + extract(minute from p_wake)::int;
    sleep := sleep + case when wm <= 360 then 30 when wm <= 420 then 20 when wm <= 480 then 10 else 0 end;
  end if;
  if coalesce(p_sleep, 0) >= 7 then sleep := sleep + 20; end if;
  total := lift + cardio + work + reading + bed + nutrition + sleep;
  return next;
end $$;
revoke execute on function public.points_calc(uuid, date, int, int, boolean, int, numeric, time, time) from anon, public, authenticated;

-- XP per member per day, counted only from the day they joined the squad (a fresh start).
create function public.group_points(gid uuid)
returns table (user_id uuid, log_date date, lift int, cardio int, work int, reading int, bed int, nutrition int, sleep int, total int)
language sql stable security definer set search_path = public as $$
  select l.user_id, l.log_date, p.lift, p.cardio, p.work, p.reading, p.bed, p.nutrition, p.sleep, p.total
  from daily_logs l
  join group_members m on m.user_id = l.user_id and m.group_id = gid
  left join user_settings s on s.user_id = l.user_id
  cross join lateral public.points_calc(l.user_id, l.log_date, l.study_min, l.pages_read,
                                        l.bed_made and l.proofs ? 'bed', l.nutrition_rating,
                                        l.sleep_hours, l.bedtime, l.wake_time) p
  where public.is_group_member(gid)
    and l.log_date >= (m.joined_at at time zone coalesce(s.timezone, 'UTC'))::date;
$$;
revoke execute on function public.group_points(uuid) from anon, public;
grant execute on function public.group_points(uuid) to authenticated;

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
  pts int := 0;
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
  -- Level Up home (XP, no checklist, no cap): an "active day" is any XP earned
  if coalesce(grp.flex, false) then
    select p.total into pts from public.points_calc(new.user_id, new.log_date, new.study_min, new.pages_read,
                                                    new.bed_made and new.proofs ? 'bed', new.nutrition_rating,
                                                    new.sleep_hours, new.bedtime, new.wake_time) p;
    new.tasks_done := case when pts > 0 then 1 else 0 end;
    new.tasks_total := 1;
    new.completion := case when pts > 0 then 100 else 0 end;
  end if;
  new.core_complete := case when coalesce(grp.flex, false) then pts > 0
                            when core_total = 0 then life_total > 0 and life_done = life_total
                            else core_done = core_total end;
  new.updated_at := now();
  return new;
end $$;

-- Posts: copy to your other squads, but keep 75 JO posts out of Level Up squads.
create or replace function public.posts_mirror()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.meta ? 'mirror_of' then return new; end if;
  insert into posts (group_id, user_id, kind, body, media_path, photo_id, meta, created_at)
  select m.group_id, new.user_id, new.kind, new.body, new.media_path, new.photo_id,
         new.meta || jsonb_build_object('mirror_of', new.id), new.created_at
  from group_members m
  join groups g on g.id = m.group_id
  where m.user_id = new.user_id and m.group_id <> new.group_id
    and (not g.flex or new.kind in ('text', 'workout', 'meal', 'motivation', 'photo'));
  return new;
end $$;

delete from public.posts p
using public.groups g
where g.id = p.group_id and g.flex and p.meta ? 'mirror_of'
  and p.kind not in ('text', 'workout', 'meal', 'motivation', 'photo');

update public.daily_logs set updated_at = now()
where user_id in (select c.user_id from public.challenges c join public.groups g on g.id = c.group_id where g.flex);

notify pgrst, 'reload schema';
