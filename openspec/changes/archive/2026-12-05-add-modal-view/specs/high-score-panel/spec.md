## MODIFIED Requirements

### Requirement: The dialog lists one game's best results

`GameHighScoreDialog` SHALL render while `Game` holds a target row. The dialog SHALL render its card through the `Modal` view of `modal-view`, and that view SHALL carry `role` `dialog`, `aria-modal` `true`, and `aria-labelledby` for its heading `Game high scores`. It SHALL hold one `Close` button and SHALL give that button to the view as its initial focus. It SHALL close on `Close` and on Escape through the view. The view SHALL move focus to `Close` when the dialog opens and back to the target button when it closes. The page and the board SHALL stay mounted.

While the dialog is open, the game key listener SHALL dispatch no action, so `Enter`, `Space`, and the digit keys start nothing behind the dialog.

Each open SHALL send one `GET <origin>/v1/high-scores/<sessionId>/game?type=<type>`. `type` SHALL be `human` while the shared `AI` checkbox is off and `both` while it is on. `gameHighScoreEndpoint(origin, sessionId, type)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL, and that module SHALL keep the origin rule.

The read SHALL succeed only for a `200` whose body carries `gameId`, the requested `type`, and a `scores` array of at most `20` entries. Each entry SHALL follow the compact entry rule of the panel. A bad status, another `type`, an absent or empty `gameId`, more than `20` entries, and one bad entry SHALL fail the whole read.

The table SHALL list every row of the answer in its order and SHALL assign the rank `n + 1` to row `n`. It SHALL carry one header row with `Rank`, `Name`, `Score`, and `Date`, and it SHALL carry the accessible name `Game high scores`. It SHALL hold no `Game` column and no `Play` column, because the dialog already names one game and that game holds one replay. Each row SHALL show its rank, name, score, and date. The date SHALL show the day only through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`. An AI row name SHALL carry the `AI: ` prefix. Each row SHALL carry its origin class, so the human and AI colors match the panel. The dialog SHALL mark the latest human row with `scores__row--latest` and the title `Latest score`.

The dialog SHALL carry one `Play` button in its header, beside `Close`. One game serves every row, so one control starts the replay and a per-row control would repeat it. That button SHALL carry `type` `button`, the glyph of the panel `Play` button, the visible label `Play`, and the accessible name `Replay the game of <name>`. `<name>` SHALL be the name of the row that opened the dialog. The button SHALL carry `disabled` while a player game runs. A press SHALL close the dialog and SHALL start the replay of that game through `score-replay-start`. The game SHALL then open at the level of the row that opened the dialog. The focus return rule of a `Close` SHALL NOT apply to that press, because the overlay then covers the stage.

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
- **AND** the shared checkbox is also on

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

#### Scenario: A hotkey starts nothing behind the dialog

- **GIVEN** an open dialog over a game-over board
- **WHEN** the player presses Enter
- **THEN** the client starts no game
- **AND** the board stays in the game-over phase
- **AND** the dialog stays open

#### Scenario: A stacked dialog keeps the game dialog

- **GIVEN** an open game dialog with an open authentication dialog over it
- **WHEN** the player presses Escape
- **THEN** the authentication dialog closes
- **AND** the game dialog stays open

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
