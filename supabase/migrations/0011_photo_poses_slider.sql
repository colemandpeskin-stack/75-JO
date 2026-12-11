-- 0011: tag progress photos as relaxed / flexed, and remember which photos
-- the before/after slider uses. Safe to run more than once.
alter table public.photos add column if not exists pose text check (pose in ('relaxed', 'flexed'));
alter table public.user_settings add column if not exists slider jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
