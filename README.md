# DevConnect

Monorepo:

| Folder    | What                                                |
| --------- | --------------------------------------------------- |
| `app/`    | Mobile app — Expo (SDK 58), TypeScript, Expo Router |
| `server/` | API — Node 20, Express 5, Drizzle + Postgres, Redis |

## App

```bash
cd app
npm install
npx expo run:android   # or run:ios — needs a development build (see below)
npx expo start         # once a dev build is installed
```

`react-native-mmkv` (Nitro Modules) is native code that Expo Go doesn't ship, so use a
development build (`npx expo run:*` or `eas build --profile development`) instead of Expo Go.

Scripts (from `app/`): `npm run lint`, `npm run typecheck`, `npm run format`, `npm run format:check`.

Path aliases: `@/components`, `@/features`, `@/lib`, `@/theme` → `app/src/*`.

### API data and mocks

Every screen reads data through TanStack Query hooks in `features/<feature>/api/`. Each feature
is either **mocked** (data from `src/mocks`, no network) or **live** (fetched from the API).
All features are mocked by default.

| Env var (in `app/.env.local`) | Effect                                                                     |
| ----------------------------- | -------------------------------------------------------------------------- |
| `EXPO_PUBLIC_LIVE_FEATURES`   | Comma list (`feed,notifications`) or `all`: these features call the API    |
| `EXPO_PUBLIC_API_URL`         | API base URL. Default: the Metro host on port 3000 (works on a LAN device) |

Features: `feed`, `discover`, `profile`, `social`, `messages`, `notifications`. To flip a feature's
default in code, edit `MOCKED_IN_CODE` in `src/lib/api/config.ts`. Restart Metro with `--clear` after
changing an `EXPO_PUBLIC_*` value.

The query cache is persisted to MMKV for 24 hours (live data only). In Expo Go MMKV isn't
available, so the cache stays in memory. For a web or LAN client on another origin, add it to
the server's `CORS_ORIGINS`.

### Sign-in

Signed-out users only see the `(auth)` screens (Welcome, email sign-in / sign-up, forgot
password). Signed-in users never see them. Firebase Auth (JS SDK) keeps the session: AsyncStorage
on iOS and Android, IndexedDB on web. Copy `app/.env.example` to `app/.env.local` and fill in:

| Env var                                   | Purpose                                                   |
| ----------------------------------------- | --------------------------------------------------------- |
| `EXPO_PUBLIC_FIREBASE_API_KEY`            | Firebase web app config (Project settings > Your apps)    |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID`         | Same project as the server's `FIREBASE_PROJECT_ID`        |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`        | Optional; defaults to `<project>.firebaseapp.com`         |
| `EXPO_PUBLIC_FIREBASE_APP_ID`             | Optional                                                  |
| `EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` | Development: use the Auth emulator, e.g. `127.0.0.1:9099` |
| `EXPO_PUBLIC_GITHUB_CLIENT_ID`            | GitHub OAuth app; its secret goes in `server/.env` only   |

Without the Firebase keys, sign-in is off and development builds show **Browse with mock data** on
the Welcome screen (not persisted across reloads). Sign out from the ⋯ button on your own profile.

In the Firebase console, enable the **Email/Password** and **GitHub** providers. For the GitHub
provider, enter the same OAuth app's client ID and secret.

**GitHub** uses the authorization-code flow with PKCE (expo-auth-session). GitHub requires the
client secret to exchange the code, so the API does it (`POST /auth/github/token`), and the app
signs in to Firebase with the token. Set up a GitHub OAuth app (github.com/settings/developers)
and add both of the app's redirects as its redirect URIs (leave wildcard matching off):

- development or release build: `devconnect://oauth/github`
- web: `http://localhost:8081/oauth/github`

GitHub sign-in doesn't
work in Expo Go, because Expo Go can't receive the `devconnect://` redirect. Use a development
build (`npx expo run:android` / `run:ios`). Email sign-in works everywhere.

