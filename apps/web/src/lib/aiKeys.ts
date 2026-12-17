import { supabase } from './supabase';

/** A Gemini key the user added. The key itself is never sent back to the browser — only its last characters. */
export interface AiKey {
  id: string;
  label: string;
  hint: string;
  status: 'active' | 'exhausted' | 'invalid';
  exhaustedUntil: string | null;
  lastError: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

const COLUMNS = 'id,label,hint,status,exhausted_until,last_error,last_used_at,created_at';

interface Row {
  id: string;
  label: string;
  hint: string;
  status: AiKey['status'];
  exhausted_until: string | null;
  last_error: string | null;
  last_used_at: string | null;
  created_at: string;
}

const fromRow = (r: Row): AiKey => ({
  id: r.id,
  label: r.label,
  hint: r.hint,
  status: r.status,
  exhaustedUntil: r.exhausted_until,
  lastError: r.last_error,
  lastUsedAt: r.last_used_at,
  createdAt: r.created_at,
});

/** What the teacher should read for a key right now: still usable, full until a time, or refused. */
export type KeyState = 'ok' | 'full' | 'invalid';

export function keyState(k: AiKey, now = Date.now()): KeyState {
  if (k.status === 'invalid') return 'invalid';
  if (k.status === 'exhausted' && k.exhaustedUntil && new Date(k.exhaustedUntil).getTime() > now) return 'full';
  return 'ok';
}

export async function listAiKeys(): Promise<AiKey[]> {
  const { data, error } = await supabase.from('ai_api_keys').select(COLUMNS).order('created_at', { ascending: true });
  if (error) throw new Error(friendly(error.message));
  return (data as Row[]).map(fromRow);
}

/** Google AI Studio keys look like "AIza…" (39 characters); a quick check catches pasted-wrong text before saving. */
export function looksLikeGeminiKey(key: string): boolean {
  return /^AIza[0-9A-Za-z_-]{30,}$/.test(key.trim());
}

export async function addAiKey(label: string, rawKey: string): Promise<void> {
  const key = rawKey.trim();
  const { error } = await supabase.from('ai_api_keys').insert({ label: label.trim(), api_key: key, hint: key.slice(-4) });
  if (error) throw new Error(friendly(error.message));
}

export async function removeAiKey(id: string): Promise<void> {
  const { error } = await supabase.from('ai_api_keys').delete().eq('id', id);
  if (error) throw new Error(friendly(error.message));
}

/** Marks a key usable again (e.g. after the quota reset, or to try it once more). */
export async function resetAiKey(id: string): Promise<void> {
  const { error } = await supabase.from('ai_api_keys').update({ status: 'active', exhausted_until: null, last_error: null }).eq('id', id);
  if (error) throw new Error(friendly(error.message));
}

const friendly = (message: string) =>
  /relation .*ai_api_keys.* does not exist|schema cache/i.test(message)
    ? 'Chưa tạo bảng khóa AI trong Supabase — chạy migration 0013_ai_api_keys.sql.'
    : message;
