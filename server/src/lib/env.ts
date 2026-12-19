import { config } from 'dotenv';
import { z } from 'zod';

// Load server/.env when present. Variables already set in the process win, so the shell,
// Docker or a host's dashboard can override anything in the file.
config({ quiet: true });

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const optionalString = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
    REDIS_URL: z.url({ protocol: /^rediss?$/, error: 'must be a redis:// URL' }),
    /** Comma-separated list of browser origins allowed by CORS. Native apps send no Origin. */
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:8081')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    /** Firebase project whose ID tokens the API accepts. Unset: signed-in routes answer 503. */
    FIREBASE_PROJECT_ID: optionalString,
    /**
     * host:port of the Firebase Auth emulator, e.g. 127.0.0.1:9099. firebase-admin reads it from
     * the environment itself; when set it accepts the emulator's unsigned tokens. Never in production.
     */
    FIREBASE_AUTH_EMULATOR_HOST: optionalString,
    /** `npm run db:seed`: your Firebase uid, so signing in makes you the mock "Alex Chen". */
    SEED_FIREBASE_UID: optionalString,
    /**
     * GitHub OAuth app for "Continue with GitHub". The app has the client ID too; the secret stays
     * here (POST /auth/github/token). Unset: that endpoint answers 503 GITHUB_NOT_CONFIGURED.
     */
    GITHUB_CLIENT_ID: optionalString,
    GITHUB_CLIENT_SECRET: optionalString,
    /**
     * Optional token for GitHub's API; any personal access token, no scopes needed. Without one
     * profiles can't show GitHub contributions, and GitHub allows 60 repo lookups an hour per
     * server IP instead of 5,000.
     */
    GITHUB_API_TOKEN: optionalString,
    /**
     * Optional Expo access token, needed only once "Enhanced security for push notifications" is
     * on for the Expo project (expo.dev > Access tokens).
     */
    EXPO_ACCESS_TOKEN: optionalString,
    /**
     * host:port of the Firestore emulator, e.g. 127.0.0.1:8085, to check chat messages there
     * instead of in the real project.
     */
    FIRESTORE_EMULATOR_HOST: optionalString,
    /**
     * Cloudinary account for post images (Cloudinary console > Dashboard). The API signs each
     * upload into the poster's own folder; the secret never leaves the server. Set all three or
     * none. Unset: image uploads and image posts answer 503 IMAGES_NOT_CONFIGURED.
     */
    CLOUDINARY_CLOUD_NAME: optionalString,
    CLOUDINARY_API_KEY: optionalString,
    CLOUDINARY_API_SECRET: optionalString,
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.GITHUB_CLIENT_ID) !== Boolean(env.GITHUB_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: [env.GITHUB_CLIENT_ID ? 'GITHUB_CLIENT_SECRET' : 'GITHUB_CLIENT_ID'],
        message: 'set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET together',
      });
    }
    const cloudinary = [
      'CLOUDINARY_CLOUD_NAME',
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
    ] as const;
    if (cloudinary.some((key) => env[key]) && !cloudinary.every((key) => env[key])) {
      for (const key of cloudinary.filter((key) => !env[key])) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message:
            'set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET together',
        });
      }
    }
    if (env.NODE_ENV !== 'production') return;
    if (!env.FIREBASE_PROJECT_ID) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIREBASE_PROJECT_ID'],
        message: 'required in production',
      });
    }
    if (env.FIREBASE_AUTH_EMULATOR_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIREBASE_AUTH_EMULATOR_HOST'],
        message: 'must not be set in production (it disables token signature checks)',
      });
    }
    if (env.FIRESTORE_EMULATOR_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIRESTORE_EMULATOR_HOST'],
        message: 'must not be set in production',
      });
    }
  });

export type Env = z.output<typeof envSchema>;

/** One line per bad key, e.g. `  - DATABASE_URL: must be a postgres:// URL`. */
export function formatEnvError(error: z.ZodError): string {
  return error.issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
}

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    // The logger depends on env, so report straight to stderr and stop before anything starts.
    process.stderr.write(
      `Invalid environment configuration:\n${formatEnvError(result.error)}\n` +
        'Set these in server/.env (see server/.env.example) or the process environment.\n',
    );
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
