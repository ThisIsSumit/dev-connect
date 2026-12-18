import { create } from 'zustand';

/** The parts of a Firebase user the app reads. Kept plain so the store never holds SDK objects. */
export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  /** e.g. ['password'], ['github.com']. */
  providerIds: readonly string[];
};

/**
 * `loading` until Firebase has restored (or not) the saved session; the splash screen stays up
 * until then, so route guards never flash the wrong screen.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  /**
   * Development only, when Firebase isn't configured: browsing the mock data without an account.
   * Not persisted, so a reload returns to Welcome.
   */
  guest: boolean;
  /** Set by the Firebase listener (lib/auth/session.ts): a user signs in, null signs out. */
  setUser: (user: AuthUser | null) => void;
  enterGuest: () => void;
  leaveGuest: () => void;
};

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'loading',
  user: null,
  guest: false,
  setUser: (user) => set({ user, guest: false, status: user ? 'signedIn' : 'signedOut' }),
  enterGuest: () => set({ guest: true, status: 'signedIn' }),
  leaveGuest: () => set({ guest: false, status: 'signedOut' }),
}));

export const useAuthStatus = () => useAuthStore((s) => s.status);
export const useIsSignedIn = () => useAuthStore((s) => s.status === 'signedIn');
export const useAuthUser = () => useAuthStore((s) => s.user);
