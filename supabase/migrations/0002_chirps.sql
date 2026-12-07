-- =====================================================================
-- 75 JO — Chirps: friends who aren't participating can roast the squad.
-- Anyone with a squad's chirp link can post (no account). Squad members read
-- them in the app. Writes only go through post_chirp(), which validates and
-- rate-limits. The chirp code is separate from the invite code, so a chirp
-- link never lets someone join.
-- Safe to run more than once.
-- =====================================================================

alter table public.groups add column if not exists chirp_code text;
alter table public.groups add column if not exists chirps_enabled boolean not null default true;
update public.groups set chirp_code = public.gen_invite_code() where chirp_code is null;
alter table public.groups alter column chirp_code set default public.gen_invite_code();
alter table public.groups alter column chirp_code set not null;
do $$ begin
  alter table public.groups add constraint groups_chirp_code_key unique (chirp_code);
exception when duplicate_object or duplicate_table then null; end $$;

create table if not exists public.chirps (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  target_id uuid references public.profiles(id) on delete set null,
  author_name text not null check (char_length(btrim(author_name)) between 1 and 30),
  body text not null check (char_length(btrim(body)) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists chirps_group_idx on public.chirps(group_id, created_at desc);

alter table public.chirps enable row level security;
drop policy if exists chirps_select on public.chirps;
create policy chirps_select on public.chirps for select to authenticated
  using (public.is_group_member(group_id));
drop policy if exists chirps_delete on public.chirps;
create policy chirps_delete on public.chirps for delete to authenticated
  using (public.is_group_admin(group_id) or target_id = auth.uid());
-- no insert/update policies: writes only via post_chirp()
grant select, delete on public.chirps to authenticated;
grant all on public.chirps to service_role;

-- Public view of a squad for its chirp page: names/avatars and recent chirps only.
create or replace function public.chirp_preview(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', g.name,
    'avatar_url', g.avatar_url,
    'enabled', g.chirps_enabled,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'display_name', coalesce(p.display_name, p.username, 'Member'), 'avatar_url', p.avatar_url) order by m.joined_at)
      from group_members m join profiles p on p.id = m.user_id
      where m.group_id = g.id), '[]'::jsonb),
    'chirps', coalesce((
      select jsonb_agg(x order by x->>'created_at' desc) from (
        select jsonb_build_object('id', c.id, 'author_name', c.author_name, 'body', c.body,
                                  'target_name', coalesce(tp.display_name, tp.username), 'created_at', c.created_at) as x
        from chirps c left join profiles tp on tp.id = c.target_id
        where c.group_id = g.id and g.chirps_enabled
        order by c.created_at desc limit 30) s), '[]'::jsonb)
  )
  from groups g where g.chirp_code = upper(btrim(p_code));
$$;

create or replace function public.post_chirp(p_code text, p_name text, p_body text, p_target uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  g groups;
  nm text := btrim(coalesce(p_name, ''));
  bd text := btrim(coalesce(p_body, ''));
  tname text;
begin
  select * into g from groups where chirp_code = upper(btrim(p_code));
  if g.id is null then raise exception 'Chirp link not found'; end if;
  if not g.chirps_enabled then raise exception 'This squad has chirps turned off'; end if;
  if char_length(nm) not between 1 and 30 then raise exception 'Name must be 1–30 characters'; end if;
  if char_length(bd) not between 1 and 280 then raise exception 'Chirp must be 1–280 characters'; end if;
  if p_target is not null and not exists (select 1 from group_members where group_id = g.id and user_id = p_target) then
    raise exception 'That person is not in this squad';
  end if;
  if (select count(*) from chirps where group_id = g.id and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'This squad is getting chirped nonstop — try again in a few minutes';
  end if;
  if (select count(*) from chirps where group_id = g.id and lower(author_name) = lower(nm)
        and created_at > now() - interval '2 minutes') >= 3 then
    raise exception 'Easy — wait a minute before chirping again';
  end if;

  insert into chirps (group_id, target_id, author_name, body) values (g.id, p_target, nm, bd);

  if p_target is not null then
    insert into notifications (user_id, kind, title, body, link)
    values (p_target, 'chirp', nm || ' chirped you 🐦', left(bd, 140), '/feed?tab=chirps');
  else
    insert into notifications (user_id, kind, title, body, link)
    select m.user_id, 'chirp', nm || ' chirped the squad 🐦', left(bd, 140), '/feed?tab=chirps'
    from group_members m where m.group_id = g.id;
  end if;
end $$;

create or replace function public.regenerate_chirp_code(gid uuid)
returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not public.is_group_admin(gid) then raise exception 'Admins only'; end if;
  update groups set chirp_code = public.gen_invite_code() where id = gid returning chirp_code into code;
  return code;
end $$;

revoke execute on function public.chirp_preview(text) from public;
revoke execute on function public.post_chirp(text, text, text, uuid) from public;
revoke execute on function public.regenerate_chirp_code(uuid) from public;
grant execute on function public.chirp_preview(text) to anon, authenticated;
grant execute on function public.post_chirp(text, text, text, uuid) to anon, authenticated;
grant execute on function public.regenerate_chirp_code(uuid) to authenticated;
