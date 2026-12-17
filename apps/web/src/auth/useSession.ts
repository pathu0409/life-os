import { useEffect } from 'react';
import { useAuthStore } from '../lib/stores';

export function useSession() {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const error = useAuthStore((s) => s.error);
  const passwordRecovery = useAuthStore((s) => s.passwordRecovery);
  const signIn = useAuthStore((s) => s.signIn);
  const signUp = useAuthStore((s) => s.signUp);
  const signOut = useAuthStore((s) => s.signOut);
  const init = useAuthStore((s) => s.init);
  const resendConfirmation = useAuthStore((s) => s.resendConfirmation);
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const clearPasswordRecovery = useAuthStore((s) => s.clearPasswordRecovery);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    init().then((fn) => {
      unsubscribe = fn;
    });
    return () => unsubscribe?.();
  }, [init]);

  return {
    status,
    user,
    error,
    passwordRecovery,
    signIn,
    signUp,
    signOut,
    resendConfirmation,
    requestPasswordReset,
    updatePassword,
    clearPasswordRecovery,
  };
}
