-- Life OS — ba cấp: Danh mục → Mục → Lớp
--
-- Run this in the Supabase project's SQL editor, AFTER 0001 → 0006.
-- Every statement below is safe to re-run (idempotent).
--
-- Trước: Danh mục (việc cá nhân) và Mục có lương là hai hệ song song.
-- Sau:   Danh mục là cấp trên cùng cho MỌI thứ. "Mục" (bảng jobs) nằm dưới một
--        danh mục và có thể có lương hoặc không — Gym, xem phim cũng là mục.
--        Lớp (job_activities) giữ nguyên là cấp ba.

-- 1) Mục thuộc về một danh mục.
--
--    LƯU Ý: categories.id là `text` (id do client sinh, dạng "cat_1712..."),
--    không phải uuid như các bảng khác. Khoá ngoại phải cùng kiểu, nếu không
--    Postgres báo "foreign key constraint cannot be implemented" và cả file
--    dừng lại.
do $$
begin
  -- Bản nháp đầu của file này khai nhầm kiểu uuid; dọn đi nếu lỡ tạo được.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'jobs'
      and column_name = 'category_id'
      and data_type = 'uuid'
  ) then
    alter table public.jobs drop column category_id;
  end if;
end $$;

alter table public.jobs
  add column if not exists category_id text references public.categories(id) on delete set null;

create index if not exists jobs_category_id_idx on public.jobs (category_id);

-- 2) pay_model = 'none' cho mục không sinh thu nhập (Gym, Xem phim...).
do $$
begin
  alter table public.jobs drop constraint if exists jobs_pay_model_check;
  alter table public.jobs
    add constraint jobs_pay_model_check
    check (pay_model in ('none', 'hourly', 'per_period', 'per_session', 'manual', 'monthly'));
end $$;

-- 3) Mọi mục đang có đều là việc có lương, nên xếp chúng vào một danh mục
--    "Công việc". Chỉ tạo khi người dùng chưa có danh mục tên đó.
--
--    categories.id không có default nên phải tự sinh; ghép user_id vào cho
--    duy nhất trên toàn bảng.
insert into public.categories (id, user_id, name, color_preset)
select distinct 'cat_work_' || replace(j.user_id::text, '-', ''), j.user_id, 'Công việc', 'indigo'
from public.jobs j
where j.category_id is null
  and not exists (
    select 1 from public.categories c
    where c.user_id = j.user_id and lower(c.name) = 'công việc'
  )
on conflict (id) do nothing;

update public.jobs j
set category_id = c.id
from public.categories c
where j.category_id is null
  and c.user_id = j.user_id
  and lower(c.name) = 'công việc';

-- 4) Buổi có lương trước đây bỏ trống danh mục vì chỉ mang job_id. Giờ cấp một
--    phải được điền để bộ lọc và thống kê theo danh mục nhìn thấy chúng.
update public.tasks t
set category_id = j.category_id
from public.jobs j
where t.job_id = j.id
  and t.category_id is null
  and j.category_id is not null;
