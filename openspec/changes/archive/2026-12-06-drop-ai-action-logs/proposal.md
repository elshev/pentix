## Why

AI sessions are stored as full action logs even though nothing replays them: an
AI replay always starts a fresh session on the stored game. The logs are the
largest values in the data file, so keeping them grows the store without adding a
readable result. The live statistics are the durable result that the score
tables, game details, and replay targets actually read.

## What Changes

- A finished AI session is stored as its statistics and status, not as an action
  log. The stored values are the session id, user id, game id, status, opening
  level, and full `GameSessionStatistics` (score, level, cleared lines, blocks,
  action counts, and piece counts).
- Human sessions keep their current form: the action log and the statistics that
  replay derives from it. The import body and human import flow do not change.
- The session store gains a statistics column and a status column, and an AI row
  holds no action strings. There is no production data and no schema-version
  migration; the table shape changes in place and the local dev database is
  recreated.
- `GET /v1/high-scores/{sessionId}`, its `/game` read, and its `/replay` read work
  from a statistics-only AI session. The replay target keeps the stored opening
  level, so a replay of an AI row still opens at the same level.
- The score replacement rule applies to statistics-only AI sessions. An AI replay
  of a stored game starts a new session, and a better score replaces the AI user's
  older session row and high-score row. An equal or lower score stores nothing.
- **BREAKING** `GET /v1/games/{gameId}/replays` no longer lists AI sessions,
  because an AI session holds no action log. The read still returns the game and
  every human session log. An AI row keeps its own replay target.
- No browser-client change is required. The rail already replays the stored game
  as a fresh session and sends that session through the AI import.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `demo-session-storage`: a finished demo session stores statistics and no action
  log.
- `server-demo-run`: a demo run stores one statistics-only AI session per engine
  per game.
- `session-import`: an AI import stores statistics and no action log; a human
  import keeps its action log.
- `storage-repositories`: the session store gains statistics and status, and an
  AI row holds no action strings.
- `high-scores`: the detail, game, and replay-target reads work without an AI
  log, and the replacement rule stores and replaces statistics-only AI sessions.
- `session-replay`: AI sessions have no replayable log, so the game replay read
  lists only human logs and an AI replay starts a new session.

## Impact

- `packages/pentix-core/src/`: a statistics-only session summary type shared by
  the store, lifecycle, and score reads.
- `apps/pentix-server/src/storage/`: the `game_sessions` columns, the statistics
  codec, and both repository implementations.
- `apps/pentix-server/src/server.ts`: the lifecycle loads, retains, and forgets a
  statistics-only session without a log.
- `apps/pentix-server/src/demo-runs.ts`, `session-imports.ts`, and
  `replayed-sessions.ts`: finished AI sessions write statistics, while human
  sessions keep their logs.
- `apps/pentix-server/src/best-sessions.ts`, `high-score-details.ts`,
  `game-high-scores.ts`, `game-replays.ts`, and `replay-targets.ts`: reads accept
  a session without a log where the statistics and game are enough.
- `tests/pentix-server.test.mjs`: storage round-trips, demo runs, AI imports,
  score replacement, and detail reads.
- `README.md`, `docs/foundation.md`, and `GLOSSARY.md`: the statistics-only AI
  session term and the standing storage rule.
- Dependencies: none.
- Affected teams: the server API owner, the storage owner, QA for the server test
  file, and the documentation owner. The browser client owner reviews the
  no-client-change statement.

## One-time local reset

Stop the local server and delete the local dev data file before the first start
of the new build. There is no production data and no migration code. The next
start creates the session table with `status` and `statistics`, and the old AI
action logs are gone with the disposable file.

## Rollback plan

1. Revert the change commit and rebuild the previous version.
2. Recreate the local dev data file with the previous schema and start the
   server.
3. Human session rows keep their action-log shape, so a reverted build replays
   every human log. AI session results are disposable local data.
