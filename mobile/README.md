# Qademy's mobile app

React Native with Expo (SDK 58), for Android and iPhone: NFR-014, FR-LRN-012 (lectures without a connection) and FR-NOT-006 (push notifications). It is not one of the repository's npm workspaces, because it needs React Native's own version of React; it reads the shared formats straight from `packages/shared/src`.

## Try it

1. `npm install` in this folder.
2. Copy `.env.example` to `.env.local`. A phone can't use `localhost`: put this computer's address on your Wi-Fi, such as `http://192.168.1.20:3000` and `http://192.168.1.20:4000/api`, and use the same address in the site's `.env` (`APP_URL`, `CORS_ORIGIN`, `NEXT_PUBLIC_API_URL`).
3. Start the site, the API and the worker as usual, then `npm start` here, and scan the code with Expo Go.

Push notifications need a build of the app itself (Expo Go can't get them), an Expo project (`EXPO_PUBLIC_EAS_PROJECT_ID`), and Google's and Apple's keys in that project.

## How it works

- **Signing in** opens `/app/sign-in` in the phone's browser, so every way to log in works and the app never sees a password. The site hands back a code that works once, for two minutes, and only with a secret that stays in the app (PKCE). The session's token is in the phone's keychain (`src/lib/session.tsx`).
- **Courses** open in the site's own player inside the app (`src/app/site.tsx`), signed in with another code that works once. Pages where something is bought open in the browser.
- **Downloads** (`src/lib/lectures.tsx`, `kept.ts`, `files.ts`): the worker makes one MP4 of a lecture's video, up to 720p, the first time someone keeps it. Files are in the app's own folder. They open for 30 days after the app last checked that the course is the learner's, and go when they log out or lose the course. Pages finished offline are reported at the next connection. Quizzes, labs, assignments and videos of YouTube or Vimeo need a connection.
- **Push notifications** (`src/lib/push.ts`): the "Phone app" column of the notification choices on the Account page.
- **Languages**: `src/messages/hi.ts`; `npm test` fails when a text has no Hindi.

## Checks

`npm run typecheck`, `npm test` (the rules of downloads, links and texts) and `npm run bundle` (compiles both apps). `UI-170` in `tests/e2e/87-mobile-app.test.mjs` shows the screens in a browser, where the `*.web.ts` files stand in for the phone's files and keychain. The phone's own parts (the keychain, the files, the page inside the app, push) can only be tried on a phone.
