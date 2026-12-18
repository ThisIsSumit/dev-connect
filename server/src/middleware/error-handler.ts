import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

import { isProduction } from '../lib/env.js';
import { AppError, type ErrorBody } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

interface HttpError {
  status: number;
  code: string;
  message: string;
}

/** Errors raised by Express's body parsers carry a `type` and a 4xx `status`. */
function isBodyParserError(err: unknown): err is Error & { type: string; status: number } {
  return (
    err instanceof Error &&
    typeof (err as { type?: unknown }).type === 'string' &&
    typeof (err as { status?: unknown }).status === 'number'
  );
}

function toHttpError(err: unknown): HttpError {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message };
  }
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    const path = issue?.path.join('.');
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: `${path ? `${path}: ` : ''}${issue?.message ?? 'Invalid input'}`,
    };
  }
  if (isBodyParserError(err)) {
    if (err.type === 'entity.parse.failed') {
      return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
    }
    if (err.type === 'entity.too.large') {
      return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
    }
    if (err.status >= 400 && err.status < 500) {
      return { status: err.status, code: 'BAD_REQUEST', message: err.message };
    }
  }
  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: isProduction || !(err instanceof Error) ? 'Something went wrong' : err.message,
  };
}

/** Turns anything thrown or passed to `next(err)` into `{ error: { code, message } }`. */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  // Too late to send our JSON; let Express close the connection.
  if (res.headersSent) {
    next(err);
    return;
  }
  const { status, code, message } = toHttpError(err);
  // 5xx are bugs or outages: log the full error. 4xx are already logged by pino-http.
  // `req.log` comes from pino-http; fall back so this handler can never throw itself.
  if (status >= 500) (req.log ?? logger).error({ err }, 'request failed');
  res.status(status).json({ error: { code, message } } satisfies ErrorBody);
};
