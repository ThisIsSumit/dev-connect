import type { RequestHandler, Response } from 'express';
import type { z } from 'zod';

import { AppError } from '../lib/errors.js';

export interface RequestSchemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

export type Validated<S extends RequestSchemas> = {
  [K in keyof S]: S[K] extends z.ZodType ? z.output<S[K]> : never;
};

const PARTS = ['params', 'query', 'body'] as const;

/**
 * Parses `params`, `query` and `body` with the given Zod schemas and stores the results on
 * `res.locals.valid` (Express 5 doesn't allow replacing `req.query`). Read them with `validated`.
 * The first problem becomes a 400 `VALIDATION_ERROR`, e.g. "body.title: Too small: …".
 *
 *   const createPost = { body: z.object({ title: z.string().min(1) }) };
 *   router.post('/', validate(createPost), (req, res) => {
 *     const { body } = validated(res, createPost);
 *   });
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res, next) => {
    const valid: Record<string, unknown> = {};
    for (const part of PARTS) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const issue = result.error.issues[0];
        const path = [part, ...(issue?.path ?? [])].join('.');
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `${path}: ${issue?.message ?? 'Invalid input'}`,
          {
            cause: result.error,
          },
        );
      }
      valid[part] = result.data;
    }
    res.locals['valid'] = valid;
    next();
  };
}

/** The values `validate(schemas)` parsed for this request, typed from the same schemas. */
export function validated<S extends RequestSchemas>(res: Response, _schemas: S): Validated<S> {
  return res.locals['valid'] as Validated<S>;
}
