## MODIFIED Requirements

### Requirement: The right panel shows one of two panels

`apps/pentix-web/src/games/pentix/RightPanel.tsx` SHALL render the right column of the game screen. The column SHALL hold one toggle with two buttons, `Demo boards` and `High scores`. The toggle SHALL carry the accessible name `Right panel`. Each button SHALL carry `aria-pressed` with its selected state.

The column SHALL show exactly one panel body at a time. The default selection SHALL be `Demo boards`. The selected body SHALL carry no `hidden` attribute. The other body SHALL carry `hidden`, so it takes no space, no pointer event, no focus, and no accessibility node. Both bodies SHALL stay mounted, so a timer and a component state survive a selection change.

The column SHALL keep one width for both selections. The width SHALL be `4` demo slots plus `3` rail gaps. Below `480` px it SHALL be `2` slots plus `1` gap. A selection SHALL therefore move no other part of the screen.

Each toggle button SHALL use the computed font family and the computed font size of one table entry of the high-score table. The toggle SHALL therefore read as one unit with the table below it. Each button label SHALL stay on one line at both rail widths.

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

#### Scenario: The toggle matches the table font

- **GIVEN** a selected high-score panel with at least one row
- **WHEN** the operator compares a toggle button with a table entry
- **THEN** both show the same font family
- **AND** both show the same font size
- **AND** each button label holds one line

### Requirement: The table lists the whole answer in rank order

`HighScoreTable` SHALL list every row of the answer, in the order of the answer, and SHALL NOT sort or cap the list. The table SHALL also list the current-player row of the running player session, placed by the rule of the current-player requirement. The server bounds the answer at `1000` rows per table and at `2000` rows for a `both` read, so the table needs no row limit of its own. Row `n` of the rendered list SHALL carry the rank `n + 1`.

The table SHALL sit in one scroll region. The region SHALL take the measured height of the main board column, less the panel chrome above the list. That chrome is the panel toggle, the `AI` checkbox, the gaps, and the state line. The panel SHALL therefore end a little above the bottom of the board column, and only the list scrolls. A layout without a measurement SHALL bound the region at `40rem`. The region SHALL keep the header row in view while the list scrolls. The table SHALL carry one header row with `Rank`, `Name`, `Score`, and `Date`. The `Rank` column SHALL be wide enough for the value `1000`, and it SHALL align its values right. The table SHALL carry the accessible name `High scores`.

The header row SHALL be opaque. Its background SHALL cover every row that scrolls under it, and no row text SHALL show through it. The header row SHALL gain its lighter text color from its text color, not from the opacity of the cell.

Each row SHALL show its rank, its name, its score as a plain integer, and its achievement date. The date SHALL show the day only. The table SHALL format it at render through `formatLocalDateTime` with `LOCAL_DATE_FORMAT`, so the row shows the date of the browser zone. A row of an AI user SHALL carry the prefix `AI: ` in its name cell. A row of a human user SHALL show its name without a prefix. The table SHALL hold no type column.

Each row element SHALL carry the class of its origin. A human row SHALL carry `scores__row--human`, an AI row SHALL carry `scores__row--ai`, and the current-player row SHALL carry `scores__row--current`. Those three classes SHALL set three different text colors, and each color SHALL stay legible on the panel background.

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

#### Scenario: The checkbox is the only control

- **GIVEN** a selected high-score panel with rows
- **WHEN** the operator reads the panel
- **THEN** it holds the `AI` checkbox and nothing else
- **AND** it holds no type drop-down, no sort control, no refresh button, and no session detail

## ADDED Requirements

### Requirement: The current-player row follows the running score

The table SHALL hold one current-player row while the player session holds at least one played piece. `apps/pentix-web/src/games/pentix/Game.tsx` SHALL build that row from the player game state, and it SHALL pass the row to the table through `RightPanel`. The row SHALL carry the player session id, the player name `Player01`, the current score of the session statistics, the current UTC date, and the type `human`.

