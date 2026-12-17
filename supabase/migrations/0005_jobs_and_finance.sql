-- Life OS — công việc có lương (job/lớp), tính thu nhập, và sổ thu chi
--
-- Run this in the Supabase project's SQL editor (Dashboard → SQL Editor),
-- AFTER 0001 → 0004. Every statement below is safe to re-run (idempotent).

-- 1) Jobs: a paid line of work ("Dạy học", "Grab"). Carries its own colour, so
--    a task attached to a job is displayed by job rather than by category.
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color_preset text,
  custom_color text,
  -- hourly      : rate per hour
  -- per_period  : rate per teaching period ("tiết"), period_minutes long
  -- per_session : flat rate per occurrence
  -- manual      : amount typed in per occurrence (income that varies daily)
  pay_model text not null default 'hourly',
  rate_amount numeric(14, 2),
  period_minutes smallint,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2) Activities within a job — a class, a shift, a route. Rate/period count set
--    here override the job's, so "Lớp 9A1" can pay differently from "Lớp 8B".
create table if not exists public.job_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  name text not null,
  rate_amount numeric(14, 2),
  period_count numeric(6, 2),
  default_duration_minutes integer,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- 3) Money ledger. One table serves three purposes, told apart by which columns
--    are filled:
--      * manual expense        -> kind='expense'
--      * other income          -> kind='income', period_* null
--      * "chốt lương" a period -> kind='income', job_id + period_start/end set,
--                                 is_received flipped once the money arrives.
--    Per-session earnings are NOT stored here — they are computed from the
--    calendar on the fly, so editing a task can never leave the ledger stale.
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  amount numeric(14, 2) not null,
  occurred_on date not null,
  category text,
  note text,
  job_id uuid references public.jobs(id) on delete set null,
  period_start date,
  period_end date,
  is_received boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4) Work + makeup fields on tasks.
alter table public.tasks
  add column if not exists job_id uuid references public.jobs(id) on delete set null,
  add column if not exists activity_id uuid references public.job_activities(id) on delete set null,
  add column if not exists period_count numeric(6, 2),
  add column if not exists earning_override numeric(14, 2),
  add column if not exists is_makeup boolean not null default false,
  add column if not exists detached_from_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jobs_pay_model_check') then
    alter table public.jobs
      add constraint jobs_pay_model_check
      check (pay_model in ('hourly', 'per_period', 'per_session', 'manual'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'transactions_kind_check') then
    alter table public.transactions
      add constraint transactions_kind_check
      check (kind in ('income', 'expense'));
  end if;
end $$;

create index if not exists jobs_user_id_idx on public.jobs (user_id);
create index if not exists job_activities_user_id_idx on public.job_activities (user_id);
create index if not exists job_activities_job_id_idx on public.job_activities (job_id);
create index if not exists transactions_user_id_idx on public.transactions (user_id);
create index if not exists transactions_occurred_on_idx on public.transactions (occurred_on);

alter table public.jobs enable row level security;
alter table public.job_activities enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "jobs_owner" on public.jobs;
create policy "jobs_owner" on public.jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "job_activities_owner" on public.job_activities;
create policy "job_activities_owner" on public.job_activities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "transactions_owner" on public.transactions;
create policy "transactions_owner" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5) Realtime, matching what 0003 did for tasks/categories.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jobs'
  ) then
    alter publication supabase_realtime add table public.jobs;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_activities'
  ) then
    alter publication supabase_realtime add table public.job_activities;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'transactions'
  ) then
    alter publication supabase_realtime add table public.transactions;
  end if;
end $$;
