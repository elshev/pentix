## ADDED Requirements

### Requirement: Each stored row carries a Scores button

`HighScoreTable` SHALL render one fifth column with the header `Game`, after the `Date` column. Each row of the answer SHALL hold exactly one `Scores` button in that column. The button SHALL carry `type` `button`, the visible label `Scores`, and the accessible name `Game scores for <name>`. `<name>` SHALL be the row name without the `AI: ` prefix and without the ` (you)` suffix.

The `Game` column SHALL fit the `Scores` label on one line at the rail width. The button SHALL NOT change the origin class, the rank, or the date of its row. The row itself SHALL NOT become a button or a link, so the table keeps one focus stop per stored row.

The current-player row SHALL carry no button, because the server holds no stored score for it yet.

A click SHALL set the dialog target to that row and SHALL start one game read. The dialog covers the table while it is open, so another row needs the dialog closed first. A click on another row after a close SHALL replace the target and SHALL start one new read. A later click on the same row SHALL start one more read.

#### Scenario: Every stored row holds one button

- **GIVEN** an answer with `12` stored rows
- **WHEN** the table renders
- **THEN** each row holds exactly one `Scores` button
- **AND** the header row carries the `Game` column
- **AND** each button label stays on one line

#### Scenario: The current row holds no button

- **GIVEN** an answer with `5` rows and a running player session
- **WHEN** the table renders
- **THEN** the current-player row holds no button
- **AND** every other row holds one button

#### Scenario: The button names its row

- **GIVEN** a human row named `Ada` and an AI row named `Delphi 5`
- **WHEN** the table renders
- **THEN** the human button carries the accessible name `Game scores for Ada`
- **AND** the AI button carries the accessible name `Game scores for Delphi 5`

#### Scenario: The row stays non-interactive

- **GIVEN** a stored row with its button
- **WHEN** the player clicks an empty cell of that row
- **THEN** no dialog opens
- **AND** the row carries no button role and no link role

#### Scenario: A click opens the game scores

- **GIVEN** a selected high-score panel
- **WHEN** the player activates the `Scores` button of row `S`
- **THEN** the dialog names the game of row `S`
- **AND** the client sends one game high-score read for `S`

#### Scenario: Another row replaces the target

- **GIVEN** a closed dialog that last showed row `S`
- **WHEN** the player activates the `Scores` button of row `T`
- **THEN** the dialog shows the rows of the game of `T`
- **AND** the client sent one read for `T`
- **AND** it shows no row of `S`

### Requirement: The dialog lists one game's best results

`GameHighScoreDialog` SHALL render while `Game` holds a target row. The dialog SHALL carry `role` `dialog`, `aria-modal` `true`, and `aria-labelledby` for its heading `Game high scores`. It SHALL hold one `Close` button. It SHALL close on `Close` and on Escape. It SHALL move focus to `Close` when it opens and back to the target button when it closes. The page and the board SHALL stay mounted.

Each open SHALL send one `GET <origin>/v1/high-scores/<sessionId>/game?type=<type>`. `type` SHALL be `human` while the shared `AI` checkbox is off and `both` while it is on. `gameHighScoreEndpoint(origin, sessionId, type)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL, and that module SHALL keep the origin rule.

The read SHALL succeed only for a `200` whose body carries `gameId`, the requested `type`, and a `scores` array of at most `20` entries. Each entry SHALL follow the compact entry rule of the panel. A bad status, another `type`, an absent or empty `gameId`, more than `20` entries, and one bad entry SHALL fail the whole read.

The table SHALL list every row of the answer in its order and SHALL assign the rank `n + 1` to row `n`. It SHALL carry one header row with `Rank`, `Name`, `Score`, and `Date`, and it SHALL carry the accessible name `Game high scores`. It SHALL hold no `Game` column, because the dialog already names one game. Each row SHALL show its rank, name, score, and date. The date SHALL show the day only through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`. An AI row name SHALL carry the `AI: ` prefix. Each row SHALL carry its origin class, so the human and AI colors match the panel. The dialog SHALL mark the latest human row with `scores__row--latest` and the title `Latest score`.

