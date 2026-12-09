-- =====================================================================
-- 75 JO — crown wheel v2: the winner spins, then PICKS who takes it.
-- The daily crown winner spins once (server picks, no rerolls), then
-- chooses a squad member who hasn't finished today. That extra work is
-- added to the target's day and they need it to hit 100%.
-- Includes everything from 0005 + 0006. Safe to run more than once.
-- =====================================================================

-- ---- crowns (same as 0005, repeated so this one file is enough) ----
create table if not exists public.day_crowns (
  group_id uuid not null references public.groups(id) on delete cascade,
  log_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  crowned_at timestamptz not null default now(),
  primary key (group_id, log_date)
);
create index if not exists day_crowns_user_idx on public.day_crowns(user_id);

alter table public.day_crowns enable row level security;
drop policy if exists "crowns: members read" on public.day_crowns;
create policy "crowns: members read" on public.day_crowns
  for select to authenticated using (public.is_group_member(group_id));
-- no insert/update/delete policies: only the trigger below writes crowns
grant select on public.day_crowns to authenticated;
grant all on public.day_crowns to service_role;

create or replace function public.award_day_crown()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
  who text;
  won boolean;
begin
  if new.completion < 100 or new.status <> 'normal' then return new; end if;
  -- (no 'just crossed 100' check: if nobody holds today's crown yet, whoever is at 100 takes it)
  -- only today counts: no claiming crowns by back-filling old days
  if new.log_date <> public.user_today(new.user_id) then return new; end if;

  select group_id into gid from challenges where user_id = new.user_id;
  if gid is null then return new; end if;

  insert into day_crowns (group_id, log_date, user_id)
  values (gid, new.log_date, new.user_id)
  on conflict (group_id, log_date) do nothing;
  get diagnostics won = row_count;
  if not won then return new; end if;

  select coalesce(display_name, username, 'Someone') into who from profiles where id = new.user_id;
  insert into notifications (user_id, kind, title, body, link)
  select m.user_id, 'crown', '👑 ' || who || ' took today''s crown', 'First to 100% today. Tomorrow it''s up for grabs again.', '/squad'
  from group_members m where m.group_id = gid and m.user_id <> new.user_id;
  return new;
end $$;

drop trigger if exists daily_logs_crown on public.daily_logs;
create trigger daily_logs_crown after insert or update on public.daily_logs
  for each row execute function public.award_day_crown();

-- Award today's crown if someone is already at 100% but no crown was given
-- (e.g. they finished before this migration existed). Earliest finisher wins.
create or replace function public.award_pending_crown(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  w record;
  who text;
begin
  select l.user_id, l.log_date, l.updated_at into w
    from daily_logs l join challenges c on c.user_id = l.user_id and c.group_id = gid
    where l.completion >= 100 and l.status = 'normal' and l.log_date = public.user_today(l.user_id)
      and not exists (select 1 from day_crowns d where d.group_id = gid and d.log_date = l.log_date)
    order by l.updated_at
    limit 1;
  if w.user_id is null then return; end if;
  insert into day_crowns (group_id, log_date, user_id, crowned_at) values (gid, w.log_date, w.user_id, w.updated_at)
  on conflict (group_id, log_date) do nothing;
  if found then
    select coalesce(display_name, username, 'Someone') into who from profiles where id = w.user_id;
    insert into notifications (user_id, kind, title, body, link)
    select m.user_id, 'crown', '👑 ' || who || ' took today''s crown', 'First to 100% today. Tomorrow it''s up for grabs again.', '/squad'
    from group_members m where m.group_id = gid and m.user_id <> w.user_id;
  end if;
end $$;
revoke execute on function public.award_pending_crown(uuid) from anon, public, authenticated;

-- what the app calls: members only
create or replace function public.sync_day_crown(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.is_group_member(gid) then perform public.award_pending_crown(gid); end if;
end $$;
revoke execute on function public.sync_day_crown(uuid) from anon, public;
grant execute on function public.sync_day_crown(uuid) to authenticated;

-- catch up every squad right now
do $$ declare g record; begin
  for g in select id from groups loop perform public.award_pending_crown(g.id); end loop;
end $$;


-- ---- crown wheel ----
create table if not exists public.crown_spins (
  group_id uuid not null references public.groups(id) on delete cascade,
  won_on date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  perk text not null check (perk in ('cardio5','cardio10','cardio15','gym5','gym10','gym15','pages5','pages10',
                                     'water16','water32','study15','study30','protein15','protein25')),
  applies_on date,
  created_at timestamptz not null default now(),
  primary key (group_id, won_on)
);
-- v2: who the winner handed it to (null until they pick)
alter table public.crown_spins add column if not exists target_id uuid references public.profiles(id) on delete cascade;
alter table public.crown_spins alter column applies_on drop not null;
-- spins from the old version: a tax not yet paid goes back to the winner to hand out; older ones stay on the winner
update public.crown_spins set applies_on = null where target_id is null and applies_on >= current_date;
update public.crown_spins set target_id = user_id where target_id is null and applies_on is not null;
drop index if exists crown_spins_user_idx;
create index if not exists crown_spins_target_idx on public.crown_spins(target_id, applies_on);
alter table public.crown_spins enable row level security;
drop policy if exists "spins: members read" on public.crown_spins;
create policy "spins: members read" on public.crown_spins
  for select to authenticated using (public.is_group_member(group_id));
grant select on public.crown_spins to authenticated;
grant all on public.crown_spins to service_role;

-- Step 1: spin once for a crown you hold. Returns the perk.
create or replace function public.spin_crown_wheel(p_date date)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c day_crowns;
  existing text;
  perks text[] := array['cardio5','cardio10','cardio15','gym5','gym10','gym15','pages5','pages10',
                        'water16','water32','study15','study30','protein15','protein25'];
  pick text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into c from day_crowns where user_id = uid and log_date = p_date;
  if c.user_id is null then raise exception 'Only the crown holder can spin the wheel'; end if;
  select perk into existing from crown_spins where group_id = c.group_id and won_on = p_date;
  if existing is not null then return existing; end if;
  pick := perks[1 + floor(random() * array_length(perks, 1))::int];
  insert into crown_spins (group_id, won_on, user_id, perk) values (c.group_id, p_date, uid, pick);
  return pick;
end $$;
revoke execute on function public.spin_crown_wheel(date) from anon, public;
grant execute on function public.spin_crown_wheel(date) to authenticated;

-- Step 2: hand the result to someone in the squad. Once only.
-- They must not have finished today yet (unless everyone has, then it lands on their tomorrow).
create or replace function public.give_crown_perk(p_date date, p_target uuid)
returns date language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s crown_spins;
  t_today date;
  t_done boolean;
  anyone_left boolean;
  day date;
  who text;
  label text;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  select * into s from crown_spins where user_id = uid and won_on = p_date;
  if s.user_id is null then raise exception 'Spin the crown wheel first'; end if;
  if s.target_id is not null then raise exception 'You already handed this one out'; end if;
  if p_target = uid then raise exception 'Pick someone else in the squad'; end if;
  if not exists (select 1 from group_members where group_id = s.group_id and user_id = p_target) then
    raise exception 'That person isn''t in your squad';
  end if;

  t_today := public.user_today(p_target);
  t_done := exists (select 1 from daily_logs where user_id = p_target and log_date = t_today and completion >= 100);
  if t_done then
    select exists (
      select 1 from group_members m
      where m.group_id = s.group_id and m.user_id <> uid
        and not exists (select 1 from daily_logs l where l.user_id = m.user_id
                        and l.log_date = public.user_today(m.user_id) and l.completion >= 100)
    ) into anyone_left;
    if anyone_left then raise exception 'They already finished today. Pick someone still grinding'; end if;
    day := t_today + 1;
  else
    day := t_today;
  end if;

  update crown_spins set target_id = p_target, applies_on = day where group_id = s.group_id and won_on = p_date;
  -- re-score their day with the extra work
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
          case when day = t_today then 'Crown winner''s pick. It''s added to today, finish it to hit 100%.'
               else 'Crown winner''s pick. It''s added to tomorrow.' end, '/today');
  return day;
end $$;
revoke execute on function public.give_crown_perk(date, uuid) from anon, public;
grant execute on function public.give_crown_perk(date, uuid) to authenticated;

-- Day evaluation (v5): v3 rules plus crown-wheel extras handed to you.
create or replace function public.daily_logs_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st user_settings;
  grp groups;
  has_lift boolean; has_cardio boolean; mins int; total_count int; k text;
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

  new.tasks_done := core_done + life_done;
  new.tasks_total := 10 + life_total;
  new.completion := round(100.0 * new.tasks_done / new.tasks_total, 2);
  new.core_complete := core_done = 10;
  new.updated_at := now();
  return new;
end $$;



notify pgrst, 'reload schema';
