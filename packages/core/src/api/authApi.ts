import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import type { SupabaseClient } from './supabaseClient';

export async function signUpWithPassword(client: SupabaseClient, email: string, password: string) {
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithPassword(client: SupabaseClient, email: string, password: string) {
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function resendSignupConfirmation(client: SupabaseClient, email: string): Promise<void> {
  const { error } = await client.auth.resend({ type: 'signup', email });
  if (error) throw error;
}

export async function signOut(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession(client: SupabaseClient): Promise<Session | null> {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

/** `redirectTo` is where Supabase sends the user after they click the reset link — the app's own reset-password URL. */
export async function requestPasswordReset(client: SupabaseClient, email: string, redirectTo?: string): Promise<void> {
  const { error } = await client.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
  if (error) throw error;
}

export async function updatePassword(client: SupabaseClient, newPassword: string): Promise<void> {
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function updateUserMetadata(client: SupabaseClient, data: Record<string, unknown>): Promise<void> {
  const { error } = await client.auth.updateUser({ data });
  if (error) throw error;
}

export function onAuthStateChange(
  client: SupabaseClient,
  callback: (event: AuthChangeEvent, session: Session | null) => void
) {
  const { data } = client.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}
