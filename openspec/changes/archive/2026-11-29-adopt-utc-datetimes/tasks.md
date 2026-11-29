## 1. Dependency and datetime module

- [x] 1.1 Add `luxon` to `dependencies` and `@types/luxon` to `devDependencies` in `package.json`, then run `npm install`.
- [x] 1.2 Add `packages/pentix-core/src/datetime.ts` with `UTC_ZONE`, `UTC_DATE_PATTERN`, `isUtcDate`, `utcDateFromMillis`, `utcDateFromInstant`, `utcMillisNow`, `utcInstantNow`, `millisFromUtcDate`, `compareUtcDates`, and `formatUtcDateInZone`, each with a short doc comment.
- [x] 1.3 Use `DateTime.fromMillis`, `DateTime.fromJSDate`, and `DateTime.fromISO` with `{ zone: UTC_ZONE }` in every conversion, and read a stored date only after `UTC_DATE_PATTERN` matches and `fromISO` answers a valid value.
- [x] 1.4 Export every value from `packages/pentix-core/src/index.ts`.
- [x] 1.5 Add core tests in `tests/pentix-core.test.mjs` for the millisecond round trip and the `Date` conversion. Add tests for the three rejected forms, the instant compare, the two named-zone formats, and the `undefined` answer.
- [x] 1.6 Run `npm run build:core` and confirm the module compiles with no Node type.

## 2. Server date paths

- [x] 2.1 Replace `new Date(milliseconds).toISOString()` in `achievedAtFromSessionId` with `utcDateFromMillis` in `apps/pentix-server/src/high-scores.ts`.
- [x] 2.2 Replace `this.clock().toISOString()` in `HighScoreService.submit` with `utcDateFromInstant(this.clock())`.
- [x] 2.3 Replace the `Date.parse` guard in `readHighScoreRow` in `apps/pentix-server/src/storage/sqlite.ts` with `isUtcDate`, and keep the `StorageError` message that names the session.
- [x] 2.4 Replace both `achievedAt` string compares with `compareUtcDates` in `apps/pentix-server/src/storage/high-scores.ts` and `apps/pentix-server/src/best-sessions.ts`.
- [x] 2.5 Replace `Date.parse(view.achievedAt)` in `toCompactHighScore` with `millisFromUtcDate`, and throw an `Error` that names the value when the helper answers `undefined`.
- [x] 2.6 Add `UtcDateSchema` in `apps/pentix-server/src/api/schemas.ts` with `UTC_DATE_PATTERN` and a description, and use it for the three `achievedAt` fields.
- [x] 2.7 Add server tests for a rejected local form, a rejected offset form, and an instant order across a date boundary.
- [x] 2.8 Add server tests for a list count that equals its stored date, and for a body that fails `UtcDateSchema`.

## 3. Client display

- [x] 3.1 Add `apps/pentix-web/src/time/format.ts` with `formatLocalDateTime(utcDate, format = 'yyyy-LL-dd HH:mm')`. It SHALL read `Intl.DateTimeFormat().resolvedOptions().timeZone` and `navigator.language`, call `formatUtcDateInZone`, and answer the input unchanged when the helper answers `undefined`.
- [x] 3.2 Replace `Date.now()` in `apps/pentix-web/src/games/pentix/Game.tsx` with `utcMillisNow()` from the core module.
- [x] 3.3 Add web tests in `tests/pentix-web.test.mjs` for the browser-zone wiring, the default format, a fixed named-zone conversion, and the unchanged bad value.
- [x] 3.4 Search `apps/pentix-web/src` for a stored formatted date and confirm that every date value stays a UTC date string or a millisecond count.

## 4. Backup stamp

- [x] 4.1 Change `formatBackupStamp` in `apps/pentix-server/src/storage/backup.ts` to `DateTime.fromJSDate(date, { zone: 'utc' }).toFormat('yyyyMMddHHmm')`, and update its doc comment.
- [x] 4.2 Update the stamp tests in `tests/pentix-server.test.mjs` to build UTC instants with `DateTime.utc(...)` and to pin the UTC minute.
- [x] 4.3 Update every backup test that passes a local `Date` to pass a UTC instant, and update its expected file name.
- [x] 4.4 Add the fall-back scenario: two instants one hour apart across a local change give two names.

## 5. Lint guard

- [x] 5.1 Add the `no-restricted-syntax` and `no-restricted-properties` entries from the design to `eslint.config.js` for `apps/**` and `packages/**` TypeScript files.
- [x] 5.2 Add the `packages/pentix-core/src/datetime.ts` override to both entries.
- [x] 5.3 Run `npm run lint` and move every reported native date call into the module.
- [x] 5.4 Pipe `const value = new Date(); value.getHours()` into `npx eslint --stdin --stdin-filename apps/pentix-web/src/probe.ts` and confirm one error, then confirm the same text passes with a `datetime.ts` file name.

## 6. Time-zone test

- [x] 6.1 Add a server test that spawns a child `node` process with `TZ=Pacific/Kiritimati` and `TZ=America/New_York`, imports `apps/pentix-server/dist/storage/backup.js`, and prints `formatBackupStamp` of one fixed `Date`.
- [x] 6.2 Assert that both children print one stamp and that the stamp equals the UTC minute of the instant.
- [x] 6.3 Assert in the same child that `utcDateFromInstant` from `packages/pentix-core/dist/index.js` answers the same string for the same `Date`.

## 7. Documentation

- [x] 7.1 Update the high-score section of `docs/foundation.md` with the UTC date string, the strict read, and the instant order.
- [x] 7.2 Update the backup note in `docs/foundation.md` with the UTC minute.
- [x] 7.3 Update the backup item in `README.md` from the local minute to the UTC minute, and name the date form of position `3` and of `achievedAt`.
- [x] 7.4 Add the **UTC date string** and **Local display date** terms to `GLOSSARY.md`, and update the **Storage backup** term with the UTC minute.
- [x] 7.5 Run `.cline/skills/asd-ste100/scripts/ste-lint.py` on the changed specs and documents with an explicit file list.
- [x] 7.6 Add the row for `adopt-utc-datetimes` to `docs/decisions/README.md` when `openspec archive` runs.

## 8. Validation

- [x] 8.1 Run `npm run build` and confirm the core, server, and web builds pass.
- [x] 8.2 Run `npm run lint` and confirm no error remains.
- [x] 8.3 Run `npm test` and confirm the core, server, and web suites pass.
- [x] 8.4 Run `openspec validate adopt-utc-datetimes --strict`.
- [x] 8.5 Record the web bundle change from the Vite build output for the `luxon` entry.
