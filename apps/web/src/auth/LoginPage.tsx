import { useState, type FormEvent } from 'react';
import { useSession } from './useSession';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { AuthArtwork } from './AuthArtwork';
import { rememberedEmail, rememberLogin } from './rememberLogin';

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
  const [email, setEmail] = useState(() => rememberedEmail() ?? '');
  const [remember, setRemember] = useState(() => rememberedEmail() !== null);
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
        await rememberLogin(remember, email, password);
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
    <div className="auth-page flex-1 flex items-center justify-center px-4 py-20">
      <div className="auth-card w-full max-w-sm md:max-w-4xl md:min-h-[540px] rounded-2xl grid md:grid-cols-[1.3fr_1fr]">
        <AuthArtwork />

        <div className="auth-form flex flex-col justify-center p-7 sm:p-10">
          <div className="flex items-center gap-3 mb-7">
            <div className="tile-brand w-11 h-11 shrink-0 rounded-full flex items-center justify-center">
              <i className="fa-solid fa-hourglass-half" />
            </div>
            <div>
              <h1 className="text-xl font-bold">
                {mode === 'signup' ? 'Chào bạn mới!' : 'Chào bạn!'}
              </h1>
            </div>
          </div>

          {mode === 'forgot' ? (
            <ForgotPasswordForm onBackToSignIn={() => setMode('signin')} />
          ) : (
            <>
            <div className="relative grid grid-cols-2 p-1 mb-5 rounded-full bg-slate-100">
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-[#fff] shadow-md transition-transform duration-300 ${mode === 'signup' ? 'translate-x-full' : ''}`}
              />
              {(['signin', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    setSignupDone(false);
                  }}
                  className={`relative py-2 rounded-full text-sm font-semibold transition-colors ${mode === m ? 'text-indigo-600' : 'text-slate-500'}`}
                >
                  {m === 'signin' ? 'Đăng nhập' : 'Đăng ký'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-email" className="sr-only">Email</label>
                <div className="relative">
                <i className="fa-regular fa-envelope absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                <input
                  id="auth-email"
                  name="email"
                  autoComplete="email"
                  spellCheck={false}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="w-full pl-11 pr-4 py-3 rounded-lg text-sm"
                />
                </div>
              </div>
              <div>
                <label htmlFor="auth-password" className="sr-only">Mật khẩu</label>
                <div className="relative">
                  <i className="fa-solid fa-lock absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400" />
                  <input
                    id="auth-password"
                    name="password"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mật khẩu"
                    className="w-full pl-11 pr-11 py-3 rounded-lg text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-sm`} />
                  </button>
                </div>
                {mode === 'signup' && <p className="text-xs text-slate-500 mt-1.5">Tối thiểu 6 ký tự.</p>}
                {mode === 'signin' && (
                  <div className="flex items-center justify-between mt-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="w-4 h-4 accent-indigo-600"
                      />
                      Lưu mật khẩu
                    </label>
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                )}
              </div>

              {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs space-y-2">
                  <p>{translateAuthError(error)}</p>
                  {isUnconfirmedEmailError(error) && (
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resendState === 'sending' || !email}
                      className="text-indigo-600 hover:text-indigo-800 font-bold underline disabled:opacity-60"
                    >
                      {resendState === 'sent' ? 'Đã gửi lại — kiểm tra hộp thư' : 'Gửi lại email xác nhận'}
                    </button>
                  )}
                </div>
              )}
              {signupDone && !error && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2 rounded-xl text-xs">
                  Đã tạo tài khoản. Kiểm tra email để xác nhận (cả mục Spam/Quảng cáo), sau đó quay lại đăng nhập.
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 btn-success disabled:opacity-60 font-semibold text-sm rounded-full transition-all"
              >
                {mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </button>
            </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
