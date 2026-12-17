-- Per-class homework record: roster, number of homeworks, and each student's marks.
--
-- One jsonb document on the lớp (mục con) rather than a table of its own: the
-- roster and its marks are only ever read and written together, for one class
-- at a time, and never queried across classes.
--
--   {
--     "students": [{"id": "…", "name": "Nguyễn Trung Nghĩa"}],
--     "count": 8,
--     "marks": {"<student id>": {"2": "graded", "5": "redo"}}
--   }
--
-- A homework with no mark is "chưa nộp", so only "đã chấm" and "chưa nộp lại"
-- are stored.

alter table public.job_activities
  add column if not exists homework jsonb not null default '{}'::jsonb;
