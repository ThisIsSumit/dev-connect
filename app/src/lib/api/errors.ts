/** The server's error body: `{ error: { code, message } }` (server/src/middleware/error-handler.ts). */
export type ApiErrorBody = { error: { code: string; message: string } };

/** Codes the client produces itself, when there's no server response to read one from. */
export type ClientErrorCode = 'NETWORK_ERROR' | 'TIMEOUT' | 'BAD_RESPONSE';

/**
 * Every failed API call rejects with this. `status` is the HTTP status, or 0 when the request never
 * got a response (offline, DNS, timeout). `code` is the server's code (`NOT_FOUND`,
 * `PROFILE_REQUIRED`, …) or a ClientErrorCode.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }

  /** No response: offline, unreachable server or timeout. Worth retrying. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** Worth retrying automatically: no response, a server error, a timeout or rate limit. */
  get isRetryable(): boolean {
    return this.status === 0 || this.status >= 500 || this.status === 408 || this.status === 429;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const { error } = value as { error: unknown };
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}

/** A short message to show for any error, API or otherwise. */
export function errorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.isNetworkError) return "Can't reach DevConnect. Check your connection and try again.";
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}
