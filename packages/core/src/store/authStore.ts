import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import type { SupabaseClient } from '../api/supabaseClient';
import {
  getCurrentSession,
  onAuthStateChange,
  requestPasswordReset,
  resendSignupConfirmation,
  signInWithPassword,
  signOut as signOutApi,
  signUpWithPassword,
  updatePassword,
  updateUserMetadata,
} from '../api/authApi';

export interface AuthState {
  session: Session | null;
  user: User | null;
  status: 'loading' | 'signed-in' | 'signed-out';
  error: string | null;
  /** True once Supabase redirects back for a password-reset link (PASSWORD_RECOVERY event) — the app should show the "set new password" screen instead of the normal calendar. */
  passwordRecovery: boolean;
  /** Loads the current session and subscribes to future changes. Returns an unsubscribe function. */
  init: () => Promise<() => void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string, redirectTo?: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updatePreferences: (data: Record<string, unknown>) => Promise<void>;
  clearPasswordRecovery: () => void;
}

export function createAuthStore(client: SupabaseClient) {
  return create<AuthState>((set) => ({
    session: null,
    user: null,
    status: 'loading',
    error: null,
    passwordRecovery: false,
    init: async () => {
      const session = await getCurrentSession(client);
      set({ session, user: session?.user ?? null, status: session ? 'signed-in' : 'signed-out' });
      return onAuthStateChange(client, (event, nextSession) => {
        set({
          session: nextSession,
          user: nextSession?.user ?? null,
          status: nextSession ? 'signed-in' : 'signed-out',
          ...(event === 'PASSWORD_RECOVERY' ? { passwordRecovery: true } : {}),
        });
      });
    },
    signIn: async (email, password) => {
      set({ error: null });
      try {
        await signInWithPassword(client, email, password);
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },
    signUp: async (email, password) => {
      set({ error: null });
      try {
        await signUpWithPassword(client, email, password);
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },
    signOut: async () => {
      await signOutApi(client);
    },
    resendConfirmation: async (email) => {
      set({ error: null });
      try {
        await resendSignupConfirmation(client, email);
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },
    requestPasswordReset: async (email, redirectTo) => {
      set({ error: null });
      try {
        await requestPasswordReset(client, email, redirectTo);
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },
    updatePassword: async (newPassword) => {
      set({ error: null });
      try {
        await updatePassword(client, newPassword);
        set({ passwordRecovery: false });
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },
    updatePreferences: async (data) => {
      set({ error: null });
      try {
        await updateUserMetadata(client, data);
        const session = await getCurrentSession(client);
        set({ session, user: session?.user ?? null });
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },
    clearPasswordRecovery: () => set({ passwordRecovery: false }),
  }));
}

export type AuthStore = ReturnType<typeof createAuthStore>;
