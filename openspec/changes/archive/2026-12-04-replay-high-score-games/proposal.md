## Why

A stored high-score row is a dead end. The operator reads the score and the best
results of that game, but nobody can play that game again. A strong row stays out
of reach, and a weak row cannot be improved on the same piece sequence. The
browser plays every game locally from a random piece sequence, so a player can
never meet a stored sequence.

## What Changes

- Each stored row of the high-score panel and of the game high-score dialog gains
  one `Play` control with a play icon. The control starts one replay of the game
  that owns the row. The current-player row gains no control.
- The client reads the replay target of one stored row through a new
  `GET /v1/high-scores/{sessionId}/replay` read. The answer carries the compact
  game and the opening level of the stored session. It carries no action log,
  because a log of a long session is too large for a start read.
- One overlay covers the board stage for the whole start. It shows `Loading…`
  while the read runs, then the countdown `3`, `2`, and `1`. The player game
  starts when the countdown ends. The overlay joins the natural load delay and the
  artificial prepare delay into one surface.
- The replay opens the player session and every demo-board session on the stored
  game, at the level of the stored session. All boards play one piece sequence, as
  they do for a game that the player starts.
- The server stores a finished replay under the stored game. The import body of
  `POST /v1/session-imports` gains `gameId`, so the server replays the log on the
  stored game instead of a new one.
- The server replaces the older result of one user and one game when the replay
  scores higher. It stores the new session log and its row, then deletes the older
  session log and its high-score row. A replay that scores equal or lower stores
  nothing.
- A demo board sends its finished replay through the same import, with `engineId`
  and `seedColumn`. The server takes the player from the AI user of that engine,
  replays the log on the stored game, and applies the same replacement rule.
- The high-score panel and the open game dialog read again after a stored replay.
  A replaced row then leaves the table and the new row appears.
- A guest can replay a game, and the server stores no human row of that replay.

### Capability order

The capabilities build on each other. The order below is the order in which the
spec deltas read. The `tasks.md` phases follow the same dependencies.

1. `storage-repositories` (modified) — the delete of one session log and one score
   row, which every replacement needs.
2. `high-scores` (modified) — the replay read and the replacement rule over one
   stored game. Every later step reads that answer or writes through that rule.
3. `session-import` (modified) — the optional `gameId` and `engineId`, so one
   finished replay lands on the stored game under the player or the engine user.
4. `demo-boards` (modified) — the rail session of a replay cycle, its seed column,
   and its recorded log.
5. `score-replay-start` — the `Play` control, the read, the overlay with its
   countdown, and the start of the board set.
6. `high-score-panel` (modified) — the `Play` column of both tables and the read
   after a stored replay.
7. `browser-gameplay` (modified) — the replay action of the reducer and the level
   and seed of a replayed board set.
8. `api-reference` (modified) — the document lists the new read, the new
   operation, and the changed import body.


## Capabilities

### New Capabilities

- `score-replay-start`: the `Play` control of one stored row and the replay read.
  The same capability holds the overlay with `Loading…` and `3`/`2`/`1`. It holds
  the start of the board set on the stored game and the guard rules of a start in
  flight.

### Modified Capabilities

- `high-scores`: the new `GET /v1/high-scores/{sessionId}/replay` read, the
  replacement of one user's best session of a game, and the storage delete that the
  replacement needs.
- `session-import`: the optional `gameId` and `engineId` of the body, the replay of
  a log on a stored game, and the answer for a replay that stores nothing.
- `demo-boards`: the rail of a replay cycle, the seed column of a rail session, its
  recorded log, and the import of a finished rail session.
- `storage-repositories`: the delete operation of one session log and one score row,
  which the replacement needs.
- `high-score-panel`: the `Play` column of the panel table and the game dialog, its
  accessible name, and the read after a stored replay.
- `browser-gameplay`: the `replay` action, the game and level of a replayed board
  set, and the player log of a replay.
- `api-reference`: the three API surfaces of a replay start.

## Impact

- `apps/pentix-server/src/`: a new `replay-targets.ts` for the read, a new
  `replayed-sessions.ts` for the replacement rule, the extended import, and the
  route declarations, schemas, and storage bundle changes.
- `apps/pentix-server/src/storage/`: `GameSessionRepository` and
  `HighScoreRepository` gain `delete`, and the SQLite and in-memory implementations
  gain the matching statements. No column and no schema version changes.
- `apps/pentix-web/src/`: a new `useReplayStart.ts`, a new `ReplayOverlay.tsx`, and
  a new `replayTarget.ts` under `api/`. `Game.tsx`, `ScoreRow.tsx`,
  `ScoreTable.tsx`, `HighScoreTable.tsx`, `GameHighScoreDialog.tsx`,
  `useSessionImport.ts`, `gameReducer.ts`, `useDemoController.ts`, and
  `endpoint.ts` change.
- `apps/pentix-web/src/App.css`: the `Play` control, the dialog `Play` column, and
  the replay overlay.
- `tests/pentix-server.test.mjs` and `tests/pentix-web.test.mjs`: the new read, the
  replacement rule, the new import body, the reducer action, and the overlay.
- `README.md`, `docs/foundation.md`, and `GLOSSARY.md`: the new terms, the new
  read, and the replacement rule. `docs/decisions/README.md` gains one index row
  after the archive.
- Dependencies: none. The client decodes the game through the existing compact
  codecs, and the server replays a log through the existing
  `replayPentixGameSession`.
- Affected teams: the server API owner, the browser client owner, the storage owner,
  QA for the two test files, and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild both applications. The store needs no
   migration, because no column, no table, and no schema version changes.
2. The reverted client sends a body without `gameId`, so the reverted server
   accepts it. The reverted server ignores the new paths, and its not-found
   fallback answers `404` to them.
3. A replay that the reverted build already stored stays a normal session of a
   normal game, so every read still answers it. No row needs a repair.
4. A data file from this build loads in the reverted build unchanged, because the
   compact rows keep their form. Take `npm run backup:server` before the deploy as
   the standing practice, and restore that file only when a row must not stay.
