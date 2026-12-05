## MODIFIED Requirements

### Requirement: The right panel shows one of two panels

`apps/pentix-web/src/games/pentix/RightPanel.tsx` SHALL render the right column of the game screen. The column SHALL hold one toggle with two buttons, `Demo boards` and `High scores`. The toggle SHALL carry the accessible name `Right panel`. Each button SHALL carry `aria-pressed` with its selected state.

The column SHALL show exactly one panel body at a time. The default selection SHALL be `High scores`. The selected body SHALL carry no `hidden` attribute. The other body SHALL carry `hidden`, so it takes no space, no pointer event, no focus, and no accessibility node. Both bodies SHALL stay mounted, so a timer and a component state survive a selection change.

The first paint SHALL therefore show the high-score table and start its first read with the `AI` checkbox off. A selection of `High scores` SHALL show the table and start one read. A selection of `Demo boards` SHALL show the rail and start no selection read.

The column SHALL keep one width for both selections. The width SHALL be `4` demo slots plus `3` rail gaps. Below `480` px it SHALL be `2` slots plus `1` gap. A selection SHALL therefore move no other part of the screen.

Each toggle button SHALL use the computed font family and the computed font size of one table entry of the high-score table. The toggle SHALL therefore read as one unit with the table below it. Each button label SHALL stay on one line at both rail widths.

A selection SHALL NOT create, replace, or reset a game session or a demo-board session.

#### Scenario: The first paint shows the high scores

- **GIVEN** a freshly loaded page
- **WHEN** the operator reads the right panel
- **THEN** the toggle holds the two buttons `Demo boards` and `High scores`
- **AND** `High scores` carries `aria-pressed` `true`
- **AND** the table body carries no `hidden` attribute
- **AND** the rail body carries `hidden`
- **AND** the table starts one high-score read

#### Scenario: The high-score panel hides the rail

- **GIVEN** a running board set
- **WHEN** the operator selects `High scores`
- **THEN** the rail body carries `hidden`
- **AND** the table body carries no `hidden` attribute
- **AND** every demo-board session keeps its session id and its statistics

#### Scenario: The rail hides the table

- **GIVEN** a page that shows the high-score table
- **WHEN** the operator selects `Demo boards`
- **THEN** the table body carries `hidden`
- **AND** the rail body carries no `hidden` attribute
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

#### Scenario: The toggle matches the table font

- **GIVEN** a selected high-score panel with at least one row
- **WHEN** the operator compares a toggle button with a table entry
- **THEN** both show the same font family
- **AND** both show the same font size
- **AND** each button label holds one line

### Requirement: The panel reads the high-score list in one request

Each time the operator selects `High scores`, the client SHALL send one read of `GET <origin>/v1/high-scores`. The first paint with `High scores` selected SHALL send the same one read. The `type` value SHALL be `human` while the `AI` checkbox is off, and `both` while it is on. The client SHALL send one request per selection and SHALL NOT send a second request for the other type. `highScoreEndpoint(origin, type)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL. The origin SHALL come from `VITE_PENTIX_SERVER_ORIGIN`, and an empty value SHALL mean the page origin. That module SHALL hold the origin rule once, and `apps/pentix-web/src/logging/endpoint.ts` SHALL reuse it.

While the panel shows `Demo boards`, the client SHALL send no selection read. A stored session import SHALL still refresh the list under the rule of the refresh requirement, so a hidden panel can hold a newer answer.

Only the newest read SHALL change the panel. An answer to an older read SHALL leave the panel unchanged.

A read SHALL succeed only for a `200` response whose body carries the requested `type` and a `scores` array. Any other status, another `type`, a body that is not JSON, or one entry outside the row rule SHALL fail the whole read. A failed read SHALL send no further request by itself, and the next selection SHALL try again.

#### Scenario: The first paint sends one human request

- **GIVEN** a freshly loaded page with the `AI` checkbox off
- **WHEN** the page renders the right panel
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=human`
- **AND** it sends no second request for the other type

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

