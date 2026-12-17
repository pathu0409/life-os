-- Life OS / Chronos Flow — initial schema
--
-- Run this in the Supabase project's SQL editor (Dashboard → SQL Editor).
--
-- IMPORTANT: the pre-restructure app already created a `tasks` table, but
-- without a `user_id` column. `create table if not exists` below will
-- silently skip a table that already exists — it will NOT add the missing
-- column — and the RLS policy at the bottom will then fail to create
-- ("column user_id does not exist"). Since that old data is known-buggy
-- (duplicate/orphan rows from the pre-restructure upsert bug), drop it
-- first so this script can create the table fresh:
--
--   drop table if exists public.tasks cascade;
--   drop table if exists public.categories cascade;
--
-- Only skip the drop if you have real data in the old `tasks` table you
-- need to keep — in that case add the missing columns by hand instead
-- (`alter table public.tasks add column user_id uuid references auth.users(id);`
-- etc.) and backfill `user_id` for existing rows before enabling RLS.

create extension if not exists pgcrypto;

create table if not exists public.categories (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color_preset text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category_id text references public.categories(id) on delete set null,
  task_date date not null,
  start_time time not null,
  end_time time not null,
  is_recurring boolean not null default false,
  recurrence_end_date date,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists tasks_user_id_idx on public.tasks (user_id);
create index if not exists tasks_task_date_idx on public.tasks (task_date);
create index if not exists categories_user_id_idx on public.categories (user_id);

alter table public.categories enable row level security;
alter table public.tasks enable row level security;

-- Each user can only see/insert/update/delete their own rows.
create policy "categories_owner" on public.categories
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "tasks_owner" on public.tasks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
