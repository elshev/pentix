# Design: Game replay from one high-score row

## Context

A high-score row stays read-only today. `GET /v1/high-scores` answers five-position
entries, and `GET /v1/high-scores/{sessionId}/game` answers one game's best rows.
The only read that carries a stored game is `GET /v1/games/{gameId}/replays`, and
it also carries the per-piece action strings of the best sessions. The client never
calls it, because it plays every game locally on its own random sequence.

The browser builds its board set in `apps/pentix-web/src/engine/gameReducer.ts`.
One `PentixGame` serves the main session and every demo-board session. An import
always creates a game from the body ids, so a browser game never lands on a stored
game.

`PentixGameLifecycle` holds every retained game, session, and log in memory.
`rankAllGameSessions` orders the finished sessions of one game, and
`HighScoreService` holds the two score tables. The SQLite rows keep the compact
forms: one `0`/`1` board line, one base64 piece id list, and one `|`-joined action
field per session.

Constraints that shape this design:

- No column, no table, and no `PRAGMA user_version` change. The store stays at
  schema version `3`.
- A session log is the largest value the server holds: up to `399` pieces of up to
  `200` characters each.
- The client decodes only through `pentix-core`, so it reads the same compact game
  a `POST /v1/games` answer carries.
- The store holds no delete operation today, and the replacement needs one.

Stakeholders are the player, the server API owner, the browser client owner, the
storage owner, QA, and the documentation owner.

## Goals / Non-Goals

**Goals:**

- One press of `Play` on a stored row replays the game of that row, for the player
  and for every demo board.
- The stored game keeps one result per user per game after a replay.
- A better replay replaces the older log and the older score row.
- The start read stays small and answers in one request.
- The start reads as one surface: a load and a prepare countdown.
- No new runtime dependency and no schema migration.

**Non-Goals:**

- Replaying the recorded actions of the stored session. That is the existing
  `Game replay` read.
- A live server session for the browser client. The client keeps playing locally.
- Keeping the history of a replaced row.
- Deleting weaker sessions of other games, or of other users.
- A server-side demo run that plays a replay for every engine.

## Decisions

### D1. The read takes the session id of the row

`GET /v1/high-scores/{sessionId}/replay` takes the session id that the row already
carries. The stored session knows its game, its user, and its opening level, so one
read answers the whole start.

Alternatives: a sixth position `gameId` in the compact entry would break the
five-position contract and the `70`-character budget. A second read of
`GET /v1/games/{gameId}` would need that value first, so a click would cost two
requests.

### D2. The start read carries no action log

The body holds `sessionId`, `game`, and the optional `level`. It holds no
`actions`, no `bestSessions`, and no `board` line.

Why: the log of a long session is the largest value the server holds. A start read
must stay small, and the client plays its own game rather than replaying a log.

Alternatives: `GET /v1/games/{gameId}/replays` already carries the game, but it
also carries up to nine logs, and its body holds no opening level. The client would
transfer megabytes to play one game.

### D3. The import names the stored game and carries the played sequence

The body of `POST /v1/session-imports` gains the optional `gameId`. The body keeps
`pieceIds`, and the stored ids must be its prefix. A play that outlasts the stored
sequence is therefore replayable, and the server extends the game row to the body
list.

Why: the session must attach to the same game, because the replacement rule and the
game read key on `gameId`. A longer play is a normal result, and a fixed sequence
must not end a session early.


### D7. One overlay joins the load and the prepare delay

`ReplayOverlay` shows `Loading…` while the read runs, then the values `3`, `2`, and
`1` at one `REPLAY_COUNTDOWN_STEP_MS` (`700`) step each. The game starts when the
countdown leaves `1`, so the player needs no key press.

Why: the natural load delay and the artificial prepare delay then read as one
surface. The player also takes no decision at the end of it. The step matches
`GAME_OVER_COOLDOWN_MS`, so a start and a restart feel alike.

Alternatives: `Loading…` followed by `Click to Replay` with `Press Enter to start`.
That adds one action for a player who already asked to play, and it needs a focus
rule. The app-wide `LoadingOverlay` would show two surfaces at once. Both rejected.

### D8. `Play` is a text-glyph button in its own column

Both tables gain a `Play` column after `Game`. The button holds one play glyph with
`aria-hidden` `true` and the accessible name `Replay the game of <name>`. One module
value holds the glyph, so the panel and the dialog cannot drift.

Why: a glyph needs no icon dependency, and one button per control keeps one focus
stop and one announcement. A row with two buttons in one cell reads as one action
to a screen reader.

Alternatives: an SVG icon package, which adds a dependency for one glyph. Moving the
button into the `Game` cell, which then holds two buttons. Both rejected.

### D9. The rail records its log and imports it with `engineId`

A rail board records its applied codes during a replay cycle, the way the player
log does. On `game-over` the client posts one import with `gameId`, `engineId`,
`openingLevel`, `seedColumn`, `pieceIds`, and `pieces`. That body needs no token,
because the player is the AI user of that engine.

Why: the stored rail result equals the board the player watched, because the server
replays the same codes. One import body and one replay path serve the player and the
rail, so there is one place where the replacement rule runs.

Alternatives: a new `POST /v1/demo-sessions` that plays the engine on the server.
That operation is smaller on the wire, but its result can differ from the visible
board past the stored sequence. It also adds an operation, a schema, and a second
play path. Rejected.

### D10. The rail records only during a replay cycle

The state carries the replay value while the board set replays a stored game. Each
demo board records its log only then.

