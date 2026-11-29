## Context

Dates exist in five places, and each place uses a different tool.

1. `HighScoreService.submit` writes `this.clock().toISOString()` into
   `HighScoreEntry.achievedAt`. The clock is `() => Date`, and a test injects a
   fixed `Date`.
2. `achievedAtFromSessionId` reads the UUIDv7 millisecond count and returns
   `new Date(milliseconds).toISOString()`.
3. `readHighScoreRow` in `storage/sqlite.ts` accepts a stored date when
   `Date.parse` returns a number. `Date.parse` accepts
   `2026-11-29T10:00:00`, reads it in the server zone, and accepts
   `2026-11-29T10:00:00+04:00` with a shift.
4. `compareHighScoreEntries` and `compareRankedSessions` order rows with a
   string compare of `achievedAt`. The order follows the instant only while
   every value holds one fixed form.
5. `formatBackupStamp` builds a file name from `getFullYear`, `getMonth`,
   `getDate`, `getHours`, and `getMinutes`, so the name holds the server local
   wall clock.

The API carries the date in two forms. The list uses base64 of the six-byte
Unix millisecond count through `encodeTimestamp`. The detail and the replay
carry the ISO 8601 string. The browser client renders no date today, and it
calls `Date.now()` once, to build a session id in
`apps/pentix-web/src/games/pentix/Game.tsx`.

The repository has no date library. `packages/pentix-core` uses no Node type,
so the server and the browser can share its code. The tests run through
`node --test`, and the web tests import TypeScript through
`--experimental-strip-types`.

Constraints:

- The stored `high_scores.achieved_at` column is text, and an existing data
  file must stay valid.
- `docs/foundation.md` and `openspec/specs/storage-backup/spec.md` state the
  local minute in the backup name today.
- ESLint covers `**/*.{ts,tsx}` and ignores the workspace `dist` folders.

## Goals / Non-Goals

**Goals:**

- One module owns every date operation, and one library backs it.
- Every stored date and every transmitted date is a UTC date string.
- A stored date that is not a UTC date string fails the load with a message
  that names the value.
- Two dates compare as instants, not as text in an unknown form.
- The server never reads, formats, or builds a local wall clock.
- The browser client converts a UTC date string to the local wall clock at
  render only.
- A test run under a second time zone produces the same values.

**Non-Goals:**

- A new stored column, a new wire field, or a data migration.
- A user-facing time-zone setting. The browser zone decides the display.
- A high-score, replay, or statistics view in the browser client.
- A locale strategy. The formatter takes a locale, and the browser supplies it.
- A change to the compact timestamp codec, its byte width, or its base64 form.

## Decisions

### Decision: `luxon` is the one date library

`luxon` `3.7.2` carries no dependency and has no side effect. The published
package measures `70,637` bytes minified and `21,895` bytes gzipped, and the web
bundle pays that cost once.

The reason is the shape of its value. A `DateTime` holds its zone, so
`DateTime.fromISO(text, { zone: 'utc' })` cannot read the server zone, and
`setZone(zone)` cannot leave the old zone in place. A `Date` holds no zone, so
each read of it decides the zone again.

Alternatives considered:

- `date-fns` `4.x` with `@date-fns/tz` tree-shakes to a smaller bundle for the
  four calls that this change needs. Zone math then lives in `TZDate` getters
  and `format`, and a plain `Date` passes into `format` without an error. One
  wrong argument reads the server zone again, which is the defect that this
  change removes.
- The native `Intl.DateTimeFormat` with an explicit `timeZone` formats one
  instant with no package. It cannot parse the fixed UTC form, and the server
  needs that parse.
- `Temporal` ships in the current Node runtime and needs no package. Browser
  support is not complete, so a shared module cannot use it yet. When the
  browser baseline carries `Temporal`, one module swap removes the dependency.

### Decision: One UTC date string form, `24` characters wide

