-- Per-occurrence status for tasks.
--
-- A recurring course is ONE row that expands into many sessions, so "buổi 3 đã
-- dạy" cannot be a column on the row. It is a set of dates, exactly like the
-- existing `excluded_dates` — which keeps every read path array-based and
-- avoids a join on the hot calendar render.
--
-- The three states are: absent from both arrays = sắp tới (default),
-- in done_dates = đã xong, in cancelled_dates = nghỉ.
--
-- Note this is NOT the same as `excluded_dates`: an excluded date is removed
-- from the series entirely and never renders, while a cancelled date still
-- shows on the calendar (struck through, worth 0đ) so the history survives.

alter table public.tasks
  add column if not exists done_dates text[] not null default '{}',
  add column if not exists cancelled_dates text[] not null default '{}';
