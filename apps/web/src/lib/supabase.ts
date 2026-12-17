import { createSupabaseClient } from '@life-os/core';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_ANON_KEY — kiểm tra apps/web/.env.local');
}

// Session token storage is the browser's own localStorage (supabase-js default) —
// the only thing this app keeps locally; every other piece of data lives in Postgres.
export const supabase = createSupabaseClient({ url, anonKey });
