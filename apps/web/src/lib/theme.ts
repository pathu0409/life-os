import { useEffect } from 'react';
import { useAuthStore } from './stores';

export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'life-os-theme';

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveIsDark(pref: ThemePreference): boolean {
  return pref === 'dark' || (pref === 'system' && systemPrefersDark());
}

/**
 * Applies the theme to the document and caches the choice in localStorage.
 * The cache is a same-device display cache only (mirrors the pre-hydration
 * inline script in index.html) — `user_metadata.theme` on Supabase remains
 * the source of truth once a session is loaded.
 */
export function applyTheme(pref: ThemePreference): void {
  document.documentElement.classList.toggle('dark', resolveIsDark(pref));
  try {
    localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Storage can be unavailable (private mode, quota) — theme still applies for this load.
  }
}

/** Keeps the document's theme in sync with the signed-in user's saved preference (defaulting to 'system' pre-login). */
export function useThemePreference(): void {
  const themePref = useAuthStore((s) => (s.user?.user_metadata?.theme as ThemePreference | undefined) ?? 'system');

  useEffect(() => {
    applyTheme(themePref);
  }, [themePref]);

  useEffect(() => {
    if (themePref !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyTheme('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [themePref]);
}
