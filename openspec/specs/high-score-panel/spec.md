# high-score-panel Specification

## Purpose
TBD - created by archiving change add-high-score-panel. Update Purpose after archive.
## Requirements
### Requirement: The right panel shows one of two panels

`apps/pentix-web/src/games/pentix/RightPanel.tsx` SHALL render the right column of the game screen. The column SHALL hold one toggle with two buttons, `Demo boards` and `High scores`. The toggle SHALL carry the accessible name `Right panel`. Each button SHALL carry `aria-pressed` with its selected state.

The column SHALL show exactly one panel body at a time. The default selection SHALL be `Demo boards`. The selected body SHALL carry no `hidden` attribute. The other body SHALL carry `hidden`, so it takes no space, no pointer event, no focus, and no accessibility node. Both bodies SHALL stay mounted, so a timer and a component state survive a selection change.

The column SHALL keep one width for both selections. The width SHALL be `4` demo slots plus `3` rail gaps. Below `480` px it SHALL be `2` slots plus `1` gap. A selection SHALL therefore move no other part of the screen.

A selection SHALL NOT create, replace, or reset a game session or a demo-board session.

#### Scenario: The first paint shows the demo boards

- **GIVEN** a freshly loaded page
- **WHEN** the operator reads the right panel
- **THEN** the toggle holds the two buttons `Demo boards` and `High scores`
- **AND** `Demo boards` carries `aria-pressed` `true`
- **AND** the rail body carries no `hidden` attribute
- **AND** the table body carries `hidden`

#### Scenario: The high-score panel hides the rail

- **GIVEN** a running board set
- **WHEN** the operator selects `High scores`
- **THEN** the rail body carries `hidden`
- **AND** the table body carries no `hidden` attribute
- **AND** every demo-board session keeps its session id and its statistics

#### Scenario: The rail returns with the same boards

- **GIVEN** a rail hidden for several gravity intervals
- **WHEN** the operator selects `Demo boards`
- **THEN** each board shows the session it had before the selection
- **AND** its statistics include the steps it applied while hidden

#### Scenario: The column keeps its width

- **GIVEN** a page wider than `480` px
- **WHEN** the operator switches the selection in both directions
- **THEN** the column width stays `4` demo slots plus `3` rail gaps
- **AND** the main board keeps its position

### Requirement: The panel reads the high-score list in one request

Each time the operator selects `High scores`, the client SHALL send one read of `GET <origin>/v1/high-scores`. The `type` value SHALL be `human` while the `AI` checkbox is off, and `both` while it is on. The client SHALL send one request per selection and SHALL NOT send a second request for the other type. `highScoreEndpoint(origin, type)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL. The origin SHALL come from `VITE_PENTIX_SERVER_ORIGIN`, and an empty value SHALL mean the page origin. That module SHALL hold the origin rule once, and `apps/pentix-web/src/logging/endpoint.ts` SHALL reuse it.

The client SHALL send no high-score request on page load and while the panel shows `Demo boards`. Only the newest read SHALL change the panel. An answer to an older read SHALL leave the panel unchanged.

A read SHALL succeed only for a `200` response whose body carries the requested `type` and a `scores` array. Any other status, another `type`, a body that is not JSON, or one entry outside the row rule SHALL fail the whole read. A failed read SHALL send no further request by itself, and the next selection SHALL try again.

#### Scenario: The unchecked box sends one human request

- **GIVEN** a loaded page with the rail selected and the `AI` checkbox off
- **WHEN** the operator selects `High scores`
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=human`
- **AND** it sends no second request
- **AND** a second selection of `High scores` sends one more request

#### Scenario: The checked box sends one both request

- **GIVEN** a loaded page with the `AI` checkbox on
- **WHEN** the operator selects `High scores`
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=both`
- **AND** it sends no `type=ai` request

#### Scenario: The rail sends no high-score request

- **GIVEN** a loaded page
- **WHEN** the operator plays a game with the rail selected
- **THEN** the client sends no high-score request

#### Scenario: The endpoint follows the configured origin

- **GIVEN** a build with `VITE_PENTIX_SERVER_ORIGIN` set to `http://127.0.0.1:3100`
- **WHEN** a caller builds the endpoint with the type `human` and with the type `both`
- **THEN** the human endpoint is `http://127.0.0.1:3100/v1/high-scores?type=human`
- **AND** the both endpoint is `http://127.0.0.1:3100/v1/high-scores?type=both`

