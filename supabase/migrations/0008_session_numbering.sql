-- Life OS — đếm buổi cho một khoá học
--
-- Run this in the Supabase project's SQL editor, AFTER 0001 → 0007.
-- Every statement below is safe to re-run (idempotent).
--
-- Một lớp ở trung tâm chạy đúng N buổi rồi hết, và mỗi buổi có số thứ tự để
-- biết đang dạy tới đâu. Cả hai đều tuỳ chọn: NULL = hành vi cũ (lặp theo
-- ngày kết thúc, không đánh số).

alter table public.tasks
  -- Chuỗi chạy đúng bao nhiêu buổi. NULL = không giới hạn theo số buổi.
  -- Buổi bị bỏ (excluded_dates) KHÔNG tính, nên nghỉ một buổi thì khoá kéo dài thêm.
  add column if not exists recurrence_count smallint,
  -- Buổi đầu tiên của chuỗi mang số mấy. NULL = không đánh số buổi.
  -- Dạy thay lớp khác từ buổi 5 thì đặt 5, task một lần cũng dùng được.
  add column if not exists session_start_number smallint;
