-- =====================================================================
-- 75 JO — the daily crown.
-- The first squad member to hit 100% (every core AND lifestyle box) on a
-- given day takes that day's crown. Recorded by the server so nobody can
-- fake the timing, and the rest of the squad gets notified.
-- Safe to run more than once.
-- =====================================================================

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
  if tg_op = 'UPDATE' and old.completion >= 100 then return new; end if;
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

notify pgrst, 'reload schema';