#### Scenario: An empty origin keeps the page origin

- **GIVEN** a build with no `VITE_PENTIX_SERVER_ORIGIN` value
- **WHEN** a caller builds the human endpoint
- **THEN** the endpoint starts with `/v1/high-scores?type=human`

#### Scenario: A bad status fails the read

- **GIVEN** a server that answers `400` to the high-score read
- **WHEN** the operator selects `High scores`
- **THEN** the panel reports a failure
- **AND** it shows no row from that answer

#### Scenario: Another type fails the read

- **GIVEN** a read of `type=human` and an answer whose body carries `type` `both`
- **WHEN** the client reads that body
- **THEN** the read fails

#### Scenario: A late answer changes nothing

- **GIVEN** a read in flight and a newer read that already answered
- **WHEN** the older read answers
- **THEN** the panel keeps the rows of the newer read

### Requirement: The AI checkbox adds the AI table

The high-score panel SHALL hold one checkbox with the visible label `AI`. The checkbox SHALL carry the accessible name `AI`, and it SHALL be unchecked on the first paint. It SHALL be the only control of the panel.

While the checkbox is off, the read SHALL ask for `type=human` and the table SHALL hold human rows only. While the checkbox is on, the read SHALL ask for `type=both`. The table SHALL then hold the human rows and the AI rows of that one answer.

A change of the checkbox SHALL start one new read with the new `type` value. The checkbox state SHALL survive a switch to `Demo boards` and a switch back. The client SHALL NOT store the state beyond the page life.

#### Scenario: The unchecked box shows human rows only

- **GIVEN** a server whose human table holds two rows and whose AI table holds three rows
- **WHEN** the operator selects `High scores` with the checkbox off
- **THEN** the table holds the two human rows
- **AND** it holds no AI row

#### Scenario: The checked box shows both tables

- **GIVEN** the same server with the checkbox on
- **WHEN** the operator selects `High scores`
- **THEN** the table holds the human rows and the AI rows of the one answer
- **AND** each row marks its own type

#### Scenario: The checkbox starts a new read

- **GIVEN** a selected high-score panel with the checkbox off and human rows held
- **WHEN** the operator selects `AI`
- **THEN** the client sends one `type=both` request
- **AND** the panel shows its loading state until that answer arrives

#### Scenario: The checkbox survives a panel switch

- **GIVEN** a high-score panel whose checkbox is on
- **WHEN** the operator selects `Demo boards` and then `High scores`
- **THEN** the checkbox is still on
- **AND** the new read asks for `type=both`

### Requirement: The compact entry maps to one table row

Each entry of `scores` SHALL hold exactly `5` positions. Position `0` SHALL hold the session id, and position `1` SHALL hold the name. Position `2` SHALL hold the score as a non-negative integer. Position `3` SHALL hold the achievement date as one base64 timestamp. Position `4` SHALL hold the user type as `human` or `ai`.

The client SHALL decode position `3` through `decodeTimestamp` and then `utcDateFromMillis`. It SHALL build one `HighScoreRow` with `sessionId`, `name`, `score`, `achievedAt` as a UTC date string, and `type` from position `4`. The client SHALL keep the name verbatim. An entry that breaks this rule SHALL fail the whole read, so the panel SHALL never show a partial table.

#### Scenario: A stored row becomes one row

- **GIVEN** the entry `["S", "Ada", 1200, "AAAAZ6lqAAA", "human"]`
- **WHEN** the client decodes the entry
- **THEN** the row holds session id `S`, name `Ada`, and score `1200`
- **AND** its `type` is `human`
- **AND** its `achievedAt` is the UTC date string of that timestamp

#### Scenario: An AI entry marks its row

- **GIVEN** the entry `["S", "Corner AI", 900, "AAAAZ6lqAAA", "ai"]`
- **WHEN** the client decodes the entry
- **THEN** its `type` is `ai`

#### Scenario: One bad entry fails the read

