## ADDED Requirements

### Requirement: The main demo board keeps a compact piece history

The browser SHALL keep a piece history for the main board while it runs the attract demo. One entry SHALL describe one locked piece as one compact JSON array of four or five items. Items `0` to `3` SHALL be the catalog `pieceId`, the angle step `angleStep`, the rotation point `row`, and the rotation point `column` of the locked piece. Item `4` SHALL be absent when the lock cleared no line. Item `4` SHALL list one `[row, cells]` pair per cleared row, in ascending row order. `row` SHALL be the row index before the clear. `cells` SHALL be base64 with one byte per board column, byte `0` for an empty cell, and byte `pieceId + 1` for a mino of that catalog piece.

A main demo lock SHALL append exactly one entry. A rail demo lock, a player tick, a player drop, a blocked action, and a tick that does not lock SHALL append no entry. A new session, a `start`, `restart`, `demo`, `replay`, or `demoRestart` action, and a `swapBoard` action SHALL clear the main history. A level change and a demo pause SHALL keep every entry.

The history SHALL live in page memory only. It SHALL NOT reach the server, the storage, or the client log. A stored document SHALL be one JSON object with `v` as the format version and `e` as the entry list. `PIECE_HISTORY_VERSION` SHALL be `1`. `encodePieceHistory` SHALL produce that object as JSON text. `decodePieceHistory` SHALL accept version `1` and SHALL reject any other version. It SHALL reject a malformed entry, a `pieceId` outside the catalog, an `angleStep` outside `0` to `3`, a negative row or column, and an empty cleared-line list. The JSON of one two-entry history SHALL be `{"v":1,"e":[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]}`.

#### Scenario: A main demo lock appends a four-item entry

- **GIVEN** a main demo board with an empty history
- **WHEN** a `demoTick` or `demoAction` locks a piece and clears no line
- **THEN** the main history holds one entry
- **AND** the entry is `[pieceId, angleStep, row, column]` of the locked piece
- **AND** the entry holds four items

#### Scenario: A lock with a line clear records the row and its colours

- **GIVEN** a main demo board whose lock fills row `21` and clears it
- **WHEN** the lock is applied
- **THEN** the entry holds the placement in items `0` to `3`
- **AND** item `4` holds `[21, cells]`
- **AND** `cells` decodes to the mino colour byte of every cell of row `21`
- **AND** the byte of a piece mino is `pieceId + 1`

#### Scenario: A non-locking operation adds no entry

- **GIVEN** a main demo board with entries
- **WHEN** a blocked `demoAction` or a `demoTick` that moves the piece down is applied
- **THEN** the main history keeps the same entries

#### Scenario: Rail demos and player games record nothing

- **GIVEN** a main demo board with a history
- **WHEN** a rail demo board locks a piece, or a player `tick` or `drop` locks a piece
- **THEN** the main history keeps the same entries
- **AND** no rail board state holds a history

#### Scenario: A new session and a swap clear the history

- **GIVEN** a main demo board whose history holds entries
- **WHEN** a `demoRestart` starts a new demo, or a `swapBoard` installs a rail session on the main board
- **THEN** the main history is empty

#### Scenario: A level change and a pause keep the history

- **GIVEN** a paused demo with a history
- **WHEN** the level selector chooses another level
- **THEN** the phase stays `demo-paused`
- **AND** the main history keeps its entries

#### Scenario: The history document carries version 1

- **GIVEN** the two-entry history of the example
- **WHEN** `encodePieceHistory` encodes it
- **THEN** the text equals `{"v":1,"e":[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]}`
- **AND** `decodePieceHistory` of that parsed object returns the entries

#### Scenario: An unknown version is rejected

- **GIVEN** a history object whose `v` is `2`
- **WHEN** `decodePieceHistory` reads it
- **THEN** it throws `Unsupported piece history version 2.`

#### Scenario: An entry outside the format is rejected

- **GIVEN** a version `1` document whose entry clears an empty line list
- **WHEN** `decodePieceHistory` reads it
- **THEN** it throws
- **AND** a non-catalog `pieceId`, an `angleStep` of `4`, or a negative row is rejected too
