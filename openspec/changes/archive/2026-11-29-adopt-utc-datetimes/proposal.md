## Why

Dates live in the store, in the API, and in the app, and each place reads the
clock with a different tool. The high-score service formats a `Date` with a
native method. The SQLite reader accepts any text that `Date.parse` accepts, so
a value without a zone takes the server zone. The backup command names its file
with the server local wall clock. A local wall clock is not an instant, so two
backup runs in one daylight-saving change can carry the same name and the run
fails.

## What Changes

- Add `luxon` `3.7.2` and `@types/luxon` `3.7.6`. Every date operation goes
  through the new datetime module. `luxon` has no dependency, no side effect,
  and it costs about `22 KB` gzipped in the web bundle.
- Add `packages/pentix-core/src/datetime.ts`. It holds the UTC date string
  form, a strict parse, a format for a local display, and an instant compare.
  `packages/pentix-core/src/index.ts` exports every helper.
- Every stored and transmitted date is a UTC date string, for example
  `2026-11-29T10:00:00.000Z`. The string is `24` characters wide, so two
  validated values compare as instants in a string compare.
- The SQLite high-score reader SHALL reject a date that is not a UTC date
  string. The stored text form stays the same, so an existing data file stays
  valid.
- The high-score service SHALL stamp `achievedAt` from the injected clock
  through the datetime module. `achievedAtFromSessionId` SHALL convert the
  UUIDv7 millisecond count the same way.
- The compact list view SHALL take the millisecond count from the datetime
  module. The wire form of the timestamp codec does not change.
- **BREAKING** for the operator: the backup file stamp SHALL hold the UTC
  minute, not the local minute. A file name stays
  `<yyyyMMddHHmm>-pentix.db`. Two runs under one UTC minute still collide, and
  a daylight-saving change no longer moves the stamp.
- Add `apps/pentix-web/src/time/format.ts`. It turns one UTC date string into
  the local wall clock of the browser for display. The client uses UTC for
  every other value.
- Add an ESLint guard. A native member that reads or builds a local wall clock
  SHALL be an error outside the datetime module. The guarded members are
  `getFullYear`, `getMonth`, `getDate`, `getHours`, `getMinutes`,
  `getSeconds`, `toLocaleString`, `toLocaleDateString`,
  `toLocaleTimeString`, `toISOString`, `Date.parse`, and `new Date()`. A `Date`
  value stays allowed at a clock boundary, because a `Date` is an instant with
  no zone.
- No view holds a date today, so the client formatter arrives with tests and no
  caller. A later view reads it.

## Capabilities

### New Capabilities

- `time-handling`: the UTC date string form, the storage read rule, the instant
  compare, the clock rule, the local display rule, and the backup stamp rule.

### Modified Capabilities

- `high-scores`: the achievement date is a UTC date string, the row reader
  rejects another form, and the table orders rows by instant.
- `storage-repositories`: a stored achievement date is a UTC date string, and
  the SQLite reader rejects another form.
- `storage-backup`: the file stamp holds the UTC minute instead of the local
  minute.
- `api-reference`: the three `achievedAt` fields state the UTC date string
  form.

## Impact

- Code: a new `packages/pentix-core/src/datetime.ts` and its barrel export,
  `apps/pentix-server/src/high-scores.ts`,
  `apps/pentix-server/src/storage/high-scores.ts`,
  `apps/pentix-server/src/storage/sqlite.ts`,
  `apps/pentix-server/src/storage/backup.ts`,
  `apps/pentix-server/src/best-sessions.ts`,
  `apps/pentix-server/src/api/compact-views.ts`,
  `apps/pentix-server/src/api/schemas.ts`, a new
  `apps/pentix-web/src/time/format.ts`, `apps/pentix-web/src/games/pentix/Game.tsx`,
  and `eslint.config.js`.
- API: no body shape changes. The `achievedAt` fields keep their strings, and
  the document states their form. The compact timestamp keeps its `8`-character
  value.
- Data: no migration. The `high_scores.achieved_at` column keeps its ISO 8601
  UTC text, and an earlier data file stays valid.
- Backup: a file name changes its time base. A file written before this change
  keeps its name and its rows.
- Tests: core datetime tests, the high-score ordering and read tests, and the
  backup stamp test. The client formatter tests and one run under a second
  value of `TZ` join them.
- Dependencies: `luxon` and its types. `date-fns` was the other option, and
  the design states why it lost.
- Docs: `README.md`, `docs/foundation.md`, `GLOSSARY.md`, and the decision
  index row.

## Rollback Plan

No stored row changes, so a rollback loses no row. Revert the release, and the
previous build returns with its native date calls. The stored dates keep the
UTC form that both builds read. A backup file that the new build named keeps its
name, and the earlier build reads it as an ordinary SQLite file. The two new
packages leave the manifest with the same revert.

## Affected Teams

- Core owner: the datetime module, its exports, and its tests.
- Server owner: the high-score stamp, the SQLite read rule, the instant
  compare, the compact view, and the backup stamp.
- Browser client owner: the local display formatter and the session id source.
- QA owner: the `TZ` test run and the ESLint guard rule.
- Documentation owner: `README.md`, `docs/foundation.md`, `GLOSSARY.md`, and the
  decision index.
