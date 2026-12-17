-- Life OS — schema for Nhóm A + Nhóm B (lịch lặp linh hoạt, sao chép lịch, mẫu lịch trình)
--
-- Run this in the Supabase project's SQL editor (Dashboard → SQL Editor),
-- AFTER 0001_init.sql, 0002_category_custom_color.sql and 0003_group1_group2.sql.
-- Every statement below is safe to re-run (idempotent).

-- 1) Flexible recurrence. Existing rows keep NULL here, which the client reads
--    as "weekly on the anchor date's own weekday" — exactly what those rows
--    already meant — so no backfill is needed.
alter table public.tasks
  add column if not exists recurrence_freq text,
  add column if not exists recurrence_weekdays smallint[],
  add column if not exists recurrence_interval smallint;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'tasks_recurrence_freq_check'
  ) then
    alter table public.tasks
      add constraint tasks_recurrence_freq_check
      check (recurrence_freq is null or recurrence_freq in ('weekly', 'daily'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'tasks_recurrence_interval_check'
  ) then
    alter table public.tasks
      add constraint tasks_recurrence_interval_check
      check (recurrence_interval is null or recurrence_interval between 1 and 365);
  end if;
end $$;

-- 2) Reusable day templates ("Ngày làm việc chuẩn", "Ngày nghỉ"...). `items` is
--    a jsonb array of {title, categoryId, startTime, endTime, notes} — time
--    slots without a date, stamped onto a chosen day by the client.
create table if not exists public.schedule_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists schedule_templates_user_id_idx on public.schedule_templates (user_id);

alter table public.schedule_templates enable row level security;

drop policy if exists "schedule_templates_owner" on public.schedule_templates;
create policy "schedule_templates_owner" on public.schedule_templates
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
