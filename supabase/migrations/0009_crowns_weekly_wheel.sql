-- =====================================================================
-- 75 JO — crowns v3 + weekly punishment wheel + JO counter.
--  * Daily crown: first to finish lift (45) + cardio (45) + 1 hour of
--    productive work, measured on each person's OWN local clock.
--    It's "leading" until nobody can beat it anymore, then it locks.
--  * Every 7th challenge day (7, 14, 21...), whoever has the most locked
--    crowns from the 6 days before spins the wheel (ties: all spin) and
--    hands the extra to someone else. It lands on that person's next day.
--  * JO counter: daily tally the squad can see. Not part of the score.
-- Replaces 0005–0008. Safe to run more than once.
-- =====================================================================

-- ---- old crown pieces ----
drop trigger if exists daily_logs_crown on public.daily_logs;
drop function if exists public.award_day_crown();
drop function if exists public.award_pending_crown(uuid);
drop function if exists public.sync_day_crown(uuid);
drop function if exists public.spin_crown_wheel(date);
drop function if exists public.give_crown_perk(date, uuid);
drop table if exists public.day_crowns;
do $$ begin
  -- the old daily-wheel table had a won_on column; the weekly one doesn't
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'crown_spins' and column_name = 'won_on') then
    drop table public.crown_spins;
  end if;
end $$;
delete from public.notifications where kind = 'crown' and title like '%took today''s crown%';

-- ---- JO counter ----
alter table public.daily_logs add column if not exists jo_count int not null default 0;
alter table public.daily_logs drop constraint if exists daily_logs_jo_count_check;
alter table public.daily_logs add constraint daily_logs_jo_count_check check (jo_count between 0 and 50);

drop function if exists public.group_day_stats(uuid);
create function public.group_day_stats(gid uuid)
returns table (
  user_id uuid, log_date date, completion numeric, core_complete boolean,
  excused boolean, workouts int, workout_minutes int, pages int, jo int
) language sql stable security definer set search_path = public as $$
  select l.user_id, l.log_date, l.completion, l.core_complete,
         l.status = 'excused', l.workout_count, l.workout_minutes, l.pages_read, l.jo_count
  from daily_logs l
  join group_members m on m.user_id = l.user_id and m.group_id = gid
  where public.is_group_member(gid);
$$;
revoke execute on function public.group_day_stats(uuid) from anon, public;
grant execute on function public.group_day_stats(uuid) to authenticated;

-- ---- crown timing columns (written only by the scoring trigger) ----
alter table public.daily_logs add column if not exists trio_done_at timestamptz;
alter table public.daily_logs add column if not exists trio_local_sec int;

-- ---- weekly wheel ----
create table if not exists public.crown_spins (
  group_id uuid not null references public.groups(id) on delete cascade,
  week int not null check (week >= 1),
  user_id uuid not null references public.profiles(id) on delete cascade,
  perk text not null check (perk in ('cardio5','cardio10','cardio15','gym5','gym10','gym15','pages5','pages10',
                                     'water16','water32','study15','study30','protein15','protein25')),
  target_id uuid references public.profiles(id) on delete cascade,
  applies_on date,
  created_at timestamptz not null default now(),
  primary key (group_id, week, user_id)
);
create index if not exists crown_spins_target_idx on public.crown_spins(target_id, applies_on);
alter table public.crown_spins enable row level security;
drop policy if exists "spins: members read" on public.crown_spins;
create policy "spins: members read" on public.crown_spins
  for select to authenticated using (public.is_group_member(group_id));
grant select on public.crown_spins to authenticated;
grant all on public.crown_spins to service_role;

-- Daily crown leader per date + whether it's locked.
-- Locked = every other member has either already finished that day (slower) or is
-- already past the leader's local finish time on that date, so nobody can beat it.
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
             and extract(epoch from mem.local_now - lead.log_date::timestamp) < lead.trio_local_sec
         )
  from lead;
$$;
revoke execute on function public.crown_leaders(uuid) from anon, public, authenticated;

create or replace function public.group_crowns(gid uuid)
returns table (log_date date, user_id uuid, local_sec int, final boolean)
language sql stable security definer set search_path = public as $$
  select * from public.crown_leaders(gid) where public.is_group_member(gid);
$$;
revoke execute on function public.group_crowns(uuid) from anon, public;
grant execute on function public.group_crowns(uuid) to authenticated;

-- Spin the weekly wheel (week 1 = spin on day 7, counting days 1–6; week 2 = day 14, counting days 7–13; ...)
create or replace function public.spin_crown_wheel(p_week int)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  g groups;
  spin_day date; w_from date; w_to date;
  maxc int; mine int;
  existing text; pick text;
  perks text[] := array['cardio5','cardio10','cardio15','gym5','gym10','gym15','pages5','pages10',
                        'water16','water32','study15','study30','protein15','protein25'];
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select gr.* into g from challenges c join groups gr on gr.id = c.group_id where c.user_id = uid;
  if g.id is null then raise exception 'Join a squad first'; end if;
  if p_week is null or p_week < 1 then raise exception 'Invalid week'; end if;

  select perk into existing from crown_spins where group_id = g.id and week = p_week and user_id = uid;
  if existing is not null then return existing; end if;

  spin_day := g.start_date + (7 * p_week - 1);
  w_to := spin_day - 1;
  w_from := greatest(g.start_date, spin_day - 7);
  if public.user_today(uid) < spin_day then
    raise exception 'The wheel opens on day %', 7 * p_week;
  end if;
  -- every crown in the window has to be locked in first
  -- (a day with no crown yet is only settled once that day is over for everyone)
  if exists (select 1 from generate_series(w_from, w_to, interval '1 day') d
             where not exists (select 1 from crown_leaders(g.id) c where c.log_date = d::date)
               and exists (select 1 from group_members m where m.group_id = g.id and public.user_today(m.user_id) <= d::date))
     or exists (select 1 from crown_leaders(g.id) c where c.log_date between w_from and w_to and not c.final) then
    raise exception 'Still waiting for this week''s last crown to lock in';
  end if;

  select max(n), max(n) filter (where cu = uid) into maxc, mine
  from (select c.user_id cu, count(*) n from crown_leaders(g.id) c where c.log_date between w_from and w_to group by c.user_id) t;
  if coalesce(maxc, 0) = 0 or coalesce(mine, 0) < maxc then
    raise exception 'Only the person with the most crowns this week spins the wheel';
  end if;

  pick := perks[1 + floor(random() * array_length(perks, 1))::int];
  insert into crown_spins (group_id, week, user_id, perk) values (g.id, p_week, uid, pick);
  return pick;