#### Scenario: The rail sends no selection read

- **GIVEN** a loaded page with the rail selected
- **WHEN** the operator plays a game with the rail selected
- **THEN** the selection sends no high-score request
- **AND** only a stored session import can refresh the hidden list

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

The high-score panel SHALL hold one checkbox with the visible label `AI`. The checkbox SHALL carry the accessible name `AI`, and it SHALL be unchecked on the first paint. It SHALL be the only filter control of the panel. The `...` button of a row SHALL be a row action, not a filter control.

While the checkbox is off, the read SHALL ask for `type=human` and the table SHALL hold human rows only. While the checkbox is on, the read SHALL ask for `type=both`. The table SHALL then hold the human rows and the AI rows of that one answer.

A change of the panel checkbox SHALL start one new read with the new `type` value. A change of the dialog checkbox SHALL filter the cached rows and SHALL send no request, under the dialog rule. The checkbox state SHALL survive a switch to `Demo boards` and a switch back. The client SHALL NOT store the state beyond the page life.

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

### Requirement: The table lists the whole answer in rank order

`HighScoreTable` SHALL list every row of the answer, in the order of the answer, and SHALL NOT sort or cap the list. The table SHALL also list the current-player row of the running player session, placed by the rule of the current-player requirement. The server bounds the answer at `1000` rows per table and at `2000` rows for a `both` read, so the table needs no row limit of its own. Row `n` of the rendered list SHALL carry the rank `n + 1`.

The table SHALL sit in one scroll region. The region SHALL take the measured height of the main board column, less the panel chrome above the list. That chrome is the panel toggle, the `AI` checkbox, the gaps, and the state line. The panel SHALL therefore end a little above the bottom of the board column, and only the list scrolls. A layout without a measurement SHALL bound the region at `40rem`. The region SHALL keep the header row in view while the list scrolls. The table SHALL carry one header row with `Rank`, `Name`, `Score`, `Date`, and two action columns. The `Rank` column SHALL be wide enough for the value `1000`, and it SHALL align its values right. The fifth column SHALL be wide enough for the `...` row action. The sixth column SHALL be wide enough for the `Play` icon. The visible header text of the fifth and sixth columns SHALL be empty, and each header cell SHALL keep the accessible name `Game scores` and `Replay game`. The table SHALL carry the accessible name `High scores`.

The header row SHALL be opaque. Its background SHALL cover every row that scrolls under it, and no row text SHALL show through it. The header row SHALL gain its lighter text color from its text color, not from the opacity of the cell.

