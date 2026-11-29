## MODIFIED Requirements

### Requirement: Games define reusable initial state and piece sequences

The system SHALL define a JSON-serializable `PentixGame` domain value. Its
fields are a UUIDv7 string `id`, a `name` that can be empty, a board snapshot,
and an `availablePieceIds` set of numeric catalog IDs. Its `pieceIds` reference
numeric IDs in `PIECE_CATALOG` that are drawn from `availablePieceIds`.

`POST /v1/games` SHALL create and retain an independent Pentix game, returning
`201 Created` and the compact game body that `compact-game-wire` defines. The
retained `PentixGame` value keeps its board snapshot and its numeric id lists in
memory. Unless a valid optional name is supplied, the name SHALL be empty.
Initialization SHALL use the default empty board. It SHALL set the available
piece set to the full catalog. It SHALL provide at least two valid piece IDs for
active and preview pieces.

#### Scenario: A client initializes a game

- **GIVEN** `PentixServer` is running
- **WHEN** a client sends `POST /v1/games` without a name
- **THEN** the server responds with `201 Created`
- **AND** the body has a UUIDv7 `id`, an empty `name`, and `cells` that decodes to an empty default board
- **AND** `availablePieceIds` decodes to the full catalog and `pieceIds` decodes to at least two catalog ids
- **AND** the body holds no board snapshot and no JSON number array

#### Scenario: Games have independent identities and boards

- **GIVEN** a client has created two games
- **WHEN** their identities and initial boards are compared
- **THEN** their UUIDv7 IDs are distinct
- **AND** their board snapshots do not share mutable session state
