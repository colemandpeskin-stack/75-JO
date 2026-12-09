-- =====================================================================
-- 75 JO — remove the crown system completely, add the JO counter.
-- Safe to run more than once, and fine even if the crown SQL was never run.
-- =====================================================================

-- ---- crowns: gone ----
drop trigger if exists daily_logs_crown on public.daily_logs;
drop function if exists public.award_day_crown();
drop function if exists public.award_pending_crown(uuid);
drop function if exists public.sync_day_crown(uuid);
drop function if exists public.spin_crown_wheel(date);
drop function if exists public.give_crown_perk(date, uuid);
drop table if exists public.crown_spins;
drop table if exists public.day_crowns;
delete from public.notifications where kind = 'crown';

-- ---- JO counter: a daily tally the squad can see (not part of the score) ----
alter table public.daily_logs add column if not exists jo_count int not null default 0;
alter table public.daily_logs drop constraint if exists daily_logs_jo_count_check;
alter table public.daily_logs add constraint daily_logs_jo_count_check check (jo_count between 0 and 50);

-- squad stats now include each person's JO tally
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

-- ---- scoring back to the normal rules (no crown extras) ----
create or replace function public.daily_logs_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st user_settings;
  grp groups;
  has_lift boolean; has_cardio boolean; mins int; total_count int; k text;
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

  select coalesce(bool_or(duration_min >= 45 and type in ('lifting','calisthenics')), false),
         coalesce(bool_or(duration_min >= 45 and type in ('cardio','running','walking','cycling','swimming','hockey','surfing','sports','other')), false),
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
             + (new.water_oz >= coalesce(st.water_target_oz, 128))::int
             + (new.pages_read >= coalesce(st.pages_target, 10) and new.proofs ? 'reading')::int
             + (new.study_min >= 60)::int
             + (new.has_photo)::int
             + (new.protein_g >= coalesce(st.protein_target, 180))::int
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

-- re-score recent days so anyone hit with a crown extra gets their normal targets back
update public.daily_logs set updated_at = now() where log_date >= current_date - 2;

notify pgrst, 'reload schema';
