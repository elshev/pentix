## Context

The browser client plays a local `PentixGameSession` through the shared `gameSessionEngine`. It keeps one `PentixGame` for the board set and it submits no gameplay request today. Its only write is `POST /v1/client-logs`, so `PentixServer` never stores a human browser session, and the human high-score table stays empty.

The server already holds the pieces this change needs. `replayPentixGameSession` rebuilds a session from a game and an action log. `PentixGameLifecycle.retainSession(session, log, game)` keeps a stored session in memory without a second write. `HighScoreService.submit` writes a finished session to the human table. The store keeps one game row and one session log row, and the log carries one action string per played piece.

The client keeps no action log for a player game today. Its demo playback uses an engine log, but the player path drops each applied action after the engine answers. The reducer sees every accepted operation, so it is the one place that can record the player's play without a second engine pass.

Constraints: strict TypeScript, ESLint, `node --test` suites in `tests/`, and no new dependency. A new endpoint is additive inside `/v1` under the `api-versioning` rule.

## Goals / Non-Goals

**Goals:**

- One request that turns a finished local game into a stored human session and a high-score row.
- Server-derived board and statistics, so a client value cannot inflate a score.
- A player action log in the reducer, reset with each player session.
- A quiet client path: one request at `game-over`, one warning on failure.

**Non-Goals:**

- No live server session, no per-action request, and no resume from the server.
- No retry queue and no offline store.
- No identity beyond the player name. No login and no account.
- No change to the store schema, the compact wire forms, or the demo tables.

## Decisions

### The server replays and ignores client results

The body carries only the game piece ids, the opening level, and one action string per piece. The import builds an empty `12`-by-`22` game, replays the actions through `replayPentixGameSession`, and stores that result. The body schema refuses an extra key, so a client cannot send a score.

Alternatives:

- Accept the client board and statistics. It is one fewer replay, but a client can claim any score.
- Replay and compare a client value. The comparison needs a client statistic, and the server value alone is enough.

### The body carries one id more than the played pieces

The client sends the game's whole piece list, so the list holds at least one id per played piece plus one for the next spawn. The import refuses the body when `pieces` reaches the length of `pieceIds`, because the replay would then pick a random piece. The body's `openingLevel` reaches the stored log as `level`, since the score is `piece.points` times the level.

Alternatives:

- Let the server fill the extra id at random. A replay read at startup would then differ from the import, and the stored session would stop matching its log.
- Skip the level and replay at level `1`. Every game that opened above level `1` would score too low.

### One endpoint, one body

`POST /v1/session-imports` takes `name`, `openingLevel`, `pieceIds`, and `pieces`. It answers `201` with `sessionId`, `score`, `clearedLines`, and `blocks`.

Alternatives:

- Reuse `POST /v1/game-sessions` and then one gameplay request per action. It is a request per action and a server session per player.
- Send the body to `/v1/client-logs`. That path writes logs and stores no session or row.

### An unfinished session answers 409

A replay that stays `active` answers `409` with `Imported session did not reach game over.` The browser sends only at `game-over`, so a `409` means the two engines disagreed. A refused import stores nothing, so the table never holds a partial run.

### The import reuses the existing store and table paths

`apps/pentix-server/src/session-imports.ts` finds or creates the human user by name, stores the game row, stores the session log row, submits the score, and then calls `retainSession`. The session log write comes before the score write, as the `high-scores` spec states for every completion path.

Alternatives: a new repository method. The current game and session repositories already hold the two rows, so a new method adds a second write path.

### The reducer owns the player log

`gameReducer.ts` adds the entry when an operation returns a changed session, so a blocked move adds nothing. It groups the entries by piece index and resets the log when a new player session starts. A hook over `dispatch` would have to decide which action the engine accepted, and it would duplicate the reducer's rules.

### The client sends once, without a retry

`useSessionImport` watches the phase and one `useRef` session id. It posts once per player session, keeps the answer out of the render path, and writes one warning on failure. The request uses `keepalive`, so a reload just after `game-over` does not cancel it. A repeat import would create a second row, so the client sends none.

## Request flow

```mermaid
sequenceDiagram
  actor Player
  participant Game as Game.tsx
  participant Hook as useSessionImport
  participant API as api/sessionImport.ts
  participant Server as PentixServer
  participant Store as store and table

  Player->>Game: game over
  Game->>Game: the reducer holds the piece logs
  Game->>Hook: phase is game-over, session id
  Hook->>Hook: session id is new, mark it sent
  Hook->>API: importSession(endpoint, body)
  API->>Server: POST /v1/session-imports
  Server->>Server: replay the log
  alt the replay ends game-over
    Server->>Store: game row, session row, score row
    Server-->>API: 201 with sessionId, score, clearedLines, blocks
    API-->>Hook: the answer
  else the replay stays active or a write fails
    Server-->>API: 409, 400, or 500
    API-->>Hook: throws
    Hook->>Game: clientLogger.warn('Session import failed')
  end
```

## Risks / Trade-offs

- A replay mismatch between the browser and the server rejects the import. Mitigation: both run the same `gameSessionEngine`, and the log carries every tick, so the two runs share their gravity steps.
- The body can reach `400` pieces of `200` characters. Mitigation: the schema bounds both, and one import is one request.
- A player name repeats across visitors, so the table shows `Player01` many times. Mitigation: the name comes from the client, and the import reuses the user by name.
- A duplicate request creates a second row. Mitigation: the client sends once per session id and keeps no retry queue.
- A long game holds a long body. Mitigation: the log is one string per piece, and the schema bounds the count.

## Migration plan

The change adds one endpoint and one client request, and it stores rows in the existing game, session, user, and high-score tables. No schema migration runs. Ship the server and the client together, because the client needs the new route. A rollback removes both halves, and the stored rows stay readable.

## Open questions

- None. A live server session and a retry queue wait for a later change.

