## MODIFIED Requirements

### Requirement: The current-player row follows the running score

The table SHALL hold one current-player row while the player session holds at
least one played piece. `apps/pentix-web/src/games/pentix/Game.tsx` SHALL build
that row from the player game state, and it SHALL pass the row to the table
through `RightPanel`. The row SHALL carry the player session id, the player name,
the current score of the session statistics, the current UTC date, and the type
`human`.

The player name SHALL be the name of the signed-in user. A page that holds no
valid token SHALL show `PLAYER_NAME`, which is `Player01`. The name SHALL come
from the one authentication state of the page, so a sign-in or a logout changes
the name of the next render.

`withCurrentPlayerRow(rows, currentRow)` in
`apps/pentix-web/src/games/pentix/highScoreRows.ts` SHALL place that row and SHALL
NOT move any answer row among themselves. The function SHALL put the current row
before the first answer row whose score is lower. It SHALL put the row at the end
when no answer row is lower. A tie SHALL therefore leave the current row below the
equal answer rows, because the answer already orders a tie by the achievement
date.

The table SHALL show the current row once. When the answer already holds the
session id of the current row, the table SHALL show the answer row and SHALL add
no second row.

The current row SHALL carry the name suffix ` (you)` in its name cell and the
attribute `aria-current` with the value `true`. Color SHALL therefore not be the
only marker of the row. A human answer row SHALL keep its name without that
suffix. The score cell and the date cell SHALL follow the rule of the answer
rows.

A player session in the `playing` or `paused` phase SHALL hold the row. A session
in the `demo` or `demo-over` phase SHALL hold no row, because the attract demo is
not the player. A session in the `game-over` phase SHALL hold no row. The import
stores the finished session under a server session id. A current row at
`game-over` would therefore sit beside the stored row as a second row of one
result. The row SHALL leave the table when a new player session starts with no
played piece. It SHALL also leave when the answer row of the same session id
arrives.

The table SHALL move the scroll region to the current row when that row appears
and when the panel becomes visible. The region SHALL therefore show the row of a
game that starts while the operator reads the panel. It SHALL also show the row of
a game that runs when the operator selects `High scores`. The scroll region SHALL
keep the position that the operator chose while a score changes, so the row never
drags the view away.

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

- **GIVEN** a player game whose current row sits below the visible rows, with the
  rail selected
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

#### Scenario: A guest row marks the player

- **GIVEN** a guest page and a running player session with the score `1200`
- **WHEN** the table renders
- **THEN** the current row name cell reads `Player01 (you)`
- **AND** the row carries `aria-current` with the value `true`
- **AND** its score cell reads `1200`

#### Scenario: A signed-in row carries the user name

- **GIVEN** a page signed in as `Ada` and a running player session
- **WHEN** the table renders
- **THEN** the current row name cell reads `Ada (you)`
- **AND** it reads no `Player01` value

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