To try it without a real project, run the Auth emulator
(`npx firebase-tools emulators:start --only auth --project demo-devconnect`). Then set
`EXPO_PUBLIC_FIREBASE_API_KEY=demo-key`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID=demo-devconnect` and
`EXPO_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`. On a phone, use your computer's LAN
address instead of 127.0.0.1.

### Onboarding

After the first sign-in, an account without a DevConnect profile sees only `/onboarding`:

1. A handle, checked as you type, and a name.
2. At least 3 skills.
3. Open to work, and up to 5 suggested developers to follow.

Finish sends everything in one `POST /users/me` and moves on to the Feed. Nothing is saved before
Finish, and Sign out (step 1) returns to Welcome.

Onboarding follows the `profile` feature flag:

- **Mocked (default):** availability, suggestions and the new profile come from the mock users.
  The profile is saved on the device (AsyncStorage, per Firebase uid), so you onboard once per
  device. The Profile tab then shows it.
- **Live (`EXPO_PUBLIC_LIVE_FEATURES=profile`):** the app asks `GET /users/me` at launch, and a
  403 `PROFILE_REQUIRED` starts onboarding. The answer is cached, so a known profile opens the app
  offline too.

### Profile and settings

With `profile` live, profiles load from the API: the user, their posts (paged), their projects and
the contribution graph (`GET /users/:handle/activity`, counted in the device's time zone).

- **Edit profile** (the button on your profile) changes name, bio, location, website, skills and
  Open to work. Save is optimistic: the profile shows the change and the screen closes at once. If
  `PATCH /users/me` fails, the profile goes back to what's saved and shows "Your profile changes
  weren't saved" with **Edit again**, which reopens the form with what you typed. Leaving with
  unsaved changes asks first.
- **Settings** (the ⋯ on your profile) shows the account (email, sign-in method, handle), the
  notification switches (each saves on its own and flips back if the save fails), Sign out and
  Delete account.
- **Delete account** asks for your password again (GitHub accounts must have signed in within the
  last few minutes) and for your handle. It deletes the profile with `DELETE /users/me`, then the
  Firebase account, and returns to Welcome.

Mocked, edits, switches and deletions are saved on the device instead.

## Server

Needs Node 20+ and Docker.

```bash
cd server
npm install
cp .env.example .env   # then adjust ports/URLs if needed
npm run db:up          # Postgres 16 + Redis 7 in Docker, waits until healthy
npm run db:migrate
npm run db:seed        # optional: load the app's mock data
npm run dev            # http://localhost:3000/health
```

If something already uses port 5432 or 6379 (for example a local PostgreSQL install), change
`POSTGRES_PORT` / `REDIS_PORT` in `.env` and the matching `DATABASE_URL` / `REDIS_URL`.

| Script                                                  | What                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                                           | Start with reload on change (`tsx watch`)                        |
| `npm run build` / `npm start`                           | Compile to `dist/` / run the compiled server                     |
| `npm test`                                              | Vitest + supertest (no database needed)                          |
| `npm run lint` / `npm run typecheck` / `npm run format` | Code checks                                                      |
| `npm run db:up` / `npm run db:down`                     | Start / stop the Docker services (data is kept in volumes)       |
| `npm run db:generate`                                   | Create a migration from changes in `src/db/schema/`              |
| `npm run db:migrate`                                    | Apply pending migrations                                         |
| `npm run db:seed`                                       | Wipe the database and load the app's mock data (`app/src/mocks`) |
| `npm run db:studio`                                     | Browse the database in Drizzle Studio                            |

`GET /health` returns 200 `{ status: "ok", uptime, checks: { db, redis } }`, or 503 with
`status: "degraded"` when Postgres or Redis is unreachable. Every error response has the shape
`{ "error": { "code": "NOT_FOUND", "message": "…" } }`.

### Database

Tables: `users`, `posts`, `follows`, `likes`, `bookmarks`, `reposts`, `comments`, `jobs`,
`notifications`, `projects`, `notification_settings` (see `server/src/db/schema/`). Counts such as followers and likes are computed
from these tables, so seeded numbers are the real interactions between the 9 mock users, not the
round numbers the app's mocks display.

### Auth

The app signs in with Firebase and sends `Authorization: Bearer <Firebase ID token>`. The API
verifies it with `firebase-admin` (only `FIREBASE_PROJECT_ID` is needed) and looks up the
DevConnect profile by `firebase_uid`. `GET /me` returns `{ uid, email, profile }`; `profile` is
`null` until the user has created one.

| Response                  | When                                        |
| ------------------------- | ------------------------------------------- |
| 401 `UNAUTHORIZED`        | No `Authorization` header                   |
| 401 `INVALID_TOKEN`       | Malformed, forged or wrong-project token    |
| 401 `TOKEN_EXPIRED`       | Refresh the token and retry                 |
| 403 `PROFILE_REQUIRED`    | Signed in, but no DevConnect profile yet    |
| 503 `AUTH_NOT_CONFIGURED` | `FIREBASE_PROJECT_ID` is not set            |
| 503 `AUTH_UNAVAILABLE`    | Firebase (or the emulator) can't be reached |

`POST /auth/github/token` (public) takes `{ code, codeVerifier, redirectUri }` from the app's
GitHub OAuth redirect. It exchanges them with `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` and
answers `{ accessToken }`. It returns 503 `GITHUB_NOT_CONFIGURED` when those are unset, 400
`GITHUB_CODE_INVALID` or `GITHUB_REDIRECT_MISMATCH` when GitHub rejects the code, and 502 when
GitHub fails. Nothing is stored.

### Users

| Endpoint                         | Auth      | Answers                                                           |
| -------------------------------- | --------- | ----------------------------------------------------------------- |
| `POST /users/me`                 | signed in | 201 `User`. Creates the profile (onboarding), with first follows  |
| `GET /users/me`                  | profile   | `User`; 403 `PROFILE_REQUIRED` before onboarding                  |
| `PATCH /users/me`                | profile   | `User`. Changes only the fields sent                              |
| `DELETE /users/me`               | profile   | 204. Deletes the profile and everything it owns                   |
| `GET /users/me/settings`         | profile   | Notification switches: `{ likes, comments, mentions, … }`         |
| `PATCH /users/me/settings`       | profile   | All the switches, after changing the ones sent                    |
| `GET /users/:handle`             | public    | `User` (with `isFollowing` when signed in); 404 `USER_NOT_FOUND`  |
| `GET /users/:handle/posts`       | public    | `{ items: Post[], nextCursor }`, newest first (`?cursor=&limit=`) |
| `GET /users/:handle/repos`       | public    | Their `projects` as `Repo[]`, pinned first, then by stars         |
| `GET /users/:handle/activity`    | public    | The contribution graph for `?tz=` (see below)                     |
| `GET /handles/:handle/available` | signed in | `{ handle, available, reason: 'taken' \| 'reserved' \| null }`    |
| `GET /onboarding/suggestions`    | signed in | Up to 5 `FollowSuggestion`s for `?skills=TypeScript,Go`           |

`User` is the app's type (`app/src/lib/types.ts`), with `stats` counted from the tables.
`POST /users/me` takes `{ handle, name, skills, openToWork?, headline?, follow? }`. `skills` needs at
least 3 different entries. `follow` is a list of handles; unknown ones are skipped. Handles are
stored lowercase and must be 3-30 characters of `a-z 0-9 _ .`, starting with a letter or digit,
with no trailing or doubled dot. Some words, such as `me`, `admin` and `settings`, are reserved
(`server/src/lib/handles.ts`; the app keeps a copy in `features/onboarding/handle.ts`).

Conflicts are 409s:

- `HANDLE_TAKEN` or `HANDLE_RESERVED`: also checked at write time, so two people racing for a
  handle can't both get it.
- `PROFILE_EXISTS`: the account already has a profile.

`GET /users/:handle/activity?tz=Asia/Kolkata` returns `{ from, to, counts, levels, total }`:
`counts` has one entry per day for the last 140 days (today last), each the posts, comments and
likes the user made that day in `tz` (an IANA zone; default `UTC`). `levels` maps them to the
graph's 5 shades: 0 stays 0, and other days are scaled against the user's busiest day in quarters
(`server/src/lib/activity.ts`).

Posts use a keyset cursor, so new posts never shift a page; a malformed one is 400
`INVALID_CURSOR`. Settings start all on and are stored only once changed. Deleting a profile
cascades to its posts (and their comments, likes, reposts and bookmarks), follows, projects,
notifications and settings. Jobs it shared stay, without the poster.

None of these endpoints are rate-limited yet. Add a limit to the availability check before launch,
since any signed-in account can probe handles with it.

After pulling this change, run `npm run db:migrate` (adds `projects` and
`notification_settings`) and, optionally, `npm run db:seed` to load the mock projects.

To sign in as the seeded mock user, put your Firebase uid in `SEED_FIREBASE_UID` and run
`npm run db:seed` again.
