-- Life OS — lương tháng, đơn giá dạy bù theo %, và dọn cột chết
--
-- Run this in the Supabase project's SQL editor, AFTER 0001 → 0005.
-- Every statement below is safe to re-run (idempotent).

-- 1) Đơn giá riêng cho buổi dạy bù, tính theo % đơn giá gốc của công việc.
--    NULL = buổi bù ăn đúng đơn giá gốc (hành vi cũ, không cần backfill).
alter table public.jobs
  add column if not exists makeup_rate_percent numeric(6, 2);

-- 2) Lương tháng: rate_amount là số tiền một tháng, và khoảng thời gian còn
--    hưởng lương ('YYYY-MM', NULL = không giới hạn đầu đó).
alter table public.jobs
  add column if not exists salary_start_month text,
  add column if not exists salary_end_month text;

-- 3) Cho phép pay_model = 'monthly'.
do $$
begin
  alter table public.jobs drop constraint if exists jobs_pay_model_check;
  alter table public.jobs
    add constraint jobs_pay_model_check
    check (pay_model in ('hourly', 'per_period', 'per_session', 'manual', 'monthly'));
end $$;

-- 4) Cột chết: được ghi NULL ở mọi nơi và không có đường đọc nào.
alter table public.job_activities
  drop column if exists default_duration_minutes;
