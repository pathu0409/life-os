import { useState, type FormEvent } from 'react';
import { useSession } from './useSession';
import { ForgotPasswordForm } from './ForgotPasswordForm';

// Supabase auth error `message` strings are in English — translate the ones
// users actually hit so the failure is legible instead of a raw API string.
function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('email not confirmed')) {
    return 'Email chưa được xác nhận. Kiểm tra hộp thư (kể cả mục Spam/Quảng cáo) và bấm vào liên kết xác nhận, hoặc gửi lại email bên dưới.';
  }
  if (m.includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu không đúng.';
  }
  if (m.includes('user already registered') || m.includes('already registered')) {
    return 'Email này đã có tài khoản — hãy đăng nhập thay vì đăng ký lại.';
  }
  if (m.includes('password should be at least')) {
    return 'Mật khẩu quá ngắn — cần tối thiểu 6 ký tự.';
  }
  if (m.includes('rate limit') || m.includes('over_email_send_rate_limit')) {
    return 'Bạn vừa yêu cầu gửi email quá nhiều lần liên tiếp — đợi một chút rồi thử lại.';
  }
  return message;
}

function isUnconfirmedEmailError(message: string): boolean {
  return message.toLowerCase().includes('email not confirmed');
}

type Mode = 'signin' | 'signup' | 'forgot';

export function LoginPage() {
  const { signIn, signUp, error, resendConfirmation } = useSession();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signupDone, setSignupDone] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSignupDone(false);
    setResendState('idle');
    try {
      if (mode === 'signin') {
        await signIn(email, password);
      } else {
        await signUp(email, password);
        setSignupDone(true);
      }
    } catch {
      // error already surfaced via the store's `error` field
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResendState('sending');
    try {
      await resendConfirmation(email);
      setResendState('sent');
    } catch {
      setResendState('idle');
    }
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row">
      <div className="hidden md:flex md:w-1/2 lg:w-3/5 bg-indigo-950 text-white flex-col justify-between p-10 lg:p-16 relative overflow-hidden">
        <div className="absolute -right-24 -top-24 w-72 h-72 bg-indigo-500/25 rounded-full blur-3xl" />
        <div className="absolute -left-16 -bottom-16 w-64 h-64 bg-violet-500/25 rounded-full blur-3xl" />
        <div className="absolute right-1/4 bottom-1/3 w-56 h-56 bg-sky-400/15 rounded-full blur-3xl" />

        <div className="relative z-10">
          <div className="flex items-center space-x-3 mb-16">
            <div className="w-11 h-11 bg-white/10 backdrop-blur rounded-xl flex items-center justify-center border border-white/10">
              <i className="fa-solid fa-hourglass-half text-lg" />
            </div>
            <span className="text-lg font-bold tracking-tight">Life OS</span>
          </div>
          <h2 className="text-3xl lg:text-4xl font-extrabold leading-tight max-w-md text-balance">
            Làm chủ thời gian, vận hành cuộc sống có hệ thống.
          </h2>
          <p className="text-indigo-200 text-sm mt-4 max-w-sm leading-relaxed">
            Lịch tuần, phân tích thời gian và danh mục cá nhân hoá — đồng bộ cloud trên mọi thiết bị.
          </p>
        </div>

        <ul className="relative z-10 space-y-3 text-sm text-indigo-100">
          <li className="flex items-center gap-2">
            <i className="fa-solid fa-check text-emerald-400" /> Lịch tuần &amp; lặp lại thông minh
          </li>
          <li className="flex items-center gap-2">
            <i className="fa-solid fa-check text-emerald-400" /> Báo cáo phân tích thời gian
          </li>
          <li className="flex items-center gap-2">
            <i className="fa-solid fa-check text-emerald-400" /> Dữ liệu đồng bộ cloud theo tài khoản
          </li>
        </ul>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-sm">
          <div className="flex md:hidden items-center justify-center space-x-3 mb-8">
            <div className="tile-brand w-10 h-10 rounded-xl flex items-center justify-center">
              <i className="fa-solid fa-hourglass-half text-lg" />
            </div>
            <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 dark:from-indigo-300 dark:via-violet-300 dark:to-sky-300 bg-clip-text text-transparent">
              Life OS
            </span>
          </div>

          {mode === 'forgot' ? (
            <div className="bg-white dark:bg-slate-900 md:bg-transparent dark:md:bg-transparent rounded-2xl md:rounded-none border md:border-0 border-slate-200 dark:border-slate-800 surface-2 md:bg-none md:shadow-none p-8 md:p-0">
              <ForgotPasswordForm onBackToSignIn={() => setMode('signin')} />
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 md:bg-transparent dark:md:bg-transparent rounded-2xl md:rounded-none border md:border-0 border-slate-200 dark:border-slate-800 surface-2 md:bg-none md:shadow-none p-8 md:p-0">
              <div className="mb-6">
                <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  {mode === 'signin' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">
                  {mode === 'signin' ? 'Đăng nhập để đồng bộ lịch của bạn' : 'Bắt đầu quản lý thời gian với Life OS'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Email</label>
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
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm outline-none transition-all"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="auth-password" className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Mật khẩu</label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => setMode('forgot')}
                        className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold"
                      >
                        Quên mật khẩu?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 pr-10 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                      title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-sm`} />
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400 px-3 py-2 rounded-xl text-xs space-y-2">
                    <p>{translateAuthError(error)}</p>
                    {isUnconfirmedEmailError(error) && (
                      <button
                        type="button"
                        onClick={handleResend}
                        disabled={resendState === 'sending' || !email}
                        className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold underline disabled:opacity-60"
                      >
                        {resendState === 'sent' ? 'Đã gửi lại — kiểm tra hộp thư' : 'Gửi lại email xác nhận'}
                      </button>
                    )}
                  </div>
                )}
                {signupDone && !error && (
                  <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 px-3 py-2 rounded-xl text-xs">
                    Đã tạo tài khoản. Kiểm tra email để xác nhận (cả mục Spam/Quảng cáo), sau đó quay lại đăng nhập.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 btn-brand disabled:opacity-60 font-semibold text-sm rounded-xl transition-all"
                >
                  {mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signin' ? 'signup' : 'signin');
                  setSignupDone(false);
                }}
                className="w-full text-center text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold mt-4"
              >
                {mode === 'signin' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