The form is `YYYY-MM-DDTHH:mm:ss.sssZ`, for example
`2026-11-29T10:00:00.000Z`. A regex holds the exact shape, and the module
rejects every other shape, including the `+00:00` offset and a value without
milliseconds.

Two properties follow. The stored text equals the text that
`Date.prototype.toISOString` writes, so an existing row keeps its bytes. Two
validated strings compare as instants with a code-unit compare, because each
position holds a fixed width and a fixed meaning.

Alternatives considered:

- Unix milliseconds in every row and every field is smaller and unambiguous.
  It changes the column type, every API field, and the readable text in a
  SQLite browser. The list already uses the compact millisecond value where
  size decides.
- `2026-11-29T10:00:00Z` without milliseconds is shorter. It loses the
  millisecond that two sessions can share, and the stored text then differs
  from the current rows.
- An offset form such as `2026-11-29T14:00:00+04:00` is a valid ISO 8601 value.
  Two forms make the compare and the parse rule wider for no gain, because an
  instant has one UTC form.

### Decision: `Date` stays at the clock boundary, the local members move behind the module

`Date` is an instant with no zone, so it cannot hold a local wall clock. The
hazard sits in the members that read or build one. The injected clocks
therefore keep the signature `() => Date`, and `StorageBackupOptions.now` keeps
`Date`. The module converts once with
`DateTime.fromJSDate(value, { zone: 'utc' })`.

Alternatives considered:

- A clock typed `() => DateTime` fits the rule. It changes
  `HighScoreService`, the server options, the backup options, and about twenty
  test fixtures that build a fixed `Date` today. The gain is one conversion
  call per stamp.
- A branded `UtcDate` type fits the rule at compile time. It reaches every
  service boundary and every test fixture, and one cast defeats it.

An ESLint guard states the rule for new code. `apps/**` and `packages/**`
TypeScript gets these entries, and `packages/pentix-core/src/datetime.ts` holds
the one override:

- `no-restricted-syntax` rejects `NewExpression[callee.name='Date']`,
  `CallExpression[callee.name='Date']`, and
  `MemberExpression[object.name='Date'][property.name=/^(parse|now)$/]`.
- `no-restricted-properties` rejects `getFullYear`, `getMonth`, `getDate`,
  `getDay`, `getHours`, `getMinutes`, `getSeconds`, `getMilliseconds`,
  `getTimezoneOffset`, `toISOString`, `toLocaleString`,
  `toLocaleDateString`, and `toLocaleTimeString`.

### Decision: The module is `packages/pentix-core/src/datetime.ts`

The module holds these exports, and `index.ts` exports each one:

| Export | Job |
| --- | --- |
| `UTC_ZONE` | The zone name `utc` that every conversion passes |
| `UTC_DATE_PATTERN` | The regex of the `24`-character form |
| `isUtcDate` | True when one string holds the form |
| `utcDateFromMillis` | One millisecond count to a UTC date string |
| `utcDateFromInstant` | One `Date` to a UTC date string |
| `utcMillisNow` | The current Unix millisecond count |
| `utcInstantNow` | The current instant as a `Date` |
| `millisFromUtcDate` | One validated UTC date string to its millisecond count |
| `compareUtcDates` | Two UTC date strings to `-1`, `0`, or `1` |
| `formatUtcDateInZone` | One UTC date string to a local wall clock |

`formatUtcDateInZone` takes `{ timeZone, locale, format }`.

`millisFromUtcDate` returns `undefined` for a value outside the form, so a
caller states its own failure. `utcDateFromMillis` reverses it through
`DateTime.fromMillis(value, { zone: 'utc' }).toISO()`, and `millisFromUtcDate`
uses `DateTime.fromISO(value, { zone: 'utc', strict: true }).toMillis()` after
the regex.

The module name states its job. `compact-values.ts` stays the place for the
compact wire form, and it does not import the module, because its input is
already a millisecond count.

