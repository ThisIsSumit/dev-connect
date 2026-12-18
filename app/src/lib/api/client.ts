import { API_URL } from './config';
import { ApiError, isApiErrorBody } from './errors';

/**
 * Returns the signed-in user's Firebase ID token, or null when signed out.
 * Wire it to Firebase once sign-in exists:
 *   setAuthTokenProvider((forceRefresh) => auth.currentUser?.getIdToken(forceRefresh) ?? null)
 * `forceRefresh` is true after the server said the token expired.
 */
export type AuthTokenProvider = (forceRefresh: boolean) => Promise<string | null> | string | null;

let getAuthToken: AuthTokenProvider = () => null;
let onUnauthorized: (error: ApiError) => void = () => {};

export function setAuthTokenProvider(provider: AuthTokenProvider): void {
  getAuthToken = provider;
}

/** Called when the server rejects the session (401 other than an expired token): sign out here. */
export function setUnauthorizedHandler(handler: (error: ApiError) => void): void {
  onUnauthorized = handler;
}

type QueryValue = string | number | boolean | null | undefined;

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Appended as `?key=value`; null and undefined values are left out. */
  query?: Readonly<Record<string, QueryValue>>;
  /** Sent as JSON. */
  body?: unknown;
  /** TanStack Query passes one so leaving a screen cancels its requests. */
  signal?: AbortSignal;
  /** Default 15 s. */
  timeoutMs?: number;
  /** Send the ID token (default). `false` for public endpoints such as /health. */
  auth?: boolean;
};

const DEFAULT_TIMEOUT_MS = 15_000;

// Built by hand: React Native's URL / URLSearchParams polyfills are incomplete.
function buildUrl(path: string, query: RequestOptions['query']): string {
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const pairs = Object.entries(query)
    .filter((entry): entry is [string, string | number | boolean] => entry[1] != null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return pairs.length ? `${url}?${pairs.join('&')}` : url;
}

/** Aborts on the caller's signal or after `timeoutMs`, whichever comes first. */
function withTimeout(signal: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forward = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', forward);
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    done: () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', forward);
    },
  };
}

async function send(
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const timeout = withTimeout(options.signal, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    return await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: timeout.signal,
    });
  } catch (cause) {
    // A cancelled query: rethrow untouched so TanStack Query treats it as a cancellation.
    if (options.signal?.aborted) throw cause;
    if (timeout.timedOut()) throw new ApiError(0, 'TIMEOUT', 'The request timed out', { cause });
    throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed', { cause });
  } finally {
    timeout.done();
  }
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new ApiError(
      response.status,
      'BAD_RESPONSE',
      `Expected JSON from the API (HTTP ${response.status})`,
      { cause },
    );
  }
}

/**
 * Calls the DevConnect API and resolves with the parsed JSON body, typed as `T`.
 * Rejects with an `ApiError` for HTTP errors, network failures and timeouts. An expired ID token is
 * refreshed and the request retried once.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth ?? true;
  let token = useAuth ? await getAuthToken(false) : null;
  let response = await send(path, options, token);
  let body = await readBody(response);

  if (
    useAuth &&
    token &&
    response.status === 401 &&
    isApiErrorBody(body) &&
    body.error.code === 'TOKEN_EXPIRED'
  ) {
    token = await getAuthToken(true);
    response = await send(path, options, token);
    body = await readBody(response);
  }

  if (response.ok) return body as T;

  const error = isApiErrorBody(body)
    ? new ApiError(response.status, body.error.code, body.error.message)
    : new ApiError(response.status, 'BAD_RESPONSE', `HTTP ${response.status}`);
  if (error.status === 401) onUnauthorized(error);
  throw error;
}

/** Shorthands. Paths are relative to API_URL, e.g. `api.get<Post[]>('/feed')`. */
export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};