Why: twelve boards times one entry per applied code is a real cost, and a replay is
the only cycle that stores a rail result. An attract cycle stores nothing, so it
records nothing.

### D11. The replay level is the stored level, clamped to the level selector

The read answers the opening level of the stored log. The reducer clamps it to
`MIN_GAME_LEVEL` and `MAX_GAME_LEVEL`, the same rule the level buttons use, and it
opens every session at that level. A log without a level falls back to the
configured starting level.

Why: the comparison against the stored result is fair at the level that result
opened on, and no session opens outside the supported range.

### D12. The rail keeps its own seed column

Each rail session seeds its own mino in a random column of its own board, and the
state keeps that column. The replay target therefore needs no `seedColumn` field.

Why: the seed shapes the board of one session only, and the stored game board is
empty. A rail import states its own column, so its replay reproduces its board.

## Sequence: one human replay start

```mermaid
sequenceDiagram
  actor P as Player
  participant T as HighScoreTable
  participant S as useReplayStart
  participant V as Server
  participant R as gameReducer
  P->>T: Play on row S
  T->>S: start(S)
  S->>V: GET /v1/high-scores/S/replay
  V-->>S: sessionId, game, level
  S->>S: overlay Loading… then 3, 2, 1
  S->>R: replay(game, level)
  R-->>P: playing board set on the stored sequence
```

## Risks / Trade-offs

- A replay that outlasts the stored sequence grows the game row. The row holds one
  id list, and a long game is a few hundred bytes. The longest session of that game
  bounds the growth, so it stays small.
- A replacement loses the older log, so the store keeps no history of the
  improvement. The table shows the older score before the replay, and the change
  record states the rule. A history feature is a later change.
- Twelve rail imports can land at the same moment. Each one replays one log and
  compares one ranked list, and the in-memory ranking reads no repository. The
  server therefore stays busy for the length of one replay per board, not per
  request.
- A rail log can reach the `399` piece cap of the import body. That game is then
  refused with `400`, and the client writes one warning. The board keeps its final
  board, and the stored result stays as it was.
- A demo replay body needs no token, because the player is the AI user of the named
  engine. A caller can therefore store a valid replay under any engine. The score is
  honest, because the server replays the log, and the replacement rule caps one row
  per engine and game. This change accepts that exposure.
- The client still states `openingLevel`. A player could claim a level other than
  the one the game opened on. The import contract already trusts that value, so this
  change adds no exposure.
- The rail record costs one entry per applied code per board during a replay. Only a
  replay cycle records, so an attract cycle keeps its current cost.

## Migration Plan

1. Deploy `PentixServer` first. It adds one read and two body fields, and it answers
   the old import body as before. The store needs no migration.
2. Run `npm run backup:server` before the deploy, so a copy of the data file exists.
3. Deploy the browser client. An old client keeps sending a body without `gameId`,
   so the server stores a new game for it, as it does today.
4. Rollback is the plan of the proposal: revert the commit and rebuild. A stored
   replay stays a normal session of a normal game, so no read breaks, and a data
   file of this build loads unchanged.

## Open Questions

- Should the replay read also answer the stored session statistics, so the overlay
  can show the result to beat? It is not needed for the start, and the row already
  shows the score.
- Should a replaced session stay as history? Not in this change.
- Should the rail store its result outside a replay cycle, for example after every
  attract game? That would store every attract cycle, which this change avoids.


## Sequence: one stored finish

```mermaid
sequenceDiagram
  participant C as Client
  participant V as Server
  participant L as Lifecycle
  participant H as HighScoreService
  participant D as Store
  C->>V: POST /v1/session-imports with gameId
  V->>L: findStoredSession(S) for the game
  V->>V: replayPentixGameSession over the stored game
  V->>L: best finished session of that user and game
  alt the replay scores higher
    V->>D: sessions.create(new log)
    V->>H: submit(new row)
    V->>D: sessions.delete(old log), highScores.delete(old row)
    V->>L: retainSession(new), forgetSession(old)
    V-->>C: 201 stored true
  else equal or lower
    V-->>C: 200 stored false
  end
  C->>V: GET /v1/high-scores?type=…
```

Alternatives: send only the appended ids. That body is smaller, but it states a
second contract that can drift from `pieceIds`. Rejected.

### D4. One result per user per game, replaced only by a higher score

`replayed-sessions.ts` finds the best finished session of that user for that game
through `rankAllGameSessions`. It stores the replay when no such session exists. It
replaces that session when the replay scores strictly higher. An equal or lower
score stores nothing and answers `200 OK` with `stored` `false`.

Why: the store must not grow by one log for every replay, and the game read already
keeps one row per user. The word `better` in the request means a strictly higher
score, so an equal result is not a new best.

Alternatives: store every replay and dedupe in the read. That keeps every log, which
is the size problem this change avoids.

### D5. The replacement stores the new session before it deletes the older one

The order is: create the new log, submit its row, then delete the older log and the
older row, then update the two memory tables.

Why: a failed write must never delete a result that the store cannot rebuild. A
failure after the new log lands leaves an extra session, which the game read hides
behind the one-row-per-user rule.

### D6. Two repositories gain `delete(sessionId)`

`GameSessionRepository` and `HighScoreRepository` gain the call, and the SQLite and
in-memory implementations gain the matching statement or map removal. No schema
version changes, because no column and no table changes.

Alternatives: keep the older row and mark it replaced. That needs a column and a
migration, and every read would then filter on it.
