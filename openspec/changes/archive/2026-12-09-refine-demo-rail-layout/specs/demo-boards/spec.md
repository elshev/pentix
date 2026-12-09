## MODIFIED Requirements

### Requirement: A demo board shows only the primary statistics

The rail SHALL choose its layout from the number of selected demo boards. One board SHALL use one column and one row. Two boards SHALL use two columns and one row. Three to four boards SHALL use two columns and two rows. Five to six boards SHALL use three columns and two rows. Seven to nine boards SHALL use three columns and three rows. Ten to twelve boards SHALL use four columns and three rows. The rail's outer width SHALL stay at the four-slot width, so the main board and the high-score panel keep their place.

Each demo board SHALL render its own session's board at the session's stored `width`-by-`height` grid. The board SHALL color each cell by its `pieceKey` and overlay the active piece. The demo-board minos SHALL be as large as the rail's current column count and available height allow. The board slots plus the horizontal gaps SHALL fit inside the rail column. The complete grid SHALL fit between the panel toggle and the measured bottom of the main board column. No cell SHALL be smaller than `4` px, and no cell SHALL be larger than `26` px. Concretely, each board uses the stored `12` columns. The measurements are `1` px cell gaps, `4` px board padding, `4` px card padding, and `2` px of borders. Each board therefore occupies `12` times the mino size plus `31` px. A four-column wall makes the mino `11` px at desktop widths. It steps through `10`, `9`, `8`, and `7` px as the shell narrows. It is `6` px once four `7` px boards no longer fit side by side. A two-row three-column wall makes the width mino `15` px at desktop widths. It steps through `14`, `13`, `11`, `10`, and `9` px at the same breakpoints. The rail switches to two boards per row below `480` px, using the four-column mino. The client SHALL use the smaller of the column mino and a height mino. The height mino SHALL keep the selected row count inside the measured main-column height. Two rows therefore keep the larger mino. Three rows SHALL shrink until the third row fits. The horizontal gap between rail boards SHALL be the row gap plus `0.25rem` (`4` px at the default root). The card's header SHALL have two rows and no more. The first row SHALL show only the name of the engine currently assigned to that board. The client reads that name from the registry, so the row is not limited to a fixed list of engines. The name sits next to an `i` info icon. The info icon SHALL reveal that engine's name and its `description` together — the name repeated above the description. The icon does this while the pointer hovers over it or the icon has keyboard focus. The panel SHALL close when the pointer and the focus leave it. The description SHALL NOT be printed anywhere else on the card. The second row SHALL show exactly three values on one line that never wraps. The client reads these values from the board's own session statistics. The row shows `S` for `statistics.score`, `L` for `statistics.clearedLines`, and `P` for `statistics.blocks`, separated by commas. The full words `Score`, `Lines`, and `Pieces` SHALL be exposed as the abbreviated labels' tooltips. The row SHALL render at a slightly larger font than the previous `0.56rem` card line (`0.66rem`). When the session's status is `game-over`, the card SHALL keep the final locked board visible. The card SHALL draw a `Game over` overlay over the board area. The overlay follows the main board's game-over overlay (a dimmed backdrop with a `Game over` title) without its buttons. The overlay SHALL repeat the board's final `Score`, `Lines`, and `Pieces` values read from that session. The overlay SHALL render its title and values at a slightly larger font than the card statistics (`0.9rem` title, `0.7rem` values). The header SHALL NOT carry a separate game-over marker. The card SHALL NOT render a next-piece preview, a pieces statistics popup, action counters, a level selector, on-screen controls, or a pause overlay. The card SHALL read every value from the session snapshot rather than keeping client-side copies.

#### Scenario: The primary statistics match the board's session

- **GIVEN** a demo board whose session has a known score, cleared line count, and locked-piece count
- **WHEN** the board renders
- **THEN** its first header row shows the engine name
- **AND** its second header row shows those three values as `S`, `L`, and `P`
- **AND** it renders no other statistic

#### Scenario: The engine name and description are revealed by the info icon

- **GIVEN** a demo board whose engine has a non-empty description in the registry
- **WHEN** the pointer hovers over the card's `i` info icon
- **THEN** a panel shows the engine's name and that description together
- **AND** the panel closes when the pointer leaves the icon

#### Scenario: The info icon is keyboard reachable

- **GIVEN** a demo board with its `i` info icon
- **WHEN** the icon receives keyboard focus
- **THEN** the same name-and-description panel appears
- **AND** it disappears when focus leaves the icon

#### Scenario: The statistics row never wraps

- **GIVEN** a demo board whose session reports a five-digit score and three-digit line and piece counts
- **WHEN** the board renders at the rail's narrowest card width
- **THEN** `S`, `L`, and `P` appear on one line
- **AND** the card's height matches the other cards of its rail row

#### Scenario: A demo board renders no secondary statistics or controls