end $$;
revoke execute on function public.spin_crown_wheel(int) from anon, public;
grant execute on function public.spin_crown_wheel(int) to authenticated;

-- Hand your spin to someone else. Lands on their next day after the spin day.
create or replace function public.give_crown_perk(p_week int, p_target uuid)
returns date language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  g groups;
  s crown_spins;
  day date;
  who text; label text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select gr.* into g from challenges c join groups gr on gr.id = c.group_id where c.user_id = uid;
  select * into s from crown_spins where group_id = g.id and week = p_week and user_id = uid;
  if s.user_id is null then raise exception 'Spin the wheel first'; end if;
  if s.target_id is not null then raise exception 'You already handed this one out'; end if;
  if p_target = uid then raise exception 'Pick someone else in the squad'; end if;
  if not exists (select 1 from group_members where group_id = g.id and user_id = p_target) then
    raise exception 'That person isn''t in your squad';
  end if;

  -- the day after the spin day, or their next day if that's already started... and never a day they've already finished
  day := greatest(g.start_date + 7 * p_week, public.user_today(p_target) + 1);
  if exists (select 1 from daily_logs where user_id = p_target and log_date = day and completion >= 100) then day := day + 1; end if;

  update crown_spins set target_id = p_target, applies_on = day where group_id = g.id and week = p_week and user_id = uid;
  update daily_logs set updated_at = now() where user_id = p_target and log_date = day;

  select coalesce(display_name, username, 'Someone') into who from profiles where id = uid;
  label := case s.perk
    when 'cardio5' then '+5 min cardio' when 'cardio10' then '+10 min cardio' when 'cardio15' then '+15 min cardio'
    when 'gym5' then '+5 min lift' when 'gym10' then '+10 min lift' when 'gym15' then '+15 min lift'
    when 'pages5' then '+5 pages' when 'pages10' then '+10 pages'
    when 'water16' then '+16 oz water' when 'water32' then '+32 oz water'
    when 'study15' then '+15 min study' when 'study30' then '+30 min study'
    when 'protein15' then '+15 g protein' when 'protein25' then '+25 g protein' else s.perk end;
  insert into notifications (user_id, kind, title, body, link)
  values (p_target, 'crown', '👑 ' || who || ' hit you with ' || label,
          'Week ' || p_week || ' crown wheel. It''s added to your goals on ' || to_char(day, 'Dy Mon FMDD') || '.', '/today');
  return day;
end $$;
revoke execute on function public.give_crown_perk(int, uuid) from anon, public;
grant execute on function public.give_crown_perk(int, uuid) to authenticated;

-- Day evaluation (v6): v3 rules + weekly-wheel extras handed to you + crown timing.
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

  -- 10 core requirements
  core_done := (new.diet_ok)::int
             + (has_lift)::int
             + (has_cardio)::int
             + (new.clean_ok)::int
             + (new.water_oz >= coalesce(st.water_target_oz, 128) + b_water)::int
             + (new.pages_read >= coalesce(st.pages_target, 10) + b_pages and new.proofs ? 'reading')::int
             + (new.study_min >= 60 + b_study)::int
             + (new.has_photo)::int
             + (new.protein_g >= coalesce(st.protein_target, 180) + b_protein)::int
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
  new.tasks_total := 10 + life_total;
  new.completion := round(100.0 * new.tasks_done / new.tasks_total, 2);
  new.core_complete := core_done = 10;
  new.updated_at := now();
  return new;
end $$;




-- ---- backfill crown timing for days already logged ----
-- Best estimate of when the trio got done: the last workout logged that day
-- (capped at the end of that day if it was logged later).
do $$ begin perform set_config('app.trio_backfill', 'on', false); end $$;
update public.daily_logs l set
  trio_done_at = w.t,
  trio_local_sec = floor(extract(epoch from (w.t at time zone coalesce(s.timezone, 'UTC')) - l.log_date::timestamp))
from (select user_id, log_date, max(created_at) t from public.workouts group by user_id, log_date) w,
     public.user_settings s
where w.user_id = l.user_id and w.log_date = l.log_date and s.user_id = l.user_id
  and l.trio_done_at is null
  and exists (select 1 from public.workouts x where x.user_id = l.user_id and x.log_date = l.log_date and x.duration_min >= 45 and x.type in ('lifting','calisthenics'))
  and exists (select 1 from public.workouts x where x.user_id = l.user_id and x.log_date = l.log_date and x.duration_min >= 45 and x.type in ('cardio','running','walking','cycling','swimming','hockey','surfing','sports','other'))
  and l.study_min >= 60;
do $$ begin perform set_config('app.trio_backfill', '', false); end $$;

notify pgrst, 'reload schema';
