-- Per-class checklists, ticked per session.
--
-- The list of chores itself belongs to the lớp (mục con): "Nhận xét LMS, nhận
-- xét Zalo, chấm bài tập" is what THIS class owes after every meeting, and a
-- sibling class under the same mục may owe something else entirely.
--
-- The ticks belong to the session, and a recurring course is ONE row holding
-- many sessions — so, exactly like `done_dates`, they are keyed by date rather
-- than stored on the row. A jsonb object rather than another text[] because
-- each date carries a *set* of finished items, not a single flag:
--
--   {"2026-09-18": ["Nhận xét LMS", "Chấm bài tập"]}
--
-- Items are recorded by their own text. Renaming an item in the class's list
-- therefore drops the ticks already made against the old wording, which is the
-- safe direction to fail: a chore wrongly shown as still open costs a second
-- look, while one wrongly shown as done is exactly the miss this is meant to
-- prevent.

alter table public.job_activities
  add column if not exists checklist text[] not null default '{}';

alter table public.tasks
  add column if not exists checklist_done jsonb not null default '{}'::jsonb;
