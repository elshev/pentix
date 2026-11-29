# compact-game-wire Specification

## Purpose
TBD - created by archiving change adopt-compact-wire-forms. Update Purpose after archive.
## Requirements
### Requirement: Shared compact codecs encode a board and a piece sequence

`pentix-core` SHALL export `encodeBoardLine`, `decodeBoardLine`,
`encodeBoardCells`, `decodeBoardCells`, `encodePieceIds`, and `decodePieceIds`.
A board line SHALL hold one row-major string of `0` and `1` characters. Its
length SHALL equal `width * height`. A cell value SHALL hold base64 with one byte
per cell. Byte `0` SHALL mean an empty cell, and byte `pieceId + 1` SHALL mean a
settled cell of that catalog piece. A piece id value SHALL hold base64 with one
byte per id. Both base64 forms SHALL use the standard alphabet and the `=`
padding. They SHALL NOT need the Node `Buffer` type.

#### Scenario: A board line round-trips occupancy

- **GIVEN** a `12 × 22` board with two settled cells
- **WHEN** the codec encodes the board and decodes the line
- **THEN** the decoded board reports the same two occupied cells
- **AND** the line holds `264` characters

#### Scenario: A cell value round-trips a piece colour

- **GIVEN** a board with one settled `4T` cell
- **WHEN** the codec encodes the cells and decodes the value
- **THEN** the decoded cell reports `isOccupied` true and the key `4T`
- **AND** every empty cell stays empty

#### Scenario: A piece sequence round-trips its ids

- **GIVEN** the piece ids `0`, `3`, and `28`
- **WHEN** the codec encodes and decodes them
- **THEN** the ids come back in the same order
- **AND** the value equals the one that an earlier build wrote for those ids

### Requirement: A compact decoder rejects a value it cannot read

`decodeBoardLine` and `decodeBoardCells` SHALL reject a `width` or `height` that
is not a positive integer. They SHALL reject a value whose length does not equal
`width * height`. `decodeBoardLine` SHALL reject a character other than `0` and
`1`. `decodeBoardCells` SHALL reject a byte that is neither `0` nor a catalog
piece id plus one. `decodePieceIds` SHALL reject a value with no byte and a byte
outside `PIECE_CATALOG`. A rejection SHALL throw an `Error` that names the
rejected value.

#### Scenario: A short board line is rejected

- **GIVEN** a `12 × 22` board size and a line of `100` characters
- **WHEN** the decoder reads the line
- **THEN** it throws an `Error` that names the expected length

#### Scenario: A character outside the line alphabet is rejected

- **GIVEN** a board line with one `2` character
- **WHEN** the decoder reads the line
- **THEN** it throws an `Error` that names the rejected character

#### Scenario: An unknown cell byte is rejected

- **GIVEN** a cell value with a byte above the catalog range
- **WHEN** the decoder reads the value
- **THEN** it throws an `Error` that names the rejected piece id

#### Scenario: An empty id value is rejected

- **GIVEN** a piece id value with no byte
- **WHEN** the decoder reads the value
- **THEN** it throws an `Error` that names the empty value

### Requirement: The compact game body replaces the board snapshot

A `POST /v1/games` response SHALL hold `id`, `name`, `width`, `height`,
`cells`, `availablePieceIds`, and `pieceIds`. `cells` SHALL hold the base64 cell
value of the game board. `availablePieceIds` and `pieceIds` SHALL hold base64
values with one byte per id. The body SHALL NOT hold a `board` field and SHALL
NOT hold a JSON number array.

#### Scenario: A new game answers the compact body

- **GIVEN** a running `PentixServer`
- **WHEN** a client sends `POST /v1/games`
- **THEN** the response status is `201` and the body holds those seven fields
- **AND** the body holds no `board` field
- **AND** `cells` decodes to `264` empty cells
- **AND** `pieceIds` decodes to at least two catalog ids

#### Scenario: A named game keeps its name and its piece set

