import { useState, type FormEvent } from 'react';
import { useSession } from './useSession';

/** Shown when Supabase redirects back with a PASSWORD_RECOVERY session — replaces the normal app until a new password is set. */
export function ResetPasswordForm() {
  const { updatePassword, error } = useSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (password.length < 6) {
      setLocalError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (password !== confirm) {
      setLocalError('Hai mật khẩu không khớp.');
      return;
    }
    setSubmitting(true);
    try {
      // On success this flips `passwordRecovery` off in the store, and the
      // parent immediately swaps this screen for the normal app.
      await updatePassword(password);
    } catch {
      // error already surfaced via the store's `error` field
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex-1 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2 p-8 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Đặt mật khẩu mới</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Nhập mật khẩu mới cho tài khoản của bạn.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="new-password-1" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Mật khẩu mới
            </label>
            <input
              id="new-password-1"
              name="new-password-1"
              autoComplete="new-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
            />
          </div>
          <div>
            <label htmlFor="new-password-2" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Nhập lại mật khẩu mới
            </label>
            <input
              id="new-password-2"
              name="new-password-2"
              autoComplete="new-password"
              type="password"
              required
              minLength={6}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
            />
          </div>
          {(localError ?? error) && (
            <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400 px-3 py-2 rounded-xl text-xs">
              {localError ?? error}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 btn-brand disabled:opacity-60 font-semibold text-sm rounded-xl transition-all"
          >
            Lưu mật khẩu mới
          </button>
        </form>
      </div>
    </div>
  );
}
