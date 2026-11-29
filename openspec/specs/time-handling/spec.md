# time-handling Specification

## Purpose
TBD - created by archiving change adopt-utc-datetimes. Update Purpose after archive.
## Requirements
### Requirement: `pentix-core` owns every date operation

`pentix-core` SHALL provide `packages/pentix-core/src/datetime.ts`, and
`index.ts` SHALL export its values. The module SHALL define one UTC date
string: `YYYY-MM-DDTHH:mm:ss.sssZ` with `24` characters, for example
`2026-11-29T10:00:00.000Z`. `UTC_DATE_PATTERN` SHALL match that form and no
other form.

The module SHALL export `UTC_ZONE`, `isUtcDate`, `utcDateFromMillis`,
`utcDateFromInstant`, `utcMillisNow`, `utcInstantNow`, `millisFromUtcDate`,
`compareUtcDates`, and `formatUtcDateInZone`. `utcDateFromMillis` SHALL return
the UTC date string of a Unix millisecond count. `utcDateFromInstant` SHALL
return the UTC date string of a `Date` value. `utcMillisNow` SHALL return the
current Unix millisecond count, and `utcInstantNow` SHALL return the current
instant as a `Date`. `millisFromUtcDate` SHALL return the millisecond count of a
value that holds the form, and it SHALL return `undefined` for every other
value. `formatUtcDateInZone` SHALL return the wall clock of one UTC date string
in the `timeZone`, `locale`, and `format` of its options.

Every conversion SHALL pass the zone `utc` to `luxon`. The module SHALL read no
local wall clock, and it SHALL produce the same values under every machine
zone.

An ESLint rule SHALL reject a native date member outside the module. The rule
SHALL cover `new Date`, `Date()`, `Date.parse`, `Date.now`, `getFullYear`,
`getMonth`, `getDate`, `getDay`, `getHours`, `getMinutes`, `getSeconds`,
`getMilliseconds`, `getTimezoneOffset`, `toISOString`, `toLocaleString`,
`toLocaleDateString`, and `toLocaleTimeString`. The rule SHALL apply to every
TypeScript file under `apps/` and `packages/`, and `datetime.ts` SHALL hold the
only exception.

#### Scenario: A millisecond count round-trips its date

- **GIVEN** the Unix millisecond count `1795946400000`
- **WHEN** `utcDateFromMillis` reads the count and `millisFromUtcDate` reads
  the result
- **THEN** the string is `2026-11-29T10:00:00.000Z`
- **AND** the string holds `24` characters
- **AND** the millisecond count is `1795946400000`

#### Scenario: A Date value becomes its UTC date string

- **GIVEN** a `Date` value for the instant `2026-11-29T10:00:00.000Z`
- **WHEN** `utcDateFromInstant` reads the value under any machine zone
- **THEN** the result is `2026-11-29T10:00:00.000Z`

#### Scenario: The parser rejects every other form

- **GIVEN** the values `2026-11-29T10:00:00`, `2026-11-29T10:00:00Z`, and
  `2026-11-29T14:00:00.000+04:00`
- **WHEN** `isUtcDate` and `millisFromUtcDate` read each value
- **THEN** `isUtcDate` answers `false` for each value
- **AND** `millisFromUtcDate` answers `undefined` for each value

#### Scenario: Two dates compare as instants

- **GIVEN** the UTC date strings `2026-11-29T10:00:00.000Z` and
  `2026-11-29T10:00:01.000Z`
- **WHEN** `compareUtcDates` reads the pair in both orders
- **THEN** the first order answers `-1` and the second order answers `1`
- **AND** one string against itself answers `0`

#### Scenario: Two machine zones produce one value

- **GIVEN** one fixed `Date` value and one child process for each of
  `TZ=Pacific/Kiritimati` and `TZ=America/New_York`
- **WHEN** each child prints `utcDateFromInstant` and `formatBackupStamp` of
  that value
- **THEN** both children print the same two values
- **AND** the stamp holds the UTC minute

#### Scenario: The guard rejects a local date read