The dialog SHALL hold no current-player row and no ` (you)` suffix. It SHALL hold no sort control, no pagination, no refresh button, and no row action. It SHALL keep no session statistic other than the score. The dialog SHALL hold one `AI` checkbox that reads and changes the shared `showAiScores` value. A change of that checkbox SHALL start one new read while the dialog is open.

The dialog SHALL show one state line above its table. It SHALL show `Loading game high scores…` while the newest read is in flight and the dialog holds no row. It SHALL show `No scores yet.` when the newest read answered with no entry. It SHALL show `Game high scores are unavailable.` when the newest read failed. The dialog SHALL keep the rows of its last good read while a read runs and after a failed read.

Only the newest read SHALL change the dialog. A late answer SHALL leave the dialog unchanged. A closed dialog SHALL show no row, and a late answer SHALL NOT reopen it. The dialog SHALL keep the `gameId` of its newest good answer, so the next change can start a session from it.

A failed read SHALL write one `warn` record `Game high scores load failed` with the context keys `endpoint` and `sessionId`. A read start, a good read, and a row render SHALL write no record.

The dialog SHALL NOT pause the main board, the attract demo, or a demo board.

#### Scenario: A click reads one game

- **GIVEN** a selected high-score panel with the `AI` checkbox off
- **WHEN** the player activates the `Scores` button of row `S`
- **THEN** the client sends one `GET <origin>/v1/high-scores/S/game?type=human`
- **AND** the dialog shows `Loading game high scores…` until the answer arrives
- **AND** the table lists the rows of that answer

#### Scenario: The checkbox adds the AI rows

- **GIVEN** an open dialog with the `AI` checkbox off and a human answer
- **WHEN** the player selects `AI`
- **THEN** the client sends one `type=both` read
- **AND** the table lists the human and AI rows of the answer
- **AND** the panel checkbox is also on

#### Scenario: The dialog shows at most twenty rows

- **GIVEN** a game with `35` finished sessions and `21` distinct users
- **WHEN** the dialog renders the answer
- **THEN** the table lists `20` rows
- **AND** their ranks run from `1` to `20`

#### Scenario: The ranks follow the answer

- **GIVEN** an answer with the scores `1200`, `900`, and `900`
- **WHEN** the table renders
- **THEN** the rows appear in the answer order
- **AND** their ranks are `1`, `2`, and `3`

#### Scenario: The table marks the latest human row

- **GIVEN** an answer with two human rows and one later AI row
- **WHEN** the table renders
- **THEN** the newer human row carries `scores__row--latest`
- **AND** no other row carries that class

#### Scenario: An empty game says so

- **GIVEN** an answer whose `scores` array is empty
- **WHEN** the dialog renders
- **THEN** it shows `No scores yet.`
- **AND** its table holds no row

#### Scenario: A failed read keeps the earlier rows

- **GIVEN** a dialog that holds the rows of an earlier good read
- **WHEN** the next read fails
- **THEN** it shows `Game high scores are unavailable.`
- **AND** its table still lists the earlier rows
- **AND** one record carries level `warn` and `Game high scores load failed`

#### Scenario: A late answer changes nothing

- **GIVEN** two reads in flight where the newer one already answered
- **WHEN** the older read answers
- **THEN** the dialog keeps the rows of the newer read

#### Scenario: An older read that fails writes its record

- **GIVEN** two reads in flight where the newer one already answered
- **WHEN** the older read fails
- **THEN** one record carries level `warn` and `Game high scores load failed`
- **AND** the dialog keeps the rows of the newer read

#### Scenario: Close returns the focus

- **GIVEN** an open dialog
- **WHEN** the player presses Escape
- **THEN** the dialog closes
- **AND** focus returns to the `Scores` button that opened it

#### Scenario: The game keeps running behind the dialog

- **GIVEN** an open dialog over a playing game and two demo boards
- **WHEN** a gravity interval elapses
- **THEN** the main board applies its tick
- **AND** each demo board applies its tick

#### Scenario: The dialog keeps the game identity

- **GIVEN** an answer that carries `gameId` `G`
- **WHEN** the dialog renders its rows
- **THEN** its read state holds `gameId` `G`
- **AND** the next open starts a read for the session of `G`


## MODIFIED Requirements

### Requirement: The table lists the whole answer in rank order

