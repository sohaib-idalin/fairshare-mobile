# FairShare (mobile)

The FairShare app for Android, built with Expo and React Native, with the same
code also running as a web app. It splits costs with friends and groups the same
way the FairShare web app does.

The web app at https://github.com/sohaib-idalin/FairShare-App stays live while
this one grows.

## What's here

- `src/domain`: the money maths (splits, balances, settle-up plans, the inline
  calculator), copied unchanged from the web app with its tests, so totals match.
- `src/data`: the local store and its repositories. `minidex.ts` is a small
  in-memory database with the same calls the web app's Dexie code uses, saved to
  SQLite on the phone (and SQLite-in-the-browser on the web build).
- `src/ui`: the building blocks (sheets, buttons, amounts that count up,
  swipe-to-delete rows, toasts, confetti) with spring animations and haptics.
- `src/app`: the screens (Expo Router): Home, Friends, Groups, Activity,
  Settings, a friend and a group.

## Commands

```sh
npm install
npx expo start          # run on a phone with Expo Go, or press w for web
npm test                # money maths and data tests
npm run typecheck
npm run lint
npm run export:web      # static web build in dist/
```

The web build uses SQLite through WebAssembly, so its host has to send
`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: credentialless` (set in `metro.config.js` for
development and `vercel.json` for hosting).

## Not yet

- Sign-in and sync with the shared Supabase backend.
- Google sign-in and push notifications on Android.
- A signed release APK and a download page.