- **GIVEN** a running `PentixServer`
- **WHEN** a client sends `POST /v1/games` with `{ "name": "Speed" }`
- **THEN** the body reports the name `Speed`
- **AND** `availablePieceIds` decodes to the full catalog
- **AND** every id in `pieceIds` belongs to that set

### Requirement: The compact session body replaces the board snapshot

Every game-session operation SHALL return a compact session body. The operations
are `POST /v1/game-sessions`, `POST /v1/game-sessions/{id}/next-piece`,
`POST /v1/game-sessions/{id}/move`, `POST /v1/game-sessions/{id}/rotate`,
`POST /v1/game-sessions/{id}/tick`, and `POST /v1/game-sessions/{id}/drop`.
Each body SHALL hold `id`, `userId`, `gameId`, `status`, `width`, `height`,
`cells`, `statistics`, `activePiece`, `nextPieceKey`, and `nextPieceIndex`.
`cells` SHALL hold the base64 cell value of the session board, so a settled cell
keeps its piece key. `statistics` SHALL keep `pieceCounts`. The body SHALL NOT
hold a `board` field and SHALL NOT hold a JSON number array.

#### Scenario: A new session answers the compact body

- **GIVEN** a running `PentixServer` with one retained user
- **WHEN** a client sends `POST /v1/game-sessions` with that `userId`
- **THEN** the response status is `201` and the body holds those eleven fields
- **AND** the body holds no `board` field
- **AND** `cells` decodes to `264` empty cells
- **AND** `statistics` reports score `0` and level `1`

#### Scenario: A settled cell keeps its piece key

- **GIVEN** a session whose board holds locked pieces
- **WHEN** a client decodes `cells` with `width` and `height`
- **THEN** each locked cell reports the key of the piece that locked there
- **AND** the empty cells stay empty

#### Scenario: A mutation response keeps the session state

- **GIVEN** a session with an active piece
- **WHEN** a client sends `POST /v1/game-sessions/{id}/move` with `right`
- **THEN** `statistics.actions.moves` rises by one
- **AND** `activePiece.origin.column` rises by one
- **AND** `nextPieceIndex` does not change

### Requirement: Shared compact codecs encode a timestamp

`pentix-core` SHALL export `encodeTimestamp` and `decodeTimestamp`.

`encodeTimestamp` SHALL return standard base64 of the `6` bytes of a Unix
millisecond count, most significant byte first. `decodeTimestamp` SHALL return
that integer count. The byte form SHALL cover `0` to `281474976710655`
milliseconds.

Both functions SHALL use the standard base64 alphabet and the `=` padding, and
neither SHALL need the Node `Buffer` type.

`encodeTimestamp` SHALL reject a value that is not an integer from `0` to
`281474976710655`. `decodeTimestamp` SHALL reject a value that does not decode
to `6` bytes, and a value outside the base64 alphabet. A rejection SHALL throw
an `Error` that names the rejected value.

#### Scenario: A timestamp round-trips its milliseconds

- **GIVEN** the Unix millisecond count `1795946400000`
- **WHEN** the codec encodes the count and decodes the value
- **THEN** the value is `AaImv0kA`
- **AND** the value holds `8` characters
- **AND** the decoded count is `1795946400000`

#### Scenario: The decoder rejects a value of the wrong byte count

- **GIVEN** the value `AAAA`, which decodes to `3` bytes
- **WHEN** `decodeTimestamp` reads it
- **THEN** it throws an `Error` that names `AAAA`
- **AND** the message states the expected byte count

#### Scenario: The encoder rejects a timestamp outside the range

- **GIVEN** the counts `-1`, `281474976710656`, and `1.5`
- **WHEN** `encodeTimestamp` reads each count
- **THEN** each call throws an `Error` that names the rejected count

#### Scenario: The decoder rejects a character outside the alphabet

- **GIVEN** a timestamp value with one `-` character
- **WHEN** `decodeTimestamp` reads it
- **THEN** it throws an `Error` that names the rejected character

