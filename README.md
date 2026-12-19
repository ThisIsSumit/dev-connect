# DevConnect

Monorepo:

| Folder      | What                                                      |
| ----------- | --------------------------------------------------------- |
| `app/`      | Mobile app — Expo (SDK 58), TypeScript, Expo Router       |
| `server/`   | API — Node 20, Express 5, Drizzle + Postgres, Redis       |
| `firebase/` | Firestore security rules and indexes for chat, with tests |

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

Features: `feed`, `discover`, `jobs`, `profile`, `social`, `messages`, `notifications`, `posts`. The API has no
endpoints for `jobs` yet, so leave it out (and don't use `all`). `messages` uses Firestore
(see [Messages](#messages)). To flip a
feature's default in code, edit `MOCKED_IN_CODE` in `src/lib/api/config.ts`. Restart Metro with `--clear` after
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
| `EXPO_PUBLIC_FIRESTORE_EMULATOR_HOST`     | Development: use the Firestore emulator for chat          |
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

Finish sends everything in one `POST /users/me` and moves on to the Feed, where the phone asks whether
DevConnect may send notifications (see [Push notifications](#push-notifications)). Nothing is saved before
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
the contribution graph (`GET /users/:handle/activity`): your GitHub contributions if you sign in with GitHub.

- **Edit profile** (the button on your profile) changes name, bio, location, website, skills and
  Open to work. Save is optimistic: the profile shows the change and the screen closes at once. If
  `PATCH /users/me` fails, the profile goes back to what's saved and shows "Your profile changes
  weren't saved" with **Edit again**, which reopens the form with what you typed. Leaving with
  unsaved changes asks first.
- **Photo and cover:** tap your photo, or the image button on the cover, to pick a new one. Edit
  profile can also remove them. The image shows at once and is saved straight away, not with Save; if
  that fails, the old one comes back and a toast says why. Photos are cut to 400 × 400 and covers to
  at most 1500 wide, and go to Cloudinary (see [Posts](#posts)). Avatars show the photo
  everywhere, and the initials if it can't be loaded.
- **Settings** (the ⋯ on your profile) shows the account (email, sign-in method, handle), the
  notification switches (each saves on its own and flips back if the save fails), Sign out and
  Delete account.
- **Delete account** asks for your password again (GitHub accounts must have signed in within the
  last few minutes) and for your handle. It deletes the profile (and its photo and cover) with
  `DELETE /users/me`, then the
  Firebase account, and returns to Welcome.

Mocked, edits, switches and deletions are saved on the device instead.

### New post

The composer (`/post/new`, a full-screen modal) opens from the feed's prompt, or from its code
button with a code block ready. It has a 500-character text, tags (up to 5), and one
attachment:

- **Code:** a language, an optional file name and the code (up to 5,000 characters).
- **Image:** one image from the photo library. It is resized so the longer side is at most 1600px,
  saved as JPEG, and uploaded to Cloudinary (`posts/<uid>/`) with a progress bar. It can have alt
  text.
- **GitHub repo:** `owner/repo` or any github.com link. The API looks it up and the card shows its
  description, language and stars.

Post stays disabled until the post is valid: there is text, the code isn't empty, the image has
uploaded and the repo was found. Posting is optimistic. The post goes on top of For you and your
profile, and the composer closes. If `POST /posts` fails (for example 429 after 10 posts in a
minute), the post is taken off again and the feed shows "Your post wasn't posted" with **Edit**,
which reopens the composer with everything you wrote. Closing a started post asks first.

Posting follows the `posts` feature flag. Mocked, uploads, repo lookups and new posts stay on the
device. Live, images also need a Cloudinary account on the server (see [Posts](#posts)). The app
asks the API to sign each upload, then sends the file straight to Cloudinary, so it needs no keys
of its own.

### Feed

The feed has three tabs: For you, Following and Q&A. Each loads 20 posts at a time as you scroll.

- **Loading:** four placeholder posts while the first page loads, and one at the bottom while the
  next page loads.
- **Refreshing:** pull down to reload from the top (on phones; the web has no pull gesture). Only
  the first page is fetched again, and For you is ranked again.
- **New posts:** while the feed is on screen, the app asks every minute how many posts arrived
  since it loaded. When there are some, a "3 new posts" pill floats over the top of the list.
  Tapping it scrolls up and refreshes.
- **Empty and error states:** each tab has its own empty message. Following also has a **Find
  developers** button that opens Discover. If the first page fails, the tab shows the error with
  **Try again**. If a later page or a refresh fails, a Retry row appears and the posts already
  loaded stay.

The feed follows the `feed` feature flag. Mocked, it filters the mock posts and never shows the
pill.

### Likes, comments and bookmarks

- **Like, repost, bookmark:** the button changes at once, on every screen that shows the post.
  Liking plays a short pop (skipped when the system asks for reduced motion) and a light haptic
  tap on phones. If the API refuses, the button goes back and a toast says why. Bookmarking says
  "Saved to bookmarks" or "Removed from bookmarks".
- **Post screen** (`/post/[id]`): tap a post to open it with its comments, oldest first. The
  comment button opens it with the reply box focused. The box sits above the keyboard. A new
  comment shows straight away (marked "sending…") and raises the comment count everywhere. If it
  fails, it's taken off, a toast says why, and the text goes back in the box.
- **Bookmarks** (`/bookmarks`): the bookmark button at the top of your own profile. Removing a
  bookmark there takes the post off the list.
- **Copy code:** Copy on a code block puts the code on the clipboard and shows "Copied to
  clipboard".

All of this follows the `posts` feature flag (likes used to follow `feed`). Mocked, nothing is sent
and the mock posts have a few comments. Live, the API also needs `npm run db:migrate` (see
[Likes, comments and bookmarks](#likes-comments-and-bookmarks-1)).

### Following people

- **Follow buttons** are on Discover, profiles, notifications ("Follow back" when someone follows
  you) and the lists below. The button, their follower count and your following count change at
  once, on every screen. If the API refuses, they go back and a toast says why. Quick taps on one
  person are sent in order, so the last one wins.
- **Lists** (`/user/[handle]/followers` and `/following`): tap the counts on a profile. Most recent
  first, 20 at a time. Someone you unfollow in your own list keeps their row until you reopen it,
  so you can undo it.

This follows the `social` feature flag. While `notifications` or `discover` is mocked, the people on that
screen don't exist in the API, so following them stays on the device even with `social` live.

### Discover and search

- **Discover** shows developers to follow, this week's trending tags and jobs. Jobs are still mock
  data. Pull down to refresh (on phones).
- **Search:** tapping the field shows your recent searches. Typing searches after a 300 ms pause,
  in People, Posts and Tags tabs; only the open tab asks the API. Cancel, or Android's back button,
  leaves the search.
- **Recent searches** are the last 10 you submitted or opened a result from. They stay on the
  device, separately for each account, and go when the account is deleted.
- **Filter chips** apply to Discover and to search results. React Native, TypeScript, Rust and Go
  match skills and tags. Open to work matches people with that switch on. Remote matches the word
  "remote" in a headline, bio, location, post or tag (and remote jobs).
- **Tag feed** (`/tag/[tag]`): every post with a tag, newest first. Tap a tag anywhere to open it:
  on a post, in Trending or in search results.

Discover and search follow the `discover` feature flag, and tag feeds follow `feed`.

### Messages

With `messages` in `EXPO_PUBLIC_LIVE_FEATURES`, the inbox and chats are live from Firestore. Names and
photos still come from the API. Before turning it on, create the database and
[deploy the rules](#deploying-the-rules).

- **Inbox:** your latest 100 conversations, most recent first, with unread counts. Swipe a row left to
  mute it: it stops counting in the tab badge and stops sending push notifications. Only you can see that it's
  muted.
- **Starting a chat:** Message on a profile opens the conversation. It's created with the first
  message.
- **Sending:** a message shows at once as "Sending…". Offline, it goes out when you're back. If it's
  refused, or the app closes before it's sent, it says "Not sent" with Retry and Delete, also after a
  restart. A message can't arrive twice.
- **Code, repos and images:** `<>` opens the code editor. A link to a GitHub repository turns into a
  card, with the rest of the text as its caption. Images are uploaded to Cloudinary, like avatars.
- **History:** the newest 30 messages are live; scrolling up loads 30 more at a time.
- **Seen:** a chat is marked read while it's open on screen. Your newest message then says "Seen" with
  the time.
- **Online, last seen and typing:** the app reports itself every 2 minutes while it's open, so after a
  crash someone can look online for up to 5 minutes. "typing…" goes 3 seconds after the last key. Any
  signed-in account can read when you were last online.

To try it locally, also run the Firestore emulator (`npx firebase-tools emulators:start --only
auth,firestore --project demo-devconnect` from `firebase/`) and set
`EXPO_PUBLIC_FIRESTORE_EMULATOR_HOST=127.0.0.1:8085`.

Seeded people can only be messaged after running `npm run db:seed` again (it wipes the database).

### Push notifications

With `notifications` in `EXPO_PUBLIC_LIVE_FEATURES`, the phone shows likes, comments, reposts, follows,
mentions, messages and job matches, also when the app is closed.

- **Permission** is asked once, after onboarding. Accounts that already have a profile turn it on in
  Settings: while the phone doesn't allow notifications, there is a "Notifications on this phone" row.
- **Tapping one** opens the post, profile or chat it's about (Discover for a job) and marks it read.
- **Signing out** stops them on that phone.
- **Settings** has a switch per kind. A kind that's off isn't in the Notifications list either. Messages
  are never in that list: the Messages tab has them.

This needs a real phone (or an emulator with Google Play) and a development build. Expo Go on Android can't
receive push notifications, and the web version never asks. One-time setup for Android:

1. From `app/`, run `npx eas-cli login` and `npx eas-cli init`. This writes the project id to `app.json`,
   and without it no phone can register. (Done for this project.)
2. In the Firebase console, open Project settings > Your apps and add an Android app with the package name in
   `app.json` (`expo.android.package`). Download `google-services.json` into `app/`. (Done too. If you change
   the package name, do this again.)
3. In Project settings > Service accounts, generate a new private key. Upload it on
   [expo.dev](https://expo.dev) (your project > Credentials > Android > FCM V1 service account key) or with
   `npx eas-cli credentials`. The key gives full access to the Firebase project: keep it out of the repository.
4. Make a development build and install it: `npx eas-cli build --profile development --platform android` builds it
   in the cloud, or `npx expo run:android` with Android Studio. Changes to the native setup need a new
   build.
5. Start Metro with `npx expo start` and open the installed DevConnect app on the same Wi-Fi.

The API needs no key. Keep the worker running (`npm run worker` in `server/`), since it sends them. An iPhone
also needs a paid Apple developer account.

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
npm run worker         # in a second terminal: background jobs (or `npm run worker:up` in Docker)
```

If something already uses port 5432 or 6379 (for example a local PostgreSQL install), change
`POSTGRES_PORT` / `REDIS_PORT` in `.env` and the matching `DATABASE_URL` / `REDIS_URL`.

| Script                                                  | What                                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                                           | Start with reload on change (`tsx watch`)                        |
| `npm run worker`                                        | Run background jobs, with reload on change                       |
| `npm run worker:up`                                     | The same in Docker, built from `server/Dockerfile`               |
| `npm run jobs:dead` / `npm run jobs:retry`              | List the jobs that failed every attempt / put them back          |
| `npm run build` / `npm start` / `npm run start:worker`  | Compile to `dist/` / run the compiled server / worker            |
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

### Background jobs

The API never does slow work itself: it adds a job to a [BullMQ](https://docs.bullmq.io) queue in
Redis, and a separate process (`server/src/jobs/worker.ts`) runs it. Jobs wait in Redis until a
worker is running, so without one nobody gets notifications, new posts don't reach Following feeds
that are already cached, and old images stay on Cloudinary.

| Queue           | Added by                                                 | What the worker does                                                              |
| --------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `feed-fanout`   | `POST /posts`                                            | Puts the post into the followers' Following caches                                |
| `notifications` | Likes, reposts, comments, follows, mentions and messages | Saves a `notifications` row and pushes it to the phone, unless the setting is off |
| `media`         | Replaced or removed images, deleted profiles             | Deletes the image from Cloudinary, unless it's in use                             |

- A job that fails is retried 3 times, after 5, 10 and 20 seconds. Then it moves to the `dead-letter`
  list with its error. `npm run jobs:dead` shows the list and `npm run jobs:retry` puts everything
  on it back, once the cause is fixed.
- Running a job twice gives the same result as running it once. Jobs carry only ids, and the worker reads the
  rest from Postgres: a like that was taken back before its job ran notifies nobody. Liking again
  after that doesn't notify twice.
- If Redis is down when a job is added, the request still succeeds and the job is lost (with a
  warning in the log). `DELETE /uploads/post-images/:name` is the exception, since the job is all it
  does: it answers 503 `IMAGES_UNAVAILABLE`.
- Every 10 minutes the worker itself adds a job that looks for new job matches, and 15 minutes after a push
  one that asks Expo whether it arrived.
- The worker finishes its running jobs before it stops. Jobs cut off by a crash are run again.

`docker-compose.yml` has the worker as a service. `npm run db:up` starts only Postgres and Redis;
`npm run worker:up` adds the worker, with the Cloudinary keys and the optional `EXPO_ACCESS_TOKEN` from
`server/.env`. Rebuild it (the same
command) after changing the code.

### Database

Tables: `users`, `posts`, `follows`, `likes`, `bookmarks`, `reposts`, `comments`, `jobs`,
`notifications`, `devices`, `projects`, `notification_settings` (see `server/src/db/schema/`). Like, repost and comment counts are computed from these tables;
follower and following counts are kept on `users` by a trigger on `follows`. Either way seeded numbers are the real interactions between the 9 mock users, not the
round numbers the app's mocks display.

`users.search_vector` and `posts.search_vector` are generated `tsvector` columns with GIN indexes, so
Postgres keeps them up to date. Their migrations also enable the `unaccent` extension, which ships
with Postgres.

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

| Endpoint                         | Auth      | Answers                                                                    |
| -------------------------------- | --------- | -------------------------------------------------------------------------- |
| `POST /users/me`                 | signed in | 201 `User`. Creates the profile (onboarding), with first follows           |
| `GET /users/me`                  | profile   | `User`; 403 `PROFILE_REQUIRED` before onboarding                           |
| `PATCH /users/me`                | profile   | `User`. Changes only the fields sent                                       |
| `DELETE /users/me`               | profile   | 204. Deletes the profile and everything it owns                            |
| `GET /users/me/settings`         | profile   | Notification switches: `{ likes, comments, mentions, … }`                  |
| `PATCH /users/me/settings`       | profile   | All the switches, after changing the ones sent                             |
| `GET /users/by-uid`              | profile   | `User[]` for `?uids=a,b` (at most 50 Firebase uids), for chat              |
| `GET /users/:handle`             | public    | `User` (with `isFollowing` and `uid` when signed in); 404 `USER_NOT_FOUND` |
| `GET /users/:handle/posts`       | public    | `{ items: Post[], nextCursor }`, newest first (`?cursor=&limit=`)          |
| `GET /users/:handle/repos`       | public    | Their `projects` as `Repo[]`, pinned first, then by stars                  |
| `GET /users/:handle/activity`    | public    | The contribution graph for `?tz=` (see below)                              |
| `POST /users/:id/follow`         | profile   | `{ following: true, followers }`. 60 a minute, with unfollows              |
| `DELETE /users/:id/follow`       | profile   | `{ following: false, followers }`                                          |
| `GET /users/:handle/followers`   | public    | `{ items: User[], nextCursor }`, most recent first (`?cursor=&limit=`)     |
| `GET /users/:handle/following`   | public    | The same, for the people they follow                                       |
| `GET /handles/:handle/available` | signed in | `{ handle, available, reason: 'taken' \| 'reserved' \| null }`             |
| `GET /onboarding/suggestions`    | signed in | Up to 5 `FollowSuggestion`s for `?skills=TypeScript,Go`                    |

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

People who sign in with GitHub have their GitHub contributions there instead: the same counts and shades as the last
20 weeks on their GitHub profile, with a row per weekday. Private contributions count only if they show them on GitHub.
The API takes the GitHub account from the Firebase sign-in, stores its number in `users.github_id` and keeps each graph
in Redis for 10 minutes. This needs `GITHUB_API_TOKEN`; without it everyone gets their DevConnect activity. If GitHub
fails, the last known graph is used for up to 7 days, and after that the answer is 502 `GITHUB_UNAVAILABLE`.

Following is by user id and idempotent: doing it twice leaves one follow, and unfollowing someone you
don't follow is fine. `followers` is their new count. Following yourself is 400
`CANNOT_FOLLOW_SELF`, and an id that doesn't exist is 404 `USER_NOT_FOUND`. A trigger updates
`users.followers_count` and `users.following_count` in the same transaction as the `follows` row, so
onboarding's follows and deleted accounts are counted too. It locks both people in id order, so two
people following each other at the same moment can't deadlock.

Posts, followers and following use a keyset cursor, so new entries never shift a page; a malformed one is 400
`INVALID_CURSOR`. Settings start all on and are stored only once changed. Deleting a profile
cascades to its posts (and their comments, likes, reposts and bookmarks), follows, projects,
notifications and settings. Jobs it shared stay, without the poster.

Apart from follows, these endpoints aren't rate-limited yet. Add a limit to the availability check before launch,
since any signed-in account can probe handles with it.

After pulling this change, run `npm run db:migrate` (adds `projects`,
`notification_settings` and the follow counts) and, optionally, `npm run db:seed` to load the mock projects.

To sign in as the seeded mock user, put your Firebase uid in `SEED_FIREBASE_UID` and run
`npm run db:seed` again.

### Posts

| Endpoint                            | Auth    | Answers                                                         |
| ----------------------------------- | ------- | --------------------------------------------------------------- |
| `POST /posts`                       | profile | 201 `Post`. 10 a minute per account, then 429                   |
| `GET /github/repos/:owner/:name`    | profile | The `Repo` card for a public repository. 30 a minute            |
| `POST /uploads/post-images`         | profile | 201 a signed Cloudinary upload. 20 a minute                     |
| `POST /uploads/profile-images`      | profile | The same for `{ kind: 'avatar' \| 'cover' }`, in the same limit |
| `DELETE /uploads/post-images/:name` | profile | 204. Deletes one of your uploads before it's posted             |

`POST /posts` takes `{ body, tags?, attachment? }`:

- `body` is 1-500 characters after trimming.
- `tags` is up to 5. Each is stored lowercase without `#`, with duplicates removed.
- `attachment` is one of:
  - `{ type: 'code', language, filename?, code }`, where `language` is one of
    `server/src/lib/code-languages.ts`.
  - `{ type: 'image', url, alt?, aspectRatio }`. `url` must be a Cloudinary URL from
    `CLOUDINARY_CLOUD_NAME`, inside the poster's own `posts/<uid>/` folder (400
    `IMAGE_URL_INVALID`). Without Cloudinary the answer is 503 `IMAGES_NOT_CONFIGURED`.
  - `{ type: 'repo', owner, name }`. The server fetches the card from GitHub itself, so clients
    can't make up stars.

GitHub lookups are cached in Redis for 10 minutes. Errors:

- 404 `REPO_NOT_FOUND`: missing or private.
- 503 `GITHUB_RATE_LIMITED`: GitHub's own limit. It allows 60 lookups an hour without
  `GITHUB_API_TOKEN` and 5,000 with any personal access token.
- 502 `GITHUB_UNAVAILABLE`.

Profile images work the same way: `PATCH /users/me` takes the uploaded URL as `avatarUrl` or
`coverUrl` (null removes it), only from your own `avatars/<uid>/` or `covers/<uid>/` folder (400
`IMAGE_URL_INVALID`), and has the worker delete the image it replaces from Cloudinary. If saving fails after the
upload, the unused file stays there.

Image uploads go straight from the app to Cloudinary. `POST /uploads/post-images` returns
`{ uploadUrl, fields, name }`. The app posts the file to `uploadUrl` with every field unchanged.
The fields are signed with the API secret and fix the upload's name to
`posts/<your uid>/<random>`, so a client can't write anywhere else. Formats are limited to JPEG, PNG
and WebP, and the signature expires after an hour. Cloudinary's free plan is enough. It has no
local emulator, so testing uploads needs a real account.

Rate limits are a sliding window in Redis (`middleware/rate-limit.ts`). Responses carry the
`RateLimit-*` headers. Over the limit the answer is 429 `RATE_LIMITED` with `Retry-After`. If
Redis is down, requests go through rather than fail.

| Env var (in `server/.env`) | Effect                                                             |
| -------------------------- | ------------------------------------------------------------------ |
| `CLOUDINARY_CLOUD_NAME`    | Cloudinary account for images (console > Dashboard)                |
| `CLOUDINARY_API_KEY`       | Its API key. Set all three Cloudinary keys or none                 |
| `CLOUDINARY_API_SECRET`    | Its API secret. Only on the server, never in the app               |
| `GITHUB_API_TOKEN`         | Token for GitHub contributions and repo lookups (no scopes needed) |

### Feed

| Endpoint                   | Auth    | Answers                                                |
| -------------------------- | ------- | ------------------------------------------------------ |
| `GET /feed/following`      | profile | Posts by people you follow, newest first               |
| `GET /feed/for-you`        | profile | Recent posts ranked for you, then older posts          |
| `GET /feed/questions`      | profile | Questions (the Q&A tab), newest first                  |
| `GET /feed/:tab/new-count` | profile | `{ count }` of posts since `?since=<asOf>`, at most 20 |
| `GET /feed/tags/:tag`      | profile | Posts with the tag, newest first                       |

Each feed returns `{ items, nextCursor, asOf }`, 20 posts a page. Pass `nextCursor` back as
`?cursor=` for the next page. Anything else is 400 `INVALID_CURSOR`. `asOf` is when the page was
made; the app polls `new-count` with it.

Cursors keep `created_at` to the microsecond. Postgres stores microseconds, and a millisecond cursor
could skip a post made in the same millisecond as the last one on a page.

**Following** keeps a per-user cache in Redis: a sorted set of post ids, scored by time.

- When someone with fewer than 5,000 followers posts, the post id is added to each follower's
  cache (fan-out on write). The worker does it, from the `feed-fanout` queue. It only touches caches
  that exist, so inactive users cost nothing.
- Posts by people with 5,000 or more followers never go into caches. Each page reads them from
  Postgres and merges them in (merge on read).
- A cache is built from Postgres on first read. It keeps the newest 800 posts and expires 24 hours
  after its last read. Older pages, or any Redis failure, fall back to reading Postgres directly.
- `users.followers_count` says which side of 5,000 an author is on. A database trigger keeps it
  equal to the `follows` rows, including when accounts are deleted.
- Following or unfollowing someone deletes your cache, so the next read rebuilds it. A rebuild that
  started before the change isn't saved.

**For you** ranks posts from the 7 days before your first page:

- Score: `(likes + comments × 2 + reposts × 3 + 1) ÷ (hours old + 2)^1.5`. The +1 lets new posts
  with no reactions still appear.
- ×1.5 when a tag matches one of your skills. "React Native" matches `#react-native`.
- Your own posts from the last 10 minutes come first, so a post you just wrote stays on top after
  a refresh. Your older posts aren't in For you; they're on your profile.
- The top 500 are ranked once and kept in Redis for 30 minutes, so later pages don't shift as
  likes come in. The cursor is a position in that list. After those 500, the feed continues with
  older posts, newest first. Refreshing ranks again.

`server/src/services/feed.service.ts` has the constants (page size, window, boost, the 5,000
cutoff in `following-cache.service.ts`). After pulling this change, run `npm run db:migrate`: it
adds `users.followers_count`, fills it in and creates the trigger.

### Likes, comments and bookmarks

| Endpoint                                        | Auth    | Answers                                                  |
| ----------------------------------------------- | ------- | -------------------------------------------------------- |
| `GET /posts/:id`                                | profile | The `Post` as you see it                                 |
| `POST /posts/:id/like` (`repost`, `bookmark`)   | profile | `{ active: true, count }`. 120 a minute, all three       |
| `DELETE /posts/:id/like` (`repost`, `bookmark`) | profile | `{ active: false, count }`                               |
| `GET /posts/:id/comments`                       | profile | `{ items, nextCursor }`, oldest first, 20 a page         |
| `POST /posts/:id/comments`                      | profile | 201 `Comment`. `{ body }`, 1-500 characters. 20 a minute |
| `GET /me/bookmarks`                             | profile | `{ items, nextCursor }` of posts, last saved first       |

Liking, reposting and bookmarking are idempotent: doing it twice leaves one row, and removing one
that isn't there is fine. `count` is the post's new total. A post that doesn't exist is 404
`POST_NOT_FOUND` on every route here. Comment and bookmark cursors work like the feed's.

`npm run db:migrate` adds the id (or post id) to the comment and bookmark indexes, so these lists
page from the index.

### Notifications

| Endpoint                                        | Auth    | Answers                                                                                   |
| ----------------------------------------------- | ------- | ----------------------------------------------------------------------------------------- |
| `GET /notifications`                            | profile | `{ items, nextCursor, unreadCount }`, newest first. `?type=mention` or `job` for one kind |
| `POST /notifications/read`                      | profile | 204. `{ ids }` or `{ all: true }`                                                         |
| `POST /devices`                                 | profile | 204. `{ token, platform }`: this phone's Expo push token                                  |
| `DELETE /devices/:token`                        | profile | 204. Stops pushes to that phone                                                           |
| `POST /messages/:conversationId/sent`           | profile | 204. `{ messageId }`: pushes a message you just sent                                      |
| `PUT /messages/:conversationId/open` (`DELETE`) | profile | 204. You have this chat open (or left it)                                                 |
| `PUT /messages/muted`                           | profile | 204. `{ conversationIds }`: the chats you muted                                           |

The worker saves and pushes them (see [Background jobs](#background-jobs)), through Expo's push service.

- **Grouping:** all likes of a post are one notification ("Kabir Singh and 47 others liked your post"), and so are
  its reposts. The name and the number are always the current ones. A new like makes it unread again.
  The first push waits 10 seconds so that likes close together count as one, and after that a post
  sends at most one every 10 minutes, which replaces the one on the phone.
- **Mentions:** `@handle` in a post or comment. Nobody hears twice about one comment: a mention on your own
  post comes as a mention only.
- **Job matches:** jobs from the last 24 hours where at least half of the tags are among your skills. There's no way to
  post a job in the app yet, so they only come from jobs added to the database.
- **Messages** are in Firestore, which the API doesn't watch. The sender's app says what it sent, and the API
  reads that message from Firestore with the sender's own sign-in before it pushes anything. If the sender
  closes the app in that instant, the message arrives but the push doesn't.
- **Open chats:** the app says every 30 seconds which chat is on screen, and nothing is pushed for it. After a
  crash that lasts up to 75 seconds.
- **Phones:** one phone belongs to the account that signed in last. Tokens that Expo calls unregistered are deleted.

After pulling this change, run `npm run db:migrate` and restart the API and the worker (`npm run worker:up`
for the Docker one: the old version can't save grouped likes). The migration keeps the newest of several like
or repost notifications for the same post.

### Discover and search

| Endpoint                      | Auth    | Answers                                                                    |
| ----------------------------- | ------- | -------------------------------------------------------------------------- |
| `GET /discover/people`        | profile | `FollowSuggestion[]`, best first (`?limit=`, default 20, at most 50)       |
| `GET /discover/trending-tags` | profile | `{ tag, posts }[]` for the last 7 days (`?limit=`, default 10, at most 30) |
| `GET /search?q=&type=`        | profile | `{ items, nextCursor }` of users, posts or tags, 20 a page. 120 a minute   |

All three take the filters `?topic=react-native`, `?openToWork=true` and `?remote=true`.

**People** leaves out you and everyone you follow. The score is 3 for each skill you share, 2 for
each person you follow who follows them, and 1 for each post or comment in the last 14 days. Each
part counts at most 5. Ties go to whoever has more followers. `reason` says why, such as "Followed
by Mara and 3 others".

**Search** uses Postgres full-text search. `type` is `people`, `posts` or `tags`.

- Every word has to match, and the last one may be unfinished ("typesc").
- People are found by name, handle, skills, headline, bio and location, in that order of weight.
  Posts are found by tag, then body.
- Bios and posts also match other forms of a word ("migration" finds "migrations"). Accents and
  punctuation don't matter: "tomas" finds Tomás.
- `q` is at most 100 characters. Only the first 8 words count, and results stop after about 1,000.

After pulling this change, run `npm run db:migrate`. It fills in the search columns and builds their
indexes, which locks `users` and `posts` while it runs.

## Firebase (chat)

Chat lives in Firestore; everything else is in Postgres. `firebase/` has the security rules, the
index the inbox needs, and their tests. The app's side is in `app/src/lib/chat`: the types, the
conversation id and the writes the rules accept. The screens use it through
`app/src/features/messages/api`.

| Document                           | Fields                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conversations/{id}`               | `members` (both uids, sorted), `lastMessage` `{ id, senderId, type, text }`, `updatedAt`, `unread`, `readAt` and `typing` per member              |
| `conversations/{id}/messages/{id}` | `senderId`, `type` (`text`, `code`, `repo`, `image`), `createdAt`, and `text`, `code` + `lang` + `filename`, `repo` or `imageUrl` + `aspectRatio` |
| `status/{uid}`                     | `online`, `lastSeen`                                                                                                                              |
| `chatSettings/{uid}`               | `muted` (conversation ids)                                                                                                                        |

People are identified by Firebase uid here, not by their DevConnect id. A conversation's id is both
uids, sorted and joined with `_`, so a pair always shares one thread. `text` is the message, or an
optional caption on the other types.

What the rules enforce:

- Only the two members can read a conversation and its messages. An inbox query has to ask for your
  own: `where('members', 'array-contains', uid)`, newest `updatedAt` first.
- A message is saved in the same write as its conversation (`sendMessage`). The sender must be you,
  the time must be the server's, the preview must match the message, and the other member's unread
  count goes up by 1.
- You can clear only your own unread count (`markRead`) and set only your own typing time
  (`setTyping`), status (`setStatus`) and muted chats (`setMuted`).
- Any signed-in account can read someone's status, one person at a time. Only you can read your
  `chatSettings`.
- Only the sender can edit a message, and only its content, not its type, sender or time
  (`editMessage`). Nobody can delete messages or conversations yet.
- Text is at most 2,000 characters and code 5,000. Images must be on `res.cloudinary.com`.

Not covered: any signed-in account can message any other, with no blocking or rate limit, and
deleting an account leaves its chats in Firestore.

### Rules tests

Needs Node 20+ and Java 21+. The tests run in the Firestore emulator, without signing in to Firebase
or touching your project.

```bash
cd firebase
npm install
npm test
```

The app uses Firebase 13, but these tests use 12: the rules testing library for 13 needs Node 24.

### Deploying the rules

1. In the Firebase console, open **Firestore Database** and create the database in **production
   mode**. Its location can't be changed later.
2. From `firebase/`, run `npx firebase login`, then
   `npx firebase deploy --only firestore --project <your project ID>`. It uploads the rules and the index.

Deploy again after changing `firestore.rules`.
