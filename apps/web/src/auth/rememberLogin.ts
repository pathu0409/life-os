// "Lưu mật khẩu". The app keeps only the email; the password goes to the
// browser's own password manager, never into localStorage.
const EMAIL_KEY = 'life-os-remember-email';

export function rememberedEmail(): string | null {
  try {
    return localStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
}

export async function rememberLogin(remember: boolean, email: string, password: string): Promise<void> {
  try {
    if (!remember) {
      localStorage.removeItem(EMAIL_KEY);
      return;
    }
    localStorage.setItem(EMAIL_KEY, email);
    // Chrome and Edge can be asked to offer saving; other browsers have no such
    // API and rely on the form's autocomplete attributes.
    const { PasswordCredential } = window as unknown as {
      PasswordCredential?: new (data: { id: string; password: string }) => Credential;
    };
    if (PasswordCredential) {
      await navigator.credentials.store(new PasswordCredential({ id: email, password }));
    }
  } catch {
    // Saving is a convenience: blocked storage must not break signing in.
  }
}
