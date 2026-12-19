import { useState, type FormEvent } from 'react';
import { useSession } from './useSession';

interface ForgotPasswordFormProps {
  onBackToSignIn: () => void;
}

export function ForgotPasswordForm({ onBackToSignIn }: ForgotPasswordFormProps) {
  const { requestPasswordReset, error } = useSession();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await requestPasswordReset(email, window.location.origin);
      setSent(true);
    } catch {
      // error already surfaced via the store's `error` field
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Quên mật khẩu</h2>
        <p className="text-xs text-slate-500 mt-1">
          Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.
        </p>
      </div>

      {sent ? (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2 rounded-xl text-xs">
          Đã gửi email đặt lại mật khẩu. Kiểm tra hộp thư (kể cả mục Spam/Quảng cáo).
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="auth-email" className="block text-sm font-semibold mb-1.5">Email</label>
            <input
              id="auth-email"
              name="email"
              autoComplete="email"
              spellCheck={false}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@vidu.com"
              className="w-full px-3.5 py-3 rounded-lg text-sm"
            />
          </div>
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 btn-brand disabled:opacity-60 font-semibold text-sm rounded-xl transition-all"
          >
            Gửi liên kết đặt lại
          </button>
        </form>
      )}

      <button
        type="button"
        onClick={onBackToSignIn}
        className="w-full text-center text-xs text-indigo-600 hover:text-indigo-800 font-semibold"
      >
        Quay lại đăng nhập
      </button>
    </div>
  );
}
