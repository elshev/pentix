## REMOVED Requirements

### Requirement: The server records every gameplay request in the session action log

**Reason**: The server no longer exposes the four gameplay action endpoints, so no HTTP request can append an action code. The engine keeps the same action operations, and the browser keeps recording its own log for the import.

**Migration**: Send a finished human game to `POST /v1/session-imports` with its per-piece action strings, and start a demo run for an AI log. The action alphabet, the stored log form, and the replay rules do not change, so a stored log keeps working.

## ADDED Requirements

### Requirement: Stored session logs come from imports and demo runs

The server SHALL NOT append an action code to a session log for an HTTP request. `POST /v1/game-sessions` SHALL create an empty log, and `POST /v1/game-sessions/{id}/next-piece` SHALL change the session and SHALL append no action. `POST /v1/session-imports` SHALL store the imported human log with its `level`. A demo run SHALL store each finished engine log with its `level` and `seedColumn`.

The action alphabet, the compact demo expansion, the stored log form, and the replay rules SHALL stay unchanged. A stored log SHALL still replay to the state that its writer recorded.

#### Scenario: A new session holds an empty log

- **GIVEN** a running `PentixServer` and one retained user
- **WHEN** a client sends `POST /v1/game-sessions`
- **THEN** the stored log of the new session holds no piece entry

#### Scenario: Next-piece appends no action

- **GIVEN** a retained session whose log is empty
- **WHEN** a client sends `POST /v1/game-sessions/{id}/next-piece`
- **THEN** the stored log still holds no piece entry

#### Scenario: An import stores its log

- **GIVEN** a signed-in human user and a body with two action strings
- **WHEN** the client sends `POST /v1/session-imports`
- **THEN** the stored log holds those two action strings
- **AND** it carries the body's `level`
- **AND** it carries no `seedColumn`

#### Scenario: A demo run stores its log

- **GIVEN** a completed demo run of one engine
- **WHEN** the run finishes
- **THEN** the stored log of the engine session carries its `level` and `seedColumn`
- **AND** the replay read reports its actions without their `T` codes
