import type { Request, RequestHandler } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';

import { AppError, unauthorized } from '../lib/errors.js';
import { verifyIdToken } from '../lib/firebase.js';
import {
  type AuthProfile,
  findProfileByFirebaseUid,
  setGitHubId,
} from '../services/users.service.js';

/** Who made the request. Set on `req.user` by `requireAuth` and `optionalAuth`. */
export interface AuthUser {
  /** Firebase uid. */
  uid: string;
  email: string | null;
  /** Their DevConnect profile; null until they've created one (sign-up step after Firebase). */
  profile: AuthProfile | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

/** The token from `Authorization: Bearer <token>`, or null when there's no header. */
export function bearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
    throw unauthorized('Expected "Authorization: Bearer <Firebase ID token>"', 'INVALID_TOKEN');
  }
  return token;
}

function firebaseErrorCode(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/** The GitHub account linked to theirs. From the verified token, so nobody can claim another's. */
function githubIdOf(token: DecodedIdToken): string | null {
  const identities = token.firebase?.identities as Record<string, unknown> | undefined;
  const ids = identities?.['github.com'];
  const id: unknown = Array.isArray(ids) ? ids[0] : undefined;
  return typeof id === 'string' && /^\d+$/.test(id) ? id : null;
}

/** Firebase couldn't be reached (Google's key endpoint, or the emulator): retryable, not the client's fault. */
const UNAVAILABLE_CODES = new Set(['app/network-error', 'app/network-timeout']);

async function authenticate(token: string): Promise<AuthUser> {
  let decoded;
  try {
    decoded = await verifyIdToken(token);
  } catch (err) {
    if (err instanceof AppError) throw err;
    const code = firebaseErrorCode(err);
    if (code && UNAVAILABLE_CODES.has(code)) {
      throw new AppError(503, 'AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable', {
        cause: err,
      });
    }
    if (code?.startsWith('auth/')) {
      // The app should refresh the token and retry on TOKEN_EXPIRED; anything else means sign in again.
      throw code === 'auth/id-token-expired'
        ? unauthorized('Your session has expired', 'TOKEN_EXPIRED')
        : unauthorized('Invalid ID token', 'INVALID_TOKEN');
    }
    // Anything else is a bug or misconfiguration: 500, logged in full by the error handler.
    throw err;
  }
  const profile = await findProfileByFirebaseUid(decoded.uid);
  // Here, so people who signed up before this was kept don't have to sign in again.
  const githubId = githubIdOf(decoded);
  if (profile && (profile.githubId ?? null) !== githubId) await setGitHubId(profile.id, githubId);
  return { uid: decoded.uid, email: decoded.email ?? null, profile };
}

/**
 * Rejects requests without a valid Firebase ID token (401) and sets `req.user`.
 * By default the account must also have a DevConnect profile (403 PROFILE_REQUIRED); pass
 * `{ profile: false }` for routes used during sign-up.
 */
export function requireAuth(options: { profile?: boolean } = {}): RequestHandler {
  const profileRequired = options.profile ?? true;
  return async (req, _res, next) => {
    const token = bearerToken(req);
    if (!token) throw unauthorized('Sign in to continue');
    const user = await authenticate(token);
    if (profileRequired && !user.profile) {
      throw new AppError(403, 'PROFILE_REQUIRED', 'Create your profile to continue');
    }
    req.user = user;
    next();
  };
}

/**
 * For public routes that personalise when signed in (feed "liked" state, follow buttons).
 * No header: carries on anonymously. A bad token is still a 401, so the app notices it.
 */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  const token = bearerToken(req);
  if (token) req.user = await authenticate(token);
  next();
};

/** `req.user` on a route behind `requireAuth`. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw new Error('currentUser() called on a route without requireAuth');
  return req.user;
}

/** The signed-in user's profile on a route behind `requireAuth()` (profile required). */
export function currentProfile(req: Request): AuthProfile {
  const { profile } = currentUser(req);
  if (!profile) throw new Error('currentProfile() called on a route that allows no profile');
  return profile;
}