### Decision: The SQLite reader rejects a second form

`readHighScoreRow` validates the stored date with the strict form in place of
`Date.parse`. A row whose `achieved_at` holds another form throws a
`StorageError`. The message is
`Pentix storage contains an invalid high score {sessionId}.` The message names
the row, and the fixed form makes the value easy to find.

A permissive read is the defect. `2026-11-29T10:00:00` would load as ten in
the server zone, and the row would then sort and display as another instant.
The stored rows of this build all carry the strict form, because every writer
uses `toISOString` output.

### Decision: Ordering compares instants

`compareHighScoreEntries` and `compareRankedSessions` call `compareUtcDates`.
The helper compares two code units at a time, and its doc comment states the
precondition that both values hold the form.

Alternatives considered:

- Parse both values inside the comparator. A sort then runs about `n log n`
  parses, and a malformed value throws inside `Array.prototype.sort`.
- Compare millisecond counts stored on each row. The count is a second field
  that every caller must fill, and the string is already present.

### Decision: The backup stamp holds the UTC minute

`formatBackupStamp` becomes
`DateTime.fromJSDate(date, { zone: 'utc' }).toFormat('yyyyMMddHHmm')`. The name
stays `<yyyyMMddHHmm>-pentix.db`.

A local stamp has two defects. At a fall-back change the local hour repeats.
Two runs in one local minute then carry one name, and the second run exits `1`
with the "already exists" message. A name sort also orders by wall clock, which
is the same order as the instant only while the offset holds.

Alternatives considered:

- Keep the local base and add seconds. It removes the collision inside a
  minute, and an operator still cannot compare two servers. It also breaks the
  "one file per minute" rule that the spec states today.
- Keep the local base and name the exception in the spec. It leaves the only
  local-time producer in the codebase in place, and it keeps the failure.

This is a breaking change for the operator. A file keeps its name, and only a
new run gets the new base. A test pins the UTC hour, and the spec states the
UTC minute.

### Decision: The client display is a pure function with a browser default

`packages/pentix-core/src/datetime.ts` exports `formatUtcDateInZone(date,
{ timeZone, locale, format })`. The function returns the wall clock of one
instant in the named zone. For example,
`formatUtcDateInZone('2026-11-29T10:00:00.000Z', { timeZone:
'Europe/Saratov', locale: 'en-GB', format: 'yyyy-LL-dd HH:mm' })` returns
`2026-11-29 14:00`.

`apps/pentix-web/src/time/format.ts` owns the browser defaults:

```ts
export function formatLocalDateTime(
  utcDate: string,
  format = 'yyyy-LL-dd HH:mm',
): string
```

The function reads `Intl.DateTimeFormat().resolvedOptions().timeZone` and
`navigator.language`, then calls the core function. An invalid value returns
the input unchanged, so a view never throws on a bad date.

A pipe in Angular re-runs on every change detection pass. A React view has no
such hook, so the rule is one call at render. A component that stores a
formatted string keeps the zone of the first render, and a traveler who
changes zone sees the old wall clock.

Alternatives considered:

- A `<LocalDateTime>` component with no caller. It adds a render test surface
  for a view that does not exist. The later high-score view can add it in one
  line over this function.
- A React hook that memoizes an `Intl.DateTimeFormat`. Luxon builds and caches
  its formatter per zone and locale, and a memo adds state to a pure value.

### Decision: The session id source moves to the module

`Game.tsx` builds an id with `${Date.now().toString(36)}-...`. It becomes
`${utcMillisNow().toString(36)}-...`, so the guard covers `apps/pentix-web` with
no override. The value is still a short sortable string, and it still names one
instant.

### Decision: The API schema states the form

The three `achievedAt` fields in `apps/pentix-server/src/api/schemas.ts` use
one `UtcDateSchema`. It holds `UTC_DATE_PATTERN` and a description, so the
OpenAPI document carries the pattern, and the reader states the same rule.

