import { useSession } from './auth/useSession';
import { LoginPage } from './auth/LoginPage';
import { ResetPasswordForm } from './auth/ResetPasswordForm';
import { AppShell } from './components/AppShell';
import { Toast } from './components/ui/Toast';
import { useThemePreference } from './lib/theme';

export function App() {
  const { status, passwordRecovery } = useSession();
  useThemePreference();

  return (
    <>
      {status === 'loading' && (
        <div className="flex-1 flex items-center justify-center text-slate-400">
          <i className="fa-solid fa-spinner animate-spin text-2xl" />
        </div>
      )}
      {status !== 'loading' && passwordRecovery && <ResetPasswordForm />}
      {status === 'signed-out' && !passwordRecovery && <LoginPage />}
      {status === 'signed-in' && !passwordRecovery && <AppShell />}
      <Toast />
    </>
  );
}
