## ADDED Requirements

### Requirement: A compact demo action list expands to the recorded log

`pentix-core` SHALL export one helper that expands a compact demo action list
into a `SessionActionLog`. The helper SHALL open the session at `level` and seed
it from `seedColumn`. For each action string, it SHALL apply each code in order.
It SHALL apply one tick after each code and append `T`. Two exceptions apply. A
code that settles the piece takes no tick, because the next operation plans the
new piece. A hard drop with another code left takes no tick, because demo
playback applies the post-drop side-step before the tick. After an action string
ends, it SHALL apply ticks and append `T` until the active piece changes or the
session ends. An empty action string SHALL tick until the piece settles. The
expanded log SHALL equal the log that live demo playback recorded.

The helper SHALL reject a code outside `L`, `R`, `C`, `A`, and `H`. It SHALL
take the piece ids from the active piece and SHALL NOT read a piece id from the
compact list.

#### Scenario: Each action gains its tick

- **GIVEN** a compact demo action string `LC`
- **WHEN** the helper expands it
- **THEN** the returned piece actions start with `LTCT`
- **AND** the first tick follows `L` and the next tick follows `C`

#### Scenario: A hard drop keeps the side-step before the tick

- **GIVEN** a compact demo action string `HL`
- **WHEN** the helper expands it
- **THEN** the returned piece actions hold `HLT`

#### Scenario: A settled piece gains its trailing ticks

- **GIVEN** a compact action string that leaves the piece above the floor
- **WHEN** the helper expands it
- **THEN** it appends `T` until the piece locks and the next piece appears
- **AND** the replayed session advances to the next piece

#### Scenario: An empty string ticks until the piece settles

- **GIVEN** a compact demo action entry that is empty
- **WHEN** the helper expands it
- **THEN** the returned piece actions hold only `T` codes
- **AND** the count ends when the active piece changes

#### Scenario: The expanded log matches live playback

- **GIVEN** a demo engine that plans `ALLLLLHL` for one piece
- **WHEN** live playback records the log and the helper expands the compact plan
- **THEN** both `SessionActionLog` values hold the same piece ids and actions
- **AND** replay of either log reaches the same session state

## MODIFIED Requirements

### Requirement: The server records every gameplay request in the session action log

`PentixServer` SHALL append one action code to the session's `SessionActionLog` for every gameplay request it accepts. The code SHALL be `L` or `R` for a move, and `C` or `A` for a rotation (clockwise or anticlockwise). A `T` code SHALL record a gravity tick, and an `H` code SHALL record a hard drop. The server SHALL still record a request that the engine rejects. Replaying that request is a no-op, and the log must stay an exact transcript of what the player did.

The codes SHALL be grouped one entry per played piece. A new entry SHALL start when a new piece becomes active, even when that piece carries the same ID as the previous piece. The log SHALL carry the `sessionId`, `userId`, and `gameId` of the session it belongs to. The server SHALL persist the log through the session repository on every gameplay request. In this way the log — not a per-action board snapshot — is the retained form of the session. On startup the server SHALL rebuild each retained session by replaying its log through the deterministic shared engine against the parent game's piece sequence. The server SHALL extend that sequence when the log needs pieces the game does not yet hold.

#### Scenario: A move appends its direction code

- **GIVEN** a retained session whose log ends with an entry for the active piece
- **WHEN** a client sends `POST /game-sessions/{id}/move` with `left` and then with `right`
- **THEN** the log's last entry for that piece ends with `LR`

#### Scenario: Rotation and drop codes follow the request

- **GIVEN** a retained session whose active piece has not changed
- **WHEN** a client sends a clockwise rotation, an anticlockwise rotation, and a hard drop
- **THEN** the log's entry for that piece ends with `CAH`

#### Scenario: A tick is recorded

- **GIVEN** a retained session whose active piece can still move down
- **WHEN** a client sends `POST /game-sessions/{id}/tick`
- **THEN** the log's entry for that piece ends with `T`

#### Scenario: Settling a piece starts a new log entry

- **GIVEN** a retained session whose log has an entry for the active piece
- **WHEN** a request settles that piece and spawns the next one
- **THEN** the log gains a new entry whose `pieceId` is the newly active piece
- **AND** the previous entry's actions are unchanged

#### Scenario: A repeated piece id starts a new log entry

- **GIVEN** a retained session whose log has an entry for the active piece
- **WHEN** the session spawns a next piece whose catalog id equals the entry's id
- **THEN** the log gains a new entry for that piece
- **AND** the two entries stay separate

#### Scenario: A reloaded session is rebuilt from its log

- **GIVEN** a persisted session log
- **WHEN** a new server instance loads its sessions from the repository
- **THEN** the session it serves equals the state reached by live play
- **AND** no board snapshot was needed to reconstruct it
