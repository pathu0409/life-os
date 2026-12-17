-- Khóa API AI do người dùng tự quản lý (Gemini).
--
-- Người dùng thêm/xóa khóa trong app (Nhận xét → "Khóa AI"). Hàm generate-feedback đọc khóa bằng service role
-- rồi ghi lại trạng thái: còn dùng được, hết hạn mức đến khi nào, hoặc không hợp lệ.
-- Trình duyệt KHÔNG đọc lại được cột api_key: chỉ thấy phần cuối (hint) và trạng thái.

create table if not exists public.ai_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null default '',
  api_key text not null,
  hint text not null default '',
  status text not null default 'active' check (status in ('active', 'exhausted', 'invalid')),
  exhausted_until timestamptz,
  last_error text,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ai_api_keys_user_id_idx on public.ai_api_keys (user_id, created_at);

alter table public.ai_api_keys enable row level security;

drop policy if exists ai_api_keys_select on public.ai_api_keys;
drop policy if exists ai_api_keys_insert on public.ai_api_keys;
drop policy if exists ai_api_keys_update on public.ai_api_keys;
drop policy if exists ai_api_keys_delete on public.ai_api_keys;
create policy ai_api_keys_select on public.ai_api_keys for select to authenticated using (user_id = auth.uid());
create policy ai_api_keys_insert on public.ai_api_keys for insert to authenticated with check (user_id = auth.uid());
create policy ai_api_keys_update on public.ai_api_keys for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_api_keys_delete on public.ai_api_keys for delete to authenticated using (user_id = auth.uid());

-- The key itself can be written but never read back through the API.
revoke all on public.ai_api_keys from anon, authenticated;
grant select (id, user_id, label, hint, status, exhausted_until, last_error, last_used_at, created_at) on public.ai_api_keys to authenticated;
grant insert (label, api_key, hint) on public.ai_api_keys to authenticated;
grant update (label, status, exhausted_until, last_error) on public.ai_api_keys to authenticated;
grant delete on public.ai_api_keys to authenticated;
