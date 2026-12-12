# FairShare v2 (Android)

The second build of FairShare's Android app, made from the
"FairShare Android rebuild plan". It is offline first: the phone keeps
everything in SQLite and syncs with the web app's Supabase project when online.

- `npm run check` runs lint, types and unit tests.
- Every push to `v2` builds an emulator APK, runs the Maestro flows in
  `.maestro/` in light and dark mode, and prints the screenshots into the run's
  log. `tools/screens.sh <run id>` saves them to `screens/<run id>/`.

## Folders

- `src/app` routes (Expo Router), thin screens only
- `src/features/*` one folder per feature (friends, groups, expenses, ...)
- `src/ui` the component kit and theme tokens
- `src/data` SQLite schema, migrations and repositories
- `src/domain` pure money logic, shared in spirit with the web app
- `src/sync`, `src/cloud` Supabase sync and sign-in
- `src/lib` small helpers (dates, haptics, sharing)

A file imports only from its own layer or the layers below it.
