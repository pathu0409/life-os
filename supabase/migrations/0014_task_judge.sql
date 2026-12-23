-- Marks a session where I judged (giám khảo) instead of teaching.
-- Such a session is paid like any other but is not one of the class's numbered
-- sessions, so it never counts toward "buổi x/N".

alter table public.tasks
  add column if not exists is_judge boolean not null default false;