- **GIVEN** a body whose second entry holds `4` positions
- **WHEN** the client reads that body
- **THEN** the read fails
- **AND** the panel shows no row of that body

#### Scenario: An unknown type fails the read

- **GIVEN** a body whose entry type is `bot`
- **WHEN** the client reads that body
- **THEN** the read fails

#### Scenario: An undecodable date fails the read

- **GIVEN** a body whose entry date is `not-base64`
- **WHEN** the client reads that body
- **THEN** the read fails

### Requirement: The table lists the whole answer in rank order

`HighScoreTable` SHALL list every row of the answer, in the order of the answer, and SHALL NOT sort or cap the list. The server bounds the answer at `1000` rows per table and at `2000` rows for a `both` read, so the table needs no row limit of its own. Row `n` SHALL carry the rank `n + 1`.

The table SHALL sit in one scroll region. The region SHALL take the measured height of the main board column, less the panel chrome above the list. That chrome is the panel toggle, the `AI` checkbox, the gaps, and the state line. The panel SHALL therefore end a little above the bottom of the board column, and only the list scrolls. A layout without a measurement SHALL bound the region at `40rem`. The region SHALL keep the header row in view while the list scrolls. The table SHALL carry one header row with `Rank`, `Name`, `Score`, and `Date`. The `Rank` column SHALL be wide enough for the value `1000`, and it SHALL align its values right. The table SHALL carry the accessible name `High scores`.