Alternatives considered:

- `z.iso.datetime()` accepts an offset such as `+04:00` and a value without
  milliseconds. The document would then promise a value that the reader
  rejects.
- A `format: 'date-time'` annotation alone adds no validation.

### Decision: One test runs the suite under a second time zone

A test spawns `node` with `TZ` set to `Pacific/Kiritimati` (`UTC+14`). The
child imports the built backup module, prints the stamp of one fixed `Date`,
and the parent asserts the UTC stamp. A second child reads the same value under
`America/New_York` (`UTC-5`).

The parent process cannot set `TZ` and expect a result, because Node reads the
zone once. A child process with its own environment is the portable way.

## Data flow

```mermaid
sequenceDiagram
  participant Clock as Injected clock
  participant HS as HighScoreService
  participant DB as SQLite row
  participant View as Compact list view
  participant Client as Browser client

  Clock->>HS: Date instant
  HS->>HS: utcDateFromInstant(clock())
  HS->>DB: achievedAt UTC date string
  DB->>DB: isUtcDate check on load
  DB-->>HS: rows with UTC date strings
  HS->>HS: compareUtcDates in table order
  HS->>View: HighScoreView with achievedAt
  View->>View: millisFromUtcDate then encodeTimestamp
  View-->>Client: base64 millisecond count
  Client->>Client: formatLocalDateTime at render
  Client-->>Client: local wall clock
```

## Risks / Trade-offs

- The web bundle grows by `22.8 KB` gzipped, from `259.43 KB` to `332.33 KB`
  raw, for one display helper. → The rule needs one library, and the client
  needs the same conversion as the server. `Temporal` later removes the
  package.
- A data file holds a date outside the fixed form, and the server refuses the
  start. → Every writer in the current build produces the form. The message
  names the session id, and one row edit fixes it.
- A backup name changes its time base for the operator. → The README, the
  foundation note, and the glossary state the UTC minute. A file that exists
  keeps its name.
- The guard blocks a legitimate local read in a new module. → The override list
  in `eslint.config.js` is one line, and the design states the rule. The
  current code holds no such call outside the module.
- `luxon` is a CommonJS package. → Vite prebundles it, and Node loads its named
  exports through interop. The build and the web test suite prove both.
- A localized display string depends on the ICU build. → The tests pass an
  explicit locale and format. The browser default is intentionally the browser
  locale.
- One UTC instant can map to two local wall clocks at a daylight-saving
  fall-back. → The instant stays unambiguous, and the browser zone decides the
  display. Each render displays one wall clock for one zone.
- A `Date` still crosses the clock boundary, so a test can build a local
  `Date`. → The guard covers the application code. A new test builds a UTC
  value with `DateTime.utc(...).toJSDate()` or `new Date(Date.UTC(...))`.

## Migration Plan

1. Add `luxon` and `@types/luxon`, then add the module with its tests.
2. Convert the server date paths: the stamp, the UUIDv7 conversion, the SQLite
   read rule, the two comparators, the compact view, and the API schema.
3. Convert the client: the session id source and the local display function.
4. Move the backup stamp to UTC, and update its test and its spec.
5. Add the ESLint guard, and fix every reported call.
6. Add the `TZ` child-process test.
7. Update `README.md`, `docs/foundation.md`, `GLOSSARY.md`, and the decision
   index.
8. Run `npm run lint`, `npm run build`, and `npm test`. Run
   `openspec validate adopt-utc-datetimes --strict`.
9. Deploy. No data migration runs.
10. Roll back by reverting the release. The stored rows keep their form, and a
    backup file with a UTC name loads as an ordinary SQLite file.

## Open Questions

- None. The decisions above fix the form, the module surface, the clock
  boundary, the guard, the backup base, and the client default. A later view
  chooses its display format and passes it to `formatLocalDateTime`.

