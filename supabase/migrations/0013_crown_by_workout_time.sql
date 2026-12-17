-- 0013: the daily crown goes by the finish times people enter for their workouts.
-- Finish time = when both the lift and the cardio were done (start time + duration,
-- earliest qualifying one of each), and it only counts once the hour of productive
-- work is logged. Earliest finish in your own local time wins.
-- Safe to run more than once.

-- When were the lift and cardio both finished? (null if either is missing)
create or replace function public.trio_finish_at(uid uuid, d date, b_lift int default 0, b_cardio int default 0)
returns timestamptz language sql stable security definer set search_path = public as $$
  select greatest(
    (select min(w.started_at + make_interval(mins => w.duration_min)) from workouts w
      where w.user_id = uid and w.log_date = d and w.duration_min >= 45 + b_lift
        and w.type in ('lifting','calisthenics')),
    (select min(w.started_at + make_interval(mins => w.duration_min)) from workouts w
      where w.user_id = uid and w.log_date = d and w.duration_min >= 45 + b_cardio
        and w.type in ('cardio','running','walking','cycling','swimming','hockey','surfing','sports','other'))
  );
$$;
revoke execute on function public.trio_finish_at(uuid, date, int, int) from anon, public, authenticated;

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
  new.core_complete := core_done = core_total;
  new.updated_at := now();
  return new;
end $$;

-- A crown locks once nobody can beat it: every other member has finished that day
-- or their own day is over (people can enter an earlier time after the fact).
create or replace function public.crown_leaders(gid uuid)
returns table (log_date date, user_id uuid, local_sec int, final boolean)
language sql stable security definer set search_path = public as $$
  with mem as (
    select m.user_id, (now() at time zone coalesce(s.timezone, 'UTC')) as local_now
    from group_members m left join user_settings s on s.user_id = m.user_id
    where m.group_id = gid
  ),
  lead as (
    select distinct on (l.log_date) l.log_date, l.user_id, l.trio_local_sec
    from daily_logs l join mem on mem.user_id = l.user_id
    where l.trio_local_sec is not null and l.status = 'normal'
    order by l.log_date, l.trio_local_sec, l.trio_done_at
  )
  select lead.log_date, lead.user_id, lead.trio_local_sec,
         not exists (
           select 1 from mem
           where mem.user_id <> lead.user_id
             and not exists (select 1 from daily_logs x where x.user_id = mem.user_id
                             and x.log_date = lead.log_date and x.trio_local_sec is not null)
             and mem.local_now::date <= lead.log_date
         )
  from lead;
$$;
revoke execute on function public.crown_leaders(uuid) from anon, public, authenticated;

-- Re-time every day already logged with the new rule (wheel bonuses included).
do $$ begin perform set_config('app.trio_backfill', 'on', false); end $$;
update public.daily_logs l set
  trio_done_at = f.t,
  trio_local_sec = case when f.t is null then null
    else greatest(0, floor(extract(epoch from (f.t at time zone f.tz) - l.log_date::timestamp))) end
from (
  select x.user_id, x.log_date, coalesce(s.timezone, 'UTC') tz,
         case when x.study_min >= 60 + coalesce(b.study, 0)
              then public.trio_finish_at(x.user_id, x.log_date, coalesce(b.lift, 0)::int, coalesce(b.cardio, 0)::int) end t
  from public.daily_logs x
  left join public.user_settings s on s.user_id = x.user_id
  left join lateral (
    select sum(case sp.perk when 'gym5' then 5 when 'gym10' then 10 when 'gym15' then 15 else 0 end) lift,
           sum(case sp.perk when 'cardio5' then 5 when 'cardio10' then 10 when 'cardio15' then 15 else 0 end) cardio,
           sum(case sp.perk when 'study15' then 15 when 'study30' then 30 else 0 end) study
    from public.crown_spins sp where sp.target_id = x.user_id and sp.applies_on = x.log_date
  ) b on true
) f
where f.user_id = l.user_id and f.log_date = l.log_date
  and l.trio_done_at is distinct from f.t;
do $$ begin perform set_config('app.trio_backfill', '', false); end $$;

notify pgrst, 'reload schema';