`withCurrentPlayerRow(rows, currentRow)` in `apps/pentix-web/src/games/pentix/highScoreRows.ts` SHALL place that row and SHALL NOT move any answer row among themselves. The function SHALL put the current row before the first answer row whose score is lower. It SHALL put the row at the end when no answer row is lower. A tie SHALL therefore leave the current row below the equal answer rows, because the answer already orders a tie by the achievement date.

The table SHALL show the current row once. When the answer already holds the session id of the current row, the table SHALL show the answer row and SHALL add no second row.

The current row SHALL carry the name suffix ` (you)` in its name cell and the attribute `aria-current` with the value `true`. Color SHALL therefore not be the only marker of the row. A human answer row SHALL keep its name without that suffix. The score cell and the date cell SHALL follow the rule of the answer rows.

A player session in the `playing` or `paused` phase SHALL hold the row. A session in the `demo` or `demo-over` phase SHALL hold no row, because the attract demo is not the player. A session in the `game-over` phase SHALL hold no row. The import stores the finished session under a server session id. A current row at `game-over` would therefore sit beside the stored row as a second row of one result. The row SHALL leave the table when a new player session starts with no played piece. It SHALL also leave when the answer row of the same session id arrives.

The table SHALL move the scroll region to the current row when that row appears and when the panel becomes visible. The region SHALL therefore show the row of a game that starts while the operator reads the panel. It SHALL also show the row of a game that runs when the operator selects `High scores`. The scroll region SHALL keep the position that the operator chose while a score changes, so the row never drags the view away.

#### Scenario: The game over removes the current row

- **GIVEN** a selected high-score panel that shows the current row of a running game
- **WHEN** the player session reaches `game-over`
- **THEN** no row carries the class `scores__row--current`
- **AND** the table lists the answer rows
- **AND** the answer gains the stored row of the finished session after its import

#### Scenario: The list shows the row of a new game

- **GIVEN** a selected high-score panel whose list is longer than its scroll region
- **WHEN** the player starts a game and the current row appears
- **THEN** the scroll region moves to the bottom
- **AND** the current row is in view

#### Scenario: The selected panel shows the running row

- **GIVEN** a player game whose current row sits below the visible rows, with the rail selected
- **WHEN** the operator selects `High scores`
- **THEN** the scroll region shows the current row

#### Scenario: A score change keeps the scroll position

- **GIVEN** a visible current row and a scroll position that the operator chose
- **WHEN** the score rises and the row changes its rank
- **THEN** the scroll region keeps its position

#### Scenario: The row moves with the score

- **GIVEN** an answer with the scores `900`, `700`, and `300`
- **AND** a running player session with the score `500`
- **WHEN** the table renders
- **THEN** the current row sits at rank `3`
- **AND** the player session reaches the score `800`
- **WHEN** the table renders again
- **THEN** the current row sits at rank `2`
- **AND** the answer rows keep their order

#### Scenario: The row takes the top rank

- **GIVEN** an answer with the scores `900` and `700`
- **AND** a running player session with the score `1200`
- **WHEN** the table renders
- **THEN** the current row sits at rank `1`

#### Scenario: A tie leaves the current row below

- **GIVEN** an answer with the scores `900` and `700`
- **AND** a running player session with the score `900`
- **WHEN** the table renders
- **THEN** the current row sits at rank `2`
- **AND** the answer row with the score `900` keeps rank `1`

#### Scenario: The row marks the player

- **GIVEN** a running player session with the score `1200`
- **WHEN** the table renders
- **THEN** the current row name cell reads `Player01 (you)`
- **AND** the row carries `aria-current` with the value `true`
- **AND** its score cell reads `1200`

#### Scenario: The stored row replaces the current row

- **GIVEN** a table that shows the current-player row of the session `S`
- **WHEN** the answer of a later read holds session id `S`
- **THEN** the table shows exactly one row with session id `S`
- **AND** that row carries no name suffix ` (you)`

#### Scenario: The attract demo holds no current row

- **GIVEN** a page in the `demo` phase with the high-score panel selected
- **WHEN** the table renders
- **THEN** no row carries the class `scores__row--current`
- **AND** the table lists the answer rows only

#### Scenario: A fresh session holds no current row

- **GIVEN** a player session that holds no played piece
- **WHEN** the table renders
- **THEN** no row carries the class `scores__row--current`