Each row SHALL show its rank, its name, its score as a plain integer, and its achievement date. The date SHALL show the day only. The table SHALL format it at render through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`, so the row shows the date of the browser zone. A row of an AI user SHALL carry the prefix `AI: ` in its name cell. A row of a human user SHALL show its name without a prefix. The table SHALL hold no type column.

The panel SHALL hold the `AI` checkbox as its only control. It SHALL hold no type drop-down, no sort, no pagination, no refresh button, and no row action. A row SHALL NOT be a button or a link. A row SHALL show no session statistic other than its score.

#### Scenario: Every row of the answer shows

- **GIVEN** a human answer with `12` entries
- **WHEN** the table renders
- **THEN** it lists `12` rows
- **AND** their ranks run from `1` to `12`

#### Scenario: Both tables share one list

- **GIVEN** a `both` answer with `36` AI rows and `2` human rows
- **WHEN** the table renders with the checkbox on
- **THEN** it lists `38` rows
- **AND** the two human rows sit below the AI rows
- **AND** each AI row name carries the `AI: ` prefix

#### Scenario: The list scrolls inside the panel

- **GIVEN** an answer with `40` rows and the high-score table beside the board
- **WHEN** the table renders
- **THEN** the scroll region matches the height of the board column, less the panel chrome
- **AND** the panel ends a little above the bottom of the board column
- **AND** only the list scrolls, while the page keeps its height
- **AND** the header row stays in view while the list scrolls

#### Scenario: The date shows the day only

- **GIVEN** a row whose `achievedAt` is `2026-11-29T10:00:00.000Z` and a browser zone of `Europe/Berlin`
- **WHEN** the row renders
- **THEN** its date cell reads `2026-11-29`
- **AND** the cell carries no time

#### Scenario: An AI row carries the prefix

- **GIVEN** an AI row named `Delphi 5` and a human row named `Ada`
- **WHEN** the table renders
- **THEN** the AI row name cell reads `AI: Delphi 5`
- **AND** the human row name cell reads `Ada`
- **AND** the header row carries no `Type` column

#### Scenario: The rank column fits four digits

- **GIVEN** a rank of `1000`
- **WHEN** the rank column renders
- **THEN** the value fits on one line
- **AND** the value aligns right

#### Scenario: The checkbox is the only control

- **GIVEN** a selected high-score panel with rows
- **WHEN** the operator reads the panel
- **THEN** it holds the `AI` checkbox and nothing else
- **AND** it holds no type drop-down, no sort control, no refresh button, and no session detail

- **GIVEN** a row whose `achievedAt` is `2026-11-29T10:00:00.000Z` and a browser zone of `Europe/Berlin`
- **WHEN** the row renders
- **THEN** its date cell reads `2026-11-29`
- **AND** the cell carries no time

#### Scenario: An AI row carries the prefix

- **GIVEN** an AI row named `Delphi 5` and a human row named `Ada`
- **WHEN** the table renders
- **THEN** the AI row name cell reads `AI: Delphi 5`
- **AND** the human row name cell reads `Ada`
- **AND** the header row carries no `Type` column

#### Scenario: The rank column fits four digits

- **GIVEN** a rank of `1000`
- **WHEN** the rank column renders
- **THEN** the value fits on one line
- **AND** the value aligns right

#### Scenario: The checkbox is the only control

- **GIVEN** a selected high-score panel with rows
- **WHEN** the operator reads the panel
- **THEN** it holds the `AI` checkbox and nothing else
- **AND** it holds no type drop-down, no sort control, no refresh button, and no session detail

### Requirement: The panel reports its read state

The panel SHALL show one state line above the table. It SHALL show `Loading high scores…` while the newest read is in flight and the panel holds no row. It SHALL show `No scores yet.` when the newest read answered with no entry. It SHALL show `High scores are unavailable.` when the newest read failed.

The panel SHALL keep the rows of the last good read while a read runs. It SHALL keep those rows when a read fails. A read SHALL NOT stop the page, a game session, or a demo-board session, and it SHALL NOT change a stored value.

After a successful session import, a visible high-score panel SHALL read again, so the new row appears without a page reload. A hidden panel SHALL NOT read, because its next selection reads already.

#### Scenario: The new score appears without a reload

- **GIVEN** a selected high-score panel and a player game that reaches `game-over`
- **WHEN** the session import answers `201`
- **THEN** the panel reads the list once more
- **AND** the table holds the new row

#### Scenario: A hidden panel waits for its selection

- **GIVEN** a rail-selected panel and a finished player game
- **WHEN** the session import answers `201`
- **THEN** the client sends no high-score read
- **AND** the next selection of `High scores` reads the list

#### Scenario: The first read shows its progress

- **GIVEN** a rail selected and no earlier read
- **WHEN** the operator selects `High scores`
- **THEN** the panel shows `Loading high scores…`
- **AND** the table holds no row

#### Scenario: An empty table says so

- **GIVEN** a server whose requested tables hold no row
- **WHEN** the answer holds an empty array
- **THEN** the panel shows `No scores yet.`

#### Scenario: A failed read keeps the last good rows

- **GIVEN** a panel that holds rows of an earlier read
- **WHEN** the next read fails
- **THEN** the panel shows `High scores are unavailable.`
- **AND** the table still lists the earlier rows

#### Scenario: The game keeps running during a read

- **GIVEN** a running attract demo
- **WHEN** the operator selects `High scores` and the read is in flight
- **THEN** the main board and every demo board keep their timers
- **AND** each session advances as it did before the selection

### Requirement: The panel writes its selection, its checkbox and its failed read

A change of the selection SHALL write one `debug` record `Right panel changed` with context key `panel` and the value `demo-boards` or `high-scores`.

A change of the `AI` checkbox SHALL write one `debug` record `AI scores shown` with context key `ai` and the value `true` or `false`.

A failed high-score read SHALL write one `warn` record `High scores load failed` with context key `endpoint` and the requested endpoint. The record SHALL carry no row value.

A selection of the already selected panel SHALL write no record. A checkbox change to its current value SHALL write no record. A read start, a successful read, and a row render SHALL write no record.

#### Scenario: A selection writes one record

- **GIVEN** a page that shows the rail
- **WHEN** the operator selects `High scores`
- **THEN** one record carries level `debug`, `Right panel changed`, and panel `high-scores`

#### Scenario: The checkbox writes one record

- **GIVEN** a selected high-score panel with the checkbox off
- **WHEN** the operator selects `AI`
- **THEN** one record carries level `debug`, `AI scores shown`, and `ai` `true`

#### Scenario: A failed read writes one record

- **GIVEN** a server that answers `500` to the high-score read
- **WHEN** the read fails
- **THEN** one record carries level `warn` and `High scores load failed`
- **AND** its context holds the endpoint

#### Scenario: A good read writes no record

- **GIVEN** a server that answers `200` with two rows
- **WHEN** the read succeeds
- **THEN** the panel writes no record

