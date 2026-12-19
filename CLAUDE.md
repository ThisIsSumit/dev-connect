# DevConnect

Monorepo: `app/` is the Expo (SDK 58) mobile app, `server/` is the Node 20 API.
For Expo-specific guidance see `app/AGENTS.md`.

App source lives in `app/src/`. Path aliases: `@/components`, `@/features`, `@/lib`, `@/theme`, `@/mocks`.
Shared domain types are in `lib/types.ts`; typed mock data is in `mocks/` until the API exists.

Commands (run from `app/`): `npm run lint`, `npm run typecheck`, `npm run format`.
Install packages with `npx expo install <pkg>`. Run lint and typecheck before calling a task done.

API source lives in `server/src/`: Express 5, Zod 4, Drizzle ORM on Postgres 16, Redis 7 (ioredis), pino.
ESM with relative `.js` imports (no path aliases). Layers: `routes/` (HTTP only) -> `services/` (logic)
-> `db/` (Drizzle client, `schema/`, generated `migrations/`); plus `middleware/`, `lib/`, `jobs/`.

- Throw `AppError` or a helper from `lib/errors.ts`. Every error response is `{ error: { code, message } }`.
- Validate input with `validate(schemas)` and read it with `validated(res, schemas)`.
- Read config only from `lib/env.ts` (Zod-checked). Add new keys there and to `.env.example`.
- Target Node 20: no Node 22-only APIs or packages (helmet 9 and vitest 5 need Node 22).
- Change tables in `db/schema/`, then `npm run db:generate` and `npm run db:migrate`. Never edit applied migrations.
- Composite sort indexes stay ascending (`.on(t.userId, t.createdAt, t.id)`), never `.desc()`: Drizzle
  emits `DESC NULLS LAST`, which `order by … desc` can't use, so Postgres sorts every row instead.
- Auth: `requireAuth()` (profile required, else 403 `PROFILE_REQUIRED`), `requireAuth({ profile: false })`
  for sign-up routes, `optionalAuth` for public routes that personalise. Read `currentUser(req)` / `currentProfile(req)`.
- Image uploads are signed with `signUpload` (`services/images.service.ts`) into a folder per user, and saved URLs are
  checked with `checkImageUrl`. Post images, profile photos and covers all work this way.
- Slow or retryable work is a BullMQ job. The API only adds jobs, through the `enqueue…` helpers in `jobs/queues.ts`;
  the worker process (`jobs/worker.ts`) runs the `jobs/processors.ts` entry for the queue. Jobs carry ids only, must be
  safe to run twice, and throw to be retried (3 times, then the `dead-letter` list). Services never run them inline.
- Notifications start with an event given to `createNotifications` (`services/notifications.service.ts`) by the worker.
  Likes and reposts are one row per post; who and how many is read live. What a push says is in `lib/push-content.ts`, and
  its channels and data must match `app/src/lib/push`. Only the worker sends (`services/push.service.ts`), so a push goes
  through `enqueuePush` / `enqueueMessagePush`. The message push job is the one job that carries text, for its preview.
- `npm run db:seed` loads `app/src/mocks` (users, posts, jobs, notifications) and wipes the database first.

Chat is in Firestore, everything else in Postgres. Rules, index and tests are in `firebase/` (`npm test` there
needs Java). The document types and the only writes the rules accept are in `app/src/lib/chat`: change them
and `firestore.rules` together, with a test.
The Messages hooks in `app/src/features/messages/api` don't use TanStack Query: `live-*.ts` are `onSnapshot`
listeners and `mock.ts` the same hooks on mock data, and `messages.ts` picks one. Screens take their hooks from `messages.ts`.
Unsent messages are in `lib/stores/outbox` and keep their id when retried, so nothing is sent twice.
The API can't see chats, so `features/messages/api/push.ts` tells it what was sent, which chat is open and which are muted.
Never use FlashList's `inverted`: it measures wrongly on the web. The thread starts at its last row instead.