- **GIVEN** an application module that calls `value.getHours()` or
  `value.toLocaleDateString()`
- **WHEN** `npm run lint` reads the module
- **THEN** the run reports an error that names the member
- **AND** the same module passes when the call moves into `datetime.ts`

#### Scenario: The formatter shows the wall clock of a named zone

- **GIVEN** the value `2026-11-29T10:00:00.000Z`, the format
  `yyyy-LL-dd HH:mm`, and the locale `en-GB`
- **WHEN** `formatUtcDateInZone` reads the value for `Europe/Saratov`
- **THEN** the result is `2026-11-29 14:00`
- **AND** the same call for `America/New_York` answers `2026-11-29 05:00`

#### Scenario: The formatter leaves another value alone

- **GIVEN** the value `not-a-date`
- **WHEN** `formatUtcDateInZone` reads it
- **THEN** it answers `undefined`
- **AND** it throws no error

### Requirement: Every stored and transmitted date is a UTC date string

The high-score service SHALL write `achievedAt` as a UTC date string from its
injected clock. `achievedAtFromSessionId` SHALL return a UTC date string, and it
SHALL answer `undefined` when the id is not a UUIDv7 value. The SQLite row SHALL
hold that string unchanged. The detail body and the replay body SHALL carry the
same string. The list entry SHALL carry the compact millisecond count, and that
count SHALL equal `millisFromUtcDate` of the same string.

A module that orders two dates SHALL compare them as instants through
`compareUtcDates`. The server SHALL NOT parse a stored date with a function
that accepts a second form. It SHALL NOT format a date into a local wall clock.

#### Scenario: A finished session carries the clock value in UTC

- **GIVEN** an injected clock that reads `2026-11-29T10:00:00.000Z`
- **WHEN** a finished session enters the high-score table
- **THEN** its `achievedAt` is `2026-11-29T10:00:00.000Z`
- **AND** the string holds `24` characters

#### Scenario: The list count equals the stored date

- **GIVEN** a stored row whose `achievedAt` is `2026-11-29T10:00:00.000Z`
- **WHEN** a client reads `GET /v1/high-scores?type=human`
- **THEN** position `3` of the entry decodes to `1795946400000`
- **AND** the detail body carries `2026-11-29T10:00:00.000Z`

#### Scenario: Equal scores order by instant

- **GIVEN** two rows with score `100` and the dates
  `2026-11-29T23:30:00.000Z` and `2026-11-30T00:30:00.000Z`
- **WHEN** a client reads the human table
- **THEN** the row with the earlier instant comes first

### Requirement: The browser client shows a local wall clock

`apps/pentix-web/src/time/format.ts` SHALL export
`formatLocalDateTime(utcDate, format?)`. The function SHALL read the browser
zone from `Intl.DateTimeFormat().resolvedOptions().timeZone` and the locale from
`navigator.language`. It SHALL return the wall clock through
`formatUtcDateInZone`. It SHALL answer the input unchanged when the value is not
a UTC date string. The default format SHALL be `yyyy-LL-dd HH:mm`.

A client view SHALL call the function at render only. A client value that
crosses state, storage, or the network SHALL stay a UTC date string or a Unix
millisecond count. The client SHALL NOT keep a formatted date string in state.

#### Scenario: One value formats in the browser zone

- **GIVEN** a browser whose zone is `Asia/Tokyo` and whose locale is `en-GB`
- **WHEN** a view calls `formatLocalDateTime('2026-11-29T10:00:00.000Z')`
- **THEN** the value is `2026-11-29 19:00`
- **AND** the session snapshot still carries `2026-11-29T10:00:00.000Z`

#### Scenario: A bad value reaches the view unchanged

- **GIVEN** a value that is not a UTC date string
- **WHEN** a view calls `formatLocalDateTime` with the value
- **THEN** the call answers the input unchanged
- **AND** the view renders the input

#### Scenario: The session id source reads no local clock

- **GIVEN** the client builds a session id
- **WHEN** two runs start one millisecond apart
- **THEN** each id holds the base-36 form of the UTC millisecond count
- **AND** the ids sort in creation order

