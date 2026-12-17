import { useAuthStore } from '../../lib/stores';
import { applyTheme, resolveIsDark, type ThemePreference } from '../../lib/theme';

/** Quick light/dark toggle (bypasses "system") — the full 3-way choice lives in Profile → Preferences. */
export function ThemeToggle() {
  const themePref = useAuthStore((s) => (s.user?.user_metadata?.theme as ThemePreference | undefined) ?? 'system');
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const isDark = resolveIsDark(themePref);

  function handleToggle() {
    const next: ThemePreference = isDark ? 'light' : 'dark';
    applyTheme(next); // instant feedback; persisted to user_metadata in the background
    void updatePreferences({ theme: next });
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
      title={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
    >
      <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`} />
    </button>
  );
}
