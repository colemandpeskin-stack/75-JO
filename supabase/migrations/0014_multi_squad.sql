-- 0014: be in more than one squad.
-- Your challenge (start date, rules, rush dates, squad tasks) stays with your
-- "home" squad — the first one you joined. Any other squad you're in sees your
-- progress and stats, and everything you post is copied to all your squads.
-- Safe to run more than once.

-- Creating a second squad no longer moves your challenge into it.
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
  on conflict (user_id) do update set group_id = excluded.group_id, start_date = excluded.start_date
    where challenges.group_id is null;
  update user_settings set active_group_id = g.id where user_id = uid;
  return g;
end $$;

-- Anyone you share a squad with can see your challenge dates and plan.
drop policy if exists "challenges: read self and group-mates" on public.challenges;
create policy "challenges: read self and group-mates" on public.challenges
  for select to authenticated using (user_id = auth.uid() or public.shares_group(user_id));

-- Leaving your home squad moves your challenge to another squad you're in (if any).
create or replace function public.leave_group(gid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  heir uuid;
begin
  if public.is_group_admin(gid) then
    select user_id into heir from group_members
      where group_id = gid and user_id <> uid order by joined_at limit 1;
    if heir is null then
      delete from groups where id = gid;
      return;
    end if;
    update groups set admin_id = heir where id = gid;
    update group_members set role = 'admin' where group_id = gid and user_id = heir;
  end if;
  delete from group_members where group_id = gid and user_id = uid;
  update challenges set group_id = (select group_id from group_members where user_id = uid order by joined_at limit 1)
    where user_id = uid and group_id = gid;
  update user_settings set active_group_id = null where user_id = uid and active_group_id = gid;
end $$;

-- Posts: copy each new post to the author's other squads.
create or replace function public.posts_mirror()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.meta ? 'mirror_of' then return new; end if;
  insert into posts (group_id, user_id, kind, body, media_path, photo_id, meta, created_at)
  select m.group_id, new.user_id, new.kind, new.body, new.media_path, new.photo_id,
         new.meta || jsonb_build_object('mirror_of', new.id), new.created_at
  from group_members m
  where m.user_id = new.user_id and m.group_id <> new.group_id;
  return new;
end $$;
drop trigger if exists posts_mirror on public.posts;
create trigger posts_mirror after insert on public.posts
  for each row execute function public.posts_mirror();

-- Deleting your post deletes its copies too.
create or replace function public.posts_unmirror()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not (old.meta ? 'mirror_of') then
    delete from posts where user_id = old.user_id and meta ->> 'mirror_of' = old.id::text;
  end if;
  return old;
end $$;
drop trigger if exists posts_unmirror on public.posts;
create trigger posts_unmirror after delete on public.posts
  for each row execute function public.posts_unmirror();

notify pgrst, 'reload schema';
