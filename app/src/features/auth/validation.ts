import type { AuthField } from '@/lib/auth';

/** Firebase's minimum is 6; we ask for 8. */
export const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 50;
// Deliberately loose: Firebase has the final word. This only catches typos like a missing "@".
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthValues = { name: string; email: string; password: string };
export type AuthErrors = Partial<Record<AuthField, string>>;
export type AuthMode = 'sign-in' | 'sign-up';

export function validateEmail(email: string): string | undefined {
  const value = email.trim();
  if (!value) return 'Enter your email.';
  if (!EMAIL.test(value)) return 'Enter a valid email address.';
  return undefined;
}

export function validatePassword(password: string, mode: AuthMode): string | undefined {
  if (!password) return mode === 'sign-in' ? 'Enter your password.' : 'Choose a password.';
  if (mode === 'sign-up' && password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return undefined;
}

export function validateName(name: string): string | undefined {
  const value = name.trim();
  if (!value) return 'Enter your name.';
  if (value.length > MAX_NAME_LENGTH) return `Keep it under ${MAX_NAME_LENGTH} characters.`;
  return undefined;
}

/** Every field's error for the mode; an empty object means the form can be submitted. */
export function validateAuthForm(values: AuthValues, mode: AuthMode): AuthErrors {
  const errors: AuthErrors = {
    email: validateEmail(values.email),
    password: validatePassword(values.password, mode),
    name: mode === 'sign-up' ? validateName(values.name) : undefined,
  };
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as AuthErrors;
}