`HighScoreTable` SHALL list every row of the answer, in the order of the answer, and SHALL NOT sort or cap the list. The table SHALL also list the current-player row of the running player session, placed by the rule of the current-player requirement. The server bounds the answer at `1000` rows per table and at `2000` rows for a `both` read, so the table needs no row limit of its own. Row `n` of the rendered list SHALL carry the rank `n + 1`.

The table SHALL sit in one scroll region. The region SHALL take the measured height of the main board column, less the panel chrome above the list. That chrome is the panel toggle, the `AI` checkbox, the gaps, and the state line. The panel SHALL therefore end a little above the bottom of the board column, and only the list scrolls. A layout without a measurement SHALL bound the region at `40rem`. The region SHALL keep the header row in view while the list scrolls. The table SHALL carry one header row with `Rank`, `Name`, `Score`, `Date`, and `Game`. The `Rank` column SHALL be wide enough for the value `1000`, and it SHALL align its values right. The `Game` column SHALL be wide enough for the `Scores` label. The table SHALL carry the accessible name `High scores`.

The header row SHALL be opaque. Its background SHALL cover every row that scrolls under it, and no row text SHALL show through it. The header row SHALL gain its lighter text color from its text color, not from the opacity of the cell.

Each row SHALL show its rank, its name, its score as a plain integer, its achievement date, and its one `Scores` button. The date SHALL show the day only. The table SHALL format it at render through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`, so the row shows the date of the browser zone. A row of an AI user SHALL carry the prefix `AI: ` in its name cell. A row of a human user SHALL show its name without a prefix. The table SHALL hold no type column.

Each row element SHALL carry the class of its origin. A human row SHALL carry `scores__row--human`, an AI row SHALL carry `scores__row--ai`, and the current-player row SHALL carry `scores__row--current`. Those three classes SHALL set three different text colors, and each color SHALL stay legible on the panel background.

The panel SHALL hold the `AI` checkbox as its only panel-level control. It SHALL hold no type drop-down, no sort, no pagination, and no refresh button. A row SHALL NOT be a button or a link. A stored row SHALL hold exactly one action, the `Scores` button of its `Game` cell. The current-player row SHALL hold no action. A row SHALL show no session statistic other than its score.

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

#### Scenario: The current row joins the list

- **GIVEN** a human answer with `5` rows and a running player session
- **WHEN** the table renders
- **THEN** it lists `6` rows
- **AND** their ranks run from `1` to `6`
- **AND** exactly one row carries the class `scores__row--current`

#### Scenario: The list scrolls inside the panel

- **GIVEN** an answer with `40` rows and the high-score table beside the board
- **WHEN** the table renders
- **THEN** the scroll region matches the height of the board column, less the panel chrome
- **AND** the panel ends a little above the bottom of the board column
- **AND** only the list scrolls, while the page keeps its height
- **AND** the header row stays in view while the list scrolls

#### Scenario: The header hides the rows below it

- **GIVEN** a table of `40` rows with the header row in view
- **WHEN** the operator scrolls the list down
- **THEN** no row text shows through the header row
- **AND** the header text stays lighter than the row text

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

#### Scenario: The three origins carry three colors

- **GIVEN** a table that holds one human row, one AI row, and the current-player row
- **WHEN** the table renders with the checkbox on
- **THEN** the human row carries the class `scores__row--human`
- **AND** the AI row carries the class `scores__row--ai`
- **AND** the current-player row carries the class `scores__row--current`
- **AND** the three classes set three different text colors

#### Scenario: The rank column fits four digits

- **GIVEN** a rank of `1000`
- **WHEN** the rank column renders
- **THEN** the value fits on one line
- **AND** the value aligns right

#### Scenario: The panel holds one checkbox and one button per stored row

- **GIVEN** a selected high-score panel with rows
- **WHEN** the operator reads the panel
- **THEN** it holds the `AI` checkbox
- **AND** each stored row holds one `Scores` button in its `Game` cell
- **AND** it holds no type drop-down, no sort control, no refresh button, and no session detail

### Requirement: The AI checkbox adds the AI table

The high-score panel SHALL hold one checkbox with the visible label `AI`. The checkbox SHALL carry the accessible name `AI`, and it SHALL be unchecked on the first paint. It SHALL be the only filter control of the panel. The `Scores` button of a row SHALL be a row action, not a filter control.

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




