-- Per-class student feedback (nhận xét học viên), by session.
--
-- One jsonb document on the lớp (mục con), like the homework record: it is read
-- and written for one class at a time and never queried across classes.
--
--   {
--     "sessions": {
--       "3": {"<student id>": {
--         "entries": {"attitude": {"score": 4, "note": "…", "edited": false}},
--         "strengths": "…", "improvements": "…", "advice": "…",
--         "absent": false, "generatedFrom": "<hash>"
--       }}
--     },
--     "classNotes": {"3": {"note": "…", "strengths": "…", "improvements": "…", "advice": "…", "generatedFrom": null}}
--   }

alter table public.job_activities
  add column if not exists feedback jsonb not null default '{}'::jsonb;
