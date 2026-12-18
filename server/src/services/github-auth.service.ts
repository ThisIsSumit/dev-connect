import { env } from '../lib/env.js';
import { AppError, badRequest } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

const TOKEN_URL = 'https://github.com/login/oauth/access_token';
const TIMEOUT_MS = 10_000;

export interface GitHubCodeExchange {
  /** The authorization code GitHub sent to the app's redirect URI. */
  code: string;
  /** PKCE verifier the app generated for this sign-in. */
  codeVerifier: string;
  /** Must equal the redirect_uri the app sent to /login/oauth/authorize. */
  redirectUri: string;
}

/** GitHub answers 200 even on failure, with `error` set instead of `access_token`. */
interface GitHubTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

/**
 * Exchanges a GitHub OAuth code for an access token. GitHub requires the OAuth app's client secret
 * for this, which is why it happens here and not in the app. The app then signs in to Firebase with
 * the token; nothing is stored here.
 */
export async function exchangeGitHubCode(
  input: GitHubCodeExchange,
): Promise<{ accessToken: string }> {
  const clientId = env.GITHUB_CLIENT_ID;
  const clientSecret = env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new AppError(
      503,
      'GITHUB_NOT_CONFIGURED',
      'GitHub sign-in is not configured on the server',
    );
  }

  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: input.code,
        code_verifier: input.codeVerifier,
        redirect_uri: input.redirectUri,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    logger.warn({ err }, 'GitHub token exchange: request failed');
    throw new AppError(502, 'GITHUB_UNAVAILABLE', "Couldn't reach GitHub. Try again.", {
      cause: err,
    });
  }

  const body = (await response.json().catch(() => null)) as GitHubTokenResponse | null;
  if (response.ok && body?.access_token) return { accessToken: body.access_token };

  const error = body?.error;
  // Log GitHub's error code only: never the code, verifier or token.
  logger.warn({ status: response.status, githubError: error }, 'GitHub token exchange rejected');
  switch (error) {
    case 'bad_verification_code':
      throw badRequest(
        'That GitHub sign-in expired or was already used. Try again.',
        'GITHUB_CODE_INVALID',
      );
    case 'redirect_uri_mismatch':
      throw badRequest(
        "The redirect URI doesn't match the GitHub OAuth app's callback URL.",
        'GITHUB_REDIRECT_MISMATCH',
      );
    default:
      throw new AppError(502, 'GITHUB_EXCHANGE_FAILED', 'GitHub sign-in failed. Try again.');
  }
}
