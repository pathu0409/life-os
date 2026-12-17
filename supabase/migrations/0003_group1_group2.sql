-- Life OS — schema for Nhóm 1 + Nhóm 2 features
--
-- Run this in the Supabase project's SQL editor (Dashboard → SQL Editor),
-- AFTER 0001_init.sql and 0002_category_custom_color.sql.
-- Every statement below is safe to re-run (idempotent).

-- 1) "Delete this occurrence only" for a weekly-recurring task: the row stays,
--    the specific date is excluded when expanding occurrences client-side.
alter table public.tasks
  add column if not exists excluded_dates text[] not null default '{}';

-- 2) Optional weekly time-budget goal per category, used for progress bars.
alter table public.categories
  add column if not exists weekly_goal_minutes integer;

-- 3) Realtime: let clients subscribe to postgres_changes for tasks/categories
--    (each client filters to its own user_id; RLS above already restricts
--    what a given client can actually receive).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'
  ) then
    alter publication supabase_realtime add table public.tasks;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories'
  ) then
    alter publication supabase_realtime add table public.categories;
  end if;
end $$;

-- 4) Avatar photo storage: one public-read bucket, one file per user at
--    "{user_id}/avatar" (fixed name, re-upload overwrites — no orphan files).
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatar_public_read" on storage.objects;
create policy "avatar_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatar_owner_insert" on storage.objects;
create policy "avatar_owner_insert" on storage.objects
  for insert with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatar_owner_update" on storage.objects;
create policy "avatar_owner_update" on storage.objects
  for update using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatar_owner_delete" on storage.objects;
create policy "avatar_owner_delete" on storage.objects
  for delete using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
