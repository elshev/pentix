## MODIFIED Requirements

### Requirement: The compact session body replaces the board snapshot

Every game-session operation SHALL return a compact session body. The operations
are `POST /v1/game-sessions` and `POST /v1/game-sessions/{id}/next-piece`.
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

#### Scenario: A next-piece response keeps the session state

- **GIVEN** a session with an active piece and a preview piece
- **WHEN** a client sends `POST /v1/game-sessions/{id}/next-piece`
- **THEN** the response status is `200`
- **AND** the body holds those eleven fields
- **AND** the previous preview is the active piece
- **AND** `nextPieceIndex` rises by one