Each row SHALL show its rank, its name, its score as a plain integer, its achievement date, its one `...` button, and its one `Play` button. The date SHALL show the day only. The table SHALL format it at render through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`, so the row shows the date of the browser zone. A row of an AI user SHALL carry the prefix `AI: ` in its name cell. A row of a human user SHALL show its name without a prefix. The table SHALL hold no type column.

Each row element SHALL carry the class of its origin. A human row SHALL carry `scores__row--human`, an AI row SHALL carry `scores__row--ai`, and the current-player row SHALL carry `scores__row--current`. The human row and the current-player row SHALL keep their current text colors. The AI row SHALL use a neutral gray text gradient. The gradient runs from a lighter gray on the left to a darker gray on the right. A solid gray fallback SHALL keep the text legible. Each origin SHALL stay legible on the panel background, and the action controls of an AI row SHALL stay legible as well.

The panel SHALL hold the `AI` checkbox as its only panel-level control. It SHALL hold no type drop-down, no sort, no pagination, and no refresh button. A row SHALL NOT be a button or a link. A stored row SHALL hold exactly two actions: the `...` button of its fifth cell and the `Play` button of its sixth cell. The current-player row SHALL hold no action. A row SHALL show no session statistic other than its score.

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

#### Scenario: The three origins carry three styles

- **GIVEN** a table that holds one human row, one AI row, and the current-player row
- **WHEN** the table renders with the checkbox on
- **THEN** the human row carries the class `scores__row--human`
- **AND** the AI row carries the class `scores__row--ai`
- **AND** the current-player row carries the class `scores__row--current`
- **AND** the AI row sets a gray text gradient
- **AND** the human row and the current-player row keep their own text colors

#### Scenario: The rank column fits four digits

- **GIVEN** a rank of `1000`
- **WHEN** the rank column renders
- **THEN** the value fits on one line
- **AND** the value aligns right

#### Scenario: The action headers carry no visible label

- **GIVEN** a selected high-score panel with rows
- **WHEN** the header row renders
- **THEN** the fifth header cell has no visible text
- **AND** the sixth header cell has no visible text
- **AND** the fifth header cell has the accessible name `Game scores`
- **AND** the sixth header cell has the accessible name `Replay game`

#### Scenario: The panel holds one checkbox and two actions per stored row

- **GIVEN** a selected high-score panel with rows
- **WHEN** the operator reads the panel
- **THEN** it holds the `AI` checkbox
- **AND** each stored row holds one `...` button in its fifth cell
- **AND** each stored row holds one `Play` button in its sixth cell
- **AND** it holds no type drop-down, no sort control, no refresh button, and no session detail

### Requirement: Each stored row carries a Scores button

`HighScoreTable` SHALL render one fifth column after the `Date` column and one sixth column after it. The fifth column SHALL carry the row action that opens the game high scores, and its visible header text SHALL be empty. The sixth column SHALL carry the replay action, and its visible header text SHALL be empty. Each row of the answer SHALL hold exactly one `...` button in the fifth column and one `Play` button in the sixth column. The `...` button SHALL carry `type` `button`, the visible label `...`, and the accessible name `Game scores for <name>`. `<name>` SHALL be the row name without the `AI: ` prefix and without the ` (you)` suffix.

The `Play` button SHALL carry `type` `button`, one play glyph as its visible content, and the accessible name `Replay the game of <name>`. The glyph SHALL stay on one line and SHALL carry `aria-hidden` with the value `true`, because the accessible name states the action. `<name>` SHALL follow the rule of the `...` button. The client SHALL read the glyph from one module value, so both tables show the same icon.

The fifth column SHALL fit the `...` label on one line at the rail width. The sixth column SHALL fit the glyph at that width. A button SHALL NOT change the origin class, the rank, or the date of its row. The row itself SHALL NOT become a button or a link. It SHALL NOT gain a focus stop. The two buttons are therefore the only focus stops of a stored row.

A double-click on a stored row SHALL open the game high scores of that row. It SHALL use the same target and the same one game read as the `...` button. The row's `...` button SHALL be the focus target that the dialog returns to. A double-click SHALL open the dialog once. A double-click whose target is inside a button SHALL NOT open a second dialog and SHALL NOT start a replay. A double-click on the current-player row and a double-click while row actions are disabled SHALL open nothing.

The current-player row SHALL carry no `...` button and no `Play` button, because the server holds no stored score for it yet.

A running player game SHALL disable both buttons of every stored row, because a replay would replace the session that the player is watching. A disabled button SHALL carry the `disabled` attribute and the title `Finish the game to use this action`, and it SHALL open no dialog and start no replay. A row with disabled actions SHALL ignore a double-click. A phase of `demo`, `demo-over`, or `game-over` SHALL leave both buttons enabled.

A `...` click SHALL set the dialog target to that row and SHALL start one game read. The dialog covers the table while it is open, so another row needs the dialog closed first. A click on another row after a close SHALL replace the target and SHALL start one new read. A later click on the same row SHALL start one more read.

A `Play` click SHALL start the replay of the game of that row through `score-replay-start`. It SHALL NOT set the dialog target and SHALL NOT send a game high-score read. A `Play` click on another row during a start SHALL replace the pending start.

#### Scenario: Every stored row holds one action of each kind

- **GIVEN** an answer with `12` stored rows
- **WHEN** the table renders
- **THEN** each row holds exactly one `...` button
- **AND** each row holds exactly one `Play` button
- **AND** the header row carries the two action columns
- **AND** each header cell has no visible text
- **AND** each button label and each glyph stays on one line

#### Scenario: The current row holds no action

- **GIVEN** an answer with `5` rows and a running player session
- **WHEN** the table renders
- **THEN** the current-player row holds no button
- **AND** a double-click on the current-player row opens no dialog
- **AND** every other row holds one `...` button and one `Play` button

#### Scenario: The button names its row

- **GIVEN** a human row named `Ada` and an AI row named `Delphi 5`
- **WHEN** the table renders
- **THEN** the human `...` button carries the accessible name `Game scores for Ada`
- **AND** the AI `...` button carries the accessible name `Game scores for Delphi 5`
- **AND** the human `Play` button carries the accessible name `Replay the game of Ada`

#### Scenario: A click opens the game scores

- **GIVEN** a selected high-score panel with a stored row `S`
- **WHEN** the player activates the `...` button of `S`
- **THEN** the dialog names the game of row `S`
- **AND** the client sends one game high-score read for `S`

#### Scenario: A double-click opens the game scores

- **GIVEN** a selected high-score panel with a stored row `S`
- **WHEN** the player double-clicks an empty cell of `S`
- **THEN** the dialog names the game of row `S`
- **AND** the client sends one game high-score read for `S`
- **AND** focus returns to the `...` button of `S` when the dialog closes

#### Scenario: A double-click on an action opens one dialog

- **GIVEN** a selected high-score panel with a stored row `S`
- **WHEN** the player double-clicks the `...` button of `S`
- **THEN** the client sends one game high-score read for `S`
- **AND** the row double-click handler opens no second dialog
- **AND** no replay starts

#### Scenario: The row stays non-focusable

- **GIVEN** a stored row with its two buttons
- **WHEN** the player reads the row
- **THEN** the row carries no button role and no link role
- **AND** the row carries no tab stop

#### Scenario: Another row replaces the target

- **GIVEN** a closed dialog that last showed row `S`
- **WHEN** the player activates the `...` button of row `T`
- **THEN** the dialog shows the rows of the game of `T`
- **AND** the client sent one read for `T`
- **AND** it shows no row of `S`

#### Scenario: A running game disables the row actions

- **GIVEN** a player game in the `playing` phase and a stored row
- **WHEN** the table renders
- **THEN** the `...` button and the `Play` button of that row carry `disabled`
- **AND** each carries the title `Finish the game to use this action`
- **AND** no dialog opens and no replay starts from that row
- **AND** a double-click on that row opens nothing
- **AND** the same holds in the `paused` phase

#### Scenario: A finished game enables the row actions

- **GIVEN** a player game that reached `game-over`
- **WHEN** the table renders
- **THEN** both buttons of every stored row answer a click
- **AND** the `Play` button starts the replay of its row

#### Scenario: A Play click starts the replay

- **GIVEN** a selected high-score panel with a stored row `S`
- **WHEN** the player activates the `Play` button of `S`
- **THEN** the client sends one replay read for `S`
- **AND** the dialog stays closed
- **AND** the client sends no game high-score read

#### Scenario: The Play column fits the icon

- **GIVEN** a selected high-score panel at the rail width
- **WHEN** the header row renders
- **THEN** the sixth column follows the fifth
- **AND** each `Play` icon stays on one line
- **AND** every other column keeps its width

### Requirement: The dialog lists one game's best results

`GameHighScoreDialog` SHALL render while `Game` holds a target row. The dialog SHALL render its card through the `Modal` view of `modal-view`, and that view SHALL carry `role` `dialog`, `aria-modal` `true`, and `aria-labelledby` for its heading `Game high scores`. It SHALL hold one `Close` button and SHALL give that button to the view as its initial focus. It SHALL close on `Close` and on Escape through the view. The view SHALL move focus to `Close` when the dialog opens and back to the target button when it closes. The page and the board SHALL stay mounted.

While the dialog is open, the game key listener SHALL dispatch no action, so `Enter`, `Space`, and the digit keys start nothing behind the dialog.

Each open SHALL send one `GET <origin>/v1/high-scores/<sessionId>/game?type=both`. The dialog SHALL read both user types once per open, whatever the shared `AI` checkbox holds. `gameHighScoreEndpoint(origin, sessionId, type)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL, and that module SHALL keep the origin rule.