- **GIVEN** any demo-board session, including one whose engine recorded moves and rotations
- **WHEN** the board renders
- **THEN** it renders no next-piece preview, no pieces statistics popup, no action counters, no level selector, and no on-screen controls
- **AND** it renders no pause overlay

#### Scenario: Four boards make a two-by-two wall

- **GIVEN** a rail with four selected demo boards
- **WHEN** the rail renders at a desktop width
- **THEN** the grid uses two columns and two rows
- **AND** the mino is larger than the six-board mino at the same viewport
- **AND** two board slots plus one horizontal gap fit inside the four-slot rail width
- **AND** the grid ends above the main board column bottom
- **AND** every mini board still renders exactly `12` columns and `22` rows

#### Scenario: Six boards fill two rows of three

- **GIVEN** a rail with six selected demo boards
- **WHEN** the rail renders
- **THEN** the grid uses three columns and two rows
- **AND** the sixth board sits in the second row
- **AND** every demo-board mino is `15` by `15` pixels at a desktop width

#### Scenario: Nine boards fill three rows of three

- **GIVEN** a rail with nine selected demo boards
- **WHEN** the rail renders
- **THEN** the grid uses three columns and three rows
- **AND** the ninth board sits in the third row
- **AND** the mino is smaller than the six-board mino at the same viewport
- **AND** the grid bottom is not below the main board column bottom

#### Scenario: Two rows keep the larger mino

- **GIVEN** six boards and nine boards at the same viewport
- **WHEN** each rail renders
- **THEN** the six-board mino is larger than the nine-board mino
- **AND** both grids fit between the panel toggle and the main board column bottom

#### Scenario: The three rows stay above the column bottom

- **GIVEN** a rail with nine boards and a measured main-column height
- **WHEN** the rail renders at a desktop width
- **THEN** every cell is a whole-pixel size no smaller than `4` px
- **AND** the last row ends above the main board column bottom
- **AND** the rail creates no vertical page overflow of its own

#### Scenario: Twelve boards keep the four-column wall

- **GIVEN** a rail with twelve selected demo boards
- **WHEN** the rail renders at a desktop width
- **THEN** the grid uses four columns and three rows
- **AND** every demo-board mino is `11` by `11` pixels
- **AND** four board slots of `163` px plus three `0.85rem` (`13.6` px) horizontal gaps fit inside the rail column
- **AND** every mini board still renders exactly `12` columns and `22` rows

#### Scenario: The three-column wall steps down with the shell

- **GIVEN** the rail's two-row three-column grid
- **WHEN** the viewport narrows through `1089`, `1041`, `993`, `945`, and `800` px
- **THEN** the demo-board minos are `14`, `13`, `11`, `10`, and `9` pixels respectively
- **AND** three board slots plus two horizontal gaps still fit inside the rail at each of those widths

#### Scenario: The four-column wall steps down with the shell

- **GIVEN** the rail's four-column grid
- **WHEN** the viewport narrows through `1089`, `1041`, `993`, `945`, and `800` px
- **THEN** the demo-board minos are `10`, `9`, `8`, `7`, and `6` pixels respectively
- **AND** four board slots plus three horizontal gaps still fit inside the rail at each of those widths

#### Scenario: The rail gap is wider horizontally

- **GIVEN** the demo-board rail
- **WHEN** its grid gaps are measured
- **THEN** the horizontal gap is `0.25rem` wider than the `0.6rem` row gap (`4` px at the default root)
- **AND** the reserved slot width and the rail's column layout are unchanged by the extra gap

#### Scenario: A narrow viewport keeps two columns

- **GIVEN** a rail with six selected demo boards
- **WHEN** the viewport is at most `480` px wide
- **THEN** the grid uses two columns
- **AND** each board fits the two-slot rail width

#### Scenario: The values follow the session as it advances

- **GIVEN** a demo board whose session locks a piece and scores during auto-play
- **WHEN** the board re-renders
- **THEN** its shown score, lines, and pieces reflect the updated session statistics

#### Scenario: A finished demo board shows a game-over overlay

- **GIVEN** a demo board whose session reached `status` `game-over`
- **WHEN** the board renders
- **THEN** it keeps the final locked board visible
- **AND** a `Game over` overlay with a dimmed backdrop covers the board area
- **AND** the overlay carries no buttons
- **AND** the overlay lists the final score, lines, and pieces
- **AND** the card's header carries no separate game-over marker

#### Scenario: The overlay reports the final statistics

- **GIVEN** a demo board whose session ended with a known score, line count, and locked-piece count
- **WHEN** the board renders its game-over overlay
- **THEN** the overlay shows those three values under the `Game over` title
- **AND** its title and values are a little larger than the card's `S`/`L`/`P` line
- **AND** the values come from the same session snapshot as the card line

#### Scenario: The engine name follows the swapped engine

- **GIVEN** a demo board that received the `random` engine and session from the main board
- **WHEN** the board renders
- **THEN** its engine label reads `Random`
- **AND** its info panel reveals the `random` engine's description
- **AND** its statistics come from the session it received
