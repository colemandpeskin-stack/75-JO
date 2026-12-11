-- 0010: the challenge is now 75 days (was 80), and foods can carry
-- calories / carbs / fat from the AI food scanner.
-- Safe to run more than once.

-- ---------------------------------------------------------------------
-- 75-day challenge
-- ---------------------------------------------------------------------
alter table public.challenges drop column if exists end_date;
alter table public.challenges add column end_date date generated always as (start_date + 74) stored;

-- Drop rush dates that now fall after day 75 (bypass the "locked rules" guard for this one fix).
alter table public.groups disable trigger groups_guard;
update public.groups
   set rush_dates = coalesce((select array_agg(d order by d) from unnest(rush_dates) d where d <= start_date + 74), '{}')
 where exists (select 1 from unnest(rush_dates) d where d > start_date + 74);
alter table public.groups enable trigger groups_guard;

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
             where d < new.start_date or d > new.start_date + 74) then
    raise exception 'Rush dates must fall within the 75-day challenge';
  end if;
  if (select count(distinct d) from unnest(new.rush_dates) d) <> cardinality(new.rush_dates) then
    raise exception 'Rush dates must be unique';
  end if;
  return new;
end $$;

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
  if exists (select 1 from unnest(p_rush_dates) d where d < p_start or d > p_start + 74) then
    raise exception 'Rush dates must fall within the 75-day challenge';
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
    raise exception 'Date % is outside your 75-day challenge', d;
  end if;
  if d > public.user_today(uid) then
    raise exception 'You cannot log future days';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Food macros (protein still drives the daily requirement)
-- ---------------------------------------------------------------------
alter table public.nutrition_logs add column if not exists calories int check (calories between 0 and 5000);
alter table public.nutrition_logs add column if not exists carbs_g int check (carbs_g between 0 and 1000);
alter table public.nutrition_logs add column if not exists fat_g int check (fat_g between 0 and 500);
-- allow 0 g protein (e.g. a bowl of fruit you still want on the log)
alter table public.nutrition_logs drop constraint if exists nutrition_logs_protein_g_check;
alter table public.nutrition_logs add constraint nutrition_logs_protein_g_check check (protein_g between 0 and 300);

notify pgrst, 'reload schema';