The read SHALL succeed only for a `200` whose body carries `gameId`, the requested `type` `both`, and a `scores` array of at most `20` entries. Each entry SHALL follow the compact entry rule of the panel. A bad status, another `type`, an absent or empty `gameId`, more than `20` entries, and one bad entry SHALL fail the whole read.

The dialog SHALL keep the rows of the answer and SHALL derive the visible rows locally. While the shared `AI` checkbox is off, the visible rows SHALL hold only rows of type `human`. While it is on, the visible rows SHALL hold every row of the answer. A change of the dialog checkbox SHALL change the visible rows and SHALL send no request. The `20` row cap SHALL apply to the cached answer before the local filter. A human filter can therefore show fewer than `20` rows when AI rows fill part of the answer.

The table SHALL list every visible row in the order of the answer and SHALL assign the rank `n + 1` to row `n`. It SHALL carry one header row with `Rank`, `Name`, `Score`, and `Date`, and it SHALL carry the accessible name `Game high scores`. It SHALL hold no `Game` column and no `Play` column, because the dialog already names one game and that game holds one replay. Each row SHALL show its rank, name, score, and date. The date SHALL show the day only through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`. An AI row name SHALL carry the `AI: ` prefix. Each row SHALL carry its origin class, so the human and AI styles match the panel. The dialog SHALL mark the latest human row of the visible rows with `scores__row--latest` and the title `Latest score`.

The dialog SHALL carry one `Play` button in its header, beside `Close`. One game serves every row, so one control starts the replay and a per-row control would repeat it. That button SHALL carry `type` `button`, the glyph of the panel `Play` button, the visible label `Play`, and the accessible name `Replay the game of <name>`. `<name>` SHALL be the name of the row that opened the dialog. The button SHALL carry `disabled` while a player game runs. A press SHALL close the dialog and SHALL start the replay of that game through `score-replay-start`. The game SHALL then open at the level of the row that opened the dialog. The focus return rule of a `Close` SHALL NOT apply to that press, because the overlay then covers the stage.

The dialog SHALL hold no current-player row and no ` (you)` suffix. It SHALL hold no sort control, no pagination, no refresh button, and no row action. It SHALL keep no session statistic other than the score. The dialog SHALL hold one `AI` checkbox that reads and changes the shared `showAiScores` value. A change of that checkbox SHALL filter the cached rows and SHALL send no request. When the dialog closes after its checkbox changed, the panel SHALL read the list once so its rows match the shared value.

The dialog SHALL show one state line above its table. It SHALL show `Loading game high scores…` while the newest read is in flight and the dialog holds no row. It SHALL show `No scores yet.` when the visible rows are empty. It SHALL show `Game high scores are unavailable.` when the newest read failed. The dialog SHALL keep the rows of its last good read while a read runs and after a failed read.

Only the newest read SHALL change the dialog. A late answer SHALL leave the dialog unchanged. A closed dialog SHALL show no row, and a late answer SHALL NOT reopen it. The dialog SHALL keep the `gameId` of its newest good answer, so the next change can start a session from it.

A failed read SHALL write one `warn` record `Game high scores load failed` with the context keys `endpoint` and `sessionId`. A read start, a good read, and a row render SHALL write no record.

The dialog SHALL NOT pause the main board, the attract demo, or a demo board.

#### Scenario: A click reads one game with both types

- **GIVEN** a selected high-score panel with the `AI` checkbox off
- **WHEN** the player activates the `...` button of row `S`
- **THEN** the client sends one `GET <origin>/v1/high-scores/S/game?type=both`
- **AND** the dialog shows `Loading game high scores…` until the answer arrives
- **AND** the table lists the human rows of that answer
- **AND** the client sends no `type=human` request and no second request

#### Scenario: The checkbox adds the AI rows without a read

- **GIVEN** an open dialog with the `AI` checkbox off and an answer that holds human and AI rows
- **WHEN** the player selects `AI`
- **THEN** the table lists the human and AI rows of the cached answer
- **AND** the client sends no request
- **AND** the shared checkbox is also on

#### Scenario: The checkbox hides the AI rows without a read

- **GIVEN** an open dialog with the `AI` checkbox on and an answer that holds human and AI rows
- **WHEN** the player clears `AI`
- **THEN** the table holds only the human rows of the cached answer
- **AND** the client sends no request
- **AND** the shared checkbox is also off

#### Scenario: Closing after a checkbox change refreshes the panel

- **GIVEN** an open dialog whose `AI` checkbox changed
- **WHEN** the dialog closes
- **THEN** the panel reads the list once with the current type
- **AND** the panel rows match the shared value

#### Scenario: A human-only filter can show fewer rows

- **GIVEN** a `both` answer with `12` human rows and `8` AI rows
- **WHEN** the player clears `AI`
- **THEN** the table lists `12` rows
- **AND** the client sends no third read

#### Scenario: The dialog shows at most twenty rows

- **GIVEN** a game with `35` finished sessions and `21` distinct users
- **WHEN** the dialog renders the answer
- **THEN** the cached answer holds `20` rows
- **AND** the visible rows hold at most `20` rows
- **AND** their ranks run from `1` upward without a gap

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
- **AND** focus returns to the `...` button that opened it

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

#### Scenario: The dialog holds one Play button for its game

- **GIVEN** an open dialog over an answer with `12` rows
- **WHEN** the dialog renders
- **THEN** its header holds exactly one `Play` button beside `Close`
- **AND** no row holds a `Play` button
- **AND** the header row carries no `Play` column and no `Game` column

#### Scenario: The dialog Play starts the replay and closes

- **GIVEN** an open dialog that row `S` opened
- **WHEN** the player activates the header `Play` button
- **THEN** the dialog closes
- **AND** the client sends one replay read for `S`
- **AND** the overlay covers the board stage
- **AND** focus does not return to the `...` button of `S`

### Requirement: A stored replay refreshes the visible score tables

A high-score panel SHALL read the list again after an import that stores a session, whether the panel is visible or hidden. An open game dialog SHALL also read its game again. That import is a finished player session, a finished rail session of a player board set, and the replay import of a replayed game. A hidden panel SHALL therefore hold the new rows when the operator selects it. Its selection SHALL still start its own read.

A stored import that adds a row SHALL therefore add it to the next answer. A replay that replaces a row SHALL leave the old row out of the next answer. An import that stores nothing SHALL leave the rows of the tables unchanged.

#### Scenario: A replaced row leaves the table

- **GIVEN** a selected high-score panel that lists the row of session `S`
- **WHEN** the replay of that game replaces `S` with session `T`
- **THEN** the panel reads the list once more
- **AND** the table lists no row of `S`
- **AND** the table lists the row of `T`

#### Scenario: A stored replay refreshes the open dialog

- **GIVEN** an open game dialog and a rail replay of that game
- **WHEN** the import of the rail session answers `201`
- **THEN** the dialog reads its game once more

#### Scenario: A hidden panel holds the new row

- **GIVEN** a rail-selected panel and a finished player game
- **WHEN** the session import answers `201`
- **THEN** the client reads the list once even while the rail shows
- **AND** the next selection of `High scores` shows the new row

#### Scenario: A rail import refreshes the list

- **GIVEN** a selected high-score panel with the `AI` checkbox on
- **WHEN** a finished rail session import answers `201`
- **THEN** the client reads the list once more
- **AND** the table holds the new AI row

#### Scenario: A weaker replay changes no table

- **GIVEN** a selected high-score panel that lists the row of session `S`
- **WHEN** a replay answers `200` with `stored` `false`
- **THEN** the client reads no list
- **AND** the table keeps its rows