Commands (run from `server/`): `npm run dev`, `npm run worker`, `npm run lint`, `npm run typecheck`, `npm test`,
`npm run db:up`, `npm run db:migrate`, `npm run db:seed`. Run lint, typecheck and tests before calling a server task done.

# DevConnect rules

These apply to the mobile app (`app/`).

- The UI must match `design/*.png` exactly: spacing, sizes, colours, radii, alignment.
- Colours only from `theme/tokens.ts`, never hard-coded:
  bg #0A0C10, surface #12151B, surface2 #181C24, border #242A35, divider #1C2029,
  text #E6E8EB, textSoft #C9CED6, muted #9AA3B2, accent #6E9BFF, success #3FB97A, like #F2708A,
  danger #F2708A (form and sign-in errors only).
  The designs also use `surfaceColors` (profile cover, cover buttons, status-chip border, stack-match
  fill), `avatarFills` and `contributionShades`, all in the same file.
- Fonts: Inter for UI text, JetBrains Mono for @handles, tags and code.
- Type: body 15/21, names 14 semibold, handles 12 mono, section titles 16 semibold, screen titles 26 bold.
- Radii: cards 10-12, chips 6-8, pills and avatars fully round. Borders are 1px.
- Icons: lucide-react-native, strokeWidth 1.8, size 18-24, colour muted unless active. Exception:
  the designs draw 14 and 16 icons inside cards, action bars and chips (`icon.size.xs` / `xsm`).
- No gradients, shadows, glow or emoji anywhere.
- Touch targets at least 44px. Every icon-only button has an accessibilityLabel.
- Lists use FlashList. Images use expo-image.
- Folder structure: app/ (routes), features/<feature>/ (screens, hooks, api), components/ui/, lib/, theme/.
  These are all under `app/src/` (so routes are `app/src/app/`, tokens are `app/src/theme/tokens.ts`).
- Don't change a finished screen's look when adding behaviour.

## Data and the API client

- Screens never import `@/mocks`. They use the hooks in `features/<feature>/api/`, which build on
  `useFeatureQuery` / `useFeatureInfiniteQuery` from `@/lib/api`: each hook gets a `mock` and a
  `fetch`, and `USE_MOCKS[feature]` picks one. Query keys come from `featureKey(feature, ...)`.
- Call the API only through `api.get/post/put/patch/delete` (`lib/api/client.ts`). It adds the
  Firebase ID token, retries once on `TOKEN_EXPIRED` and throws `ApiError`. Show errors with
  `errorMessage(error)` and the `QueryState` component.
- Mutations stay optimistic: update the zustand store first, call the API only when the feature is
  live, and roll back on error.
- Pass `uri={user.avatarUrl}` wherever `Avatar` (or `ListRow`'s `avatar`) shows a person. `useProfileImage(kind)`
  changes your own photo or cover.
- Push notifications go through `lib/push`, which loads `expo-notifications` on first use: never import that package
  directly (it warns in Expo Go). Only onboarding's Finish and Settings may ask for permission.
- Auth lives in `lib/auth` (Firebase) and `lib/stores/auth` (zustand: `status`, `user`). `useAuthSession`
  wires the API client's token provider and unauthorized handler and clears cached queries when the
  user changes. Route guards are `Stack.Protected` in `app/_layout.tsx`: new signed-in screens go in
  the `ready` group (signed in with a profile), signed-out ones in `(auth)`. Signed-in accounts
  without a profile only see `onboarding` (`useProfileStatus` in `features/onboarding`). Each guard
  needs `redirectTo={home}`: without it a blocked URL falls back to the anchor, which may be
  blocked too.

## Using the tokens

- Spacing, radii, font sizes and colours come from `@/theme` (`colors`, `spacing`, `radii`,
  `typography`, `borderWidth`, `icon`, `touchTarget`). No raw numbers for these in styles.
- Render text with `Text` from `@/components/ui` and a `variant`. Don't use React Native's `Text` directly.
- Custom fonts set the weight through `fontFamily` (for example `Inter_600SemiBold`). Don't set
  `fontWeight` alongside them, because Android then falls back to the system font.
