## 1. Core session result type

- [x] 1.1 Add a `GameSessionResult` type to `packages/pentix-core` with `id`, `userId`, `gameId`, `status`, `statistics`, and the optional opening `level` and `seedColumn`, and export it from the package index.
- [x] 1.2 Add a helper that derives a `GameSessionResult` from a replayed `PentixGameSession` and its optional opening fields.
- [x] 1.3 Add core tests for the result factory and for a result built from a replayed human session.

## 2. Session persistence

- [x] 2.1 Extend `apps/pentix-server/src/storage/entities.ts` and `repositories.ts` so a loaded session is either a human action log or a statistics-only AI result, and add the result write operation that clears `actions`.
- [x] 2.2 Add a statistics codec that writes the JSON form of `GameSessionStatistics` and rejects a value outside the shape with a `StorageError` that names the session id.
- [x] 2.3 Add nullable `status` and `statistics` columns to the `game_sessions` table in `SCHEMA_SQL`. Do not add a schema version bump or a migration step.
- [x] 2.4 Teach the SQLite loader to return a statistics-only result when `statistics` is present, and to return the existing human log when `actions` is present and `statistics` is null.
- [x] 2.5 Add the SQLite write for an AI result: store `level`, `seed_column`, `status`, and `statistics`, and write an empty `actions` value.
- [x] 2.6 Mirror the result load and write in `apps/pentix-server/src/storage/memory.ts`.
- [x] 2.7 Add storage tests for an AI result round-trip, a human log round-trip, and a corrupt statistics value.

## 3. Lifecycle load

- [x] 3.1 Change the lifecycle stored-session record to hold the session result summary, the optional action log, and the game.
- [x] 3.2 Update `PentixGameLifecycle.load()` to retain a statistics-only AI result without replay and to replay a human log as before.
- [x] 3.3 Update `findStoredSession`, `findFinishedSession`, `listGameSessions`, `retainSession`, and `forgetSession` for a record without a log.
- [x] 3.4 Keep the high-score backfill working for a statistics-only session and for a replayed human session.
- [x] 3.5 Add lifecycle tests for a statistics-only session load and for reads that work without a log.

## 4. Writers of finished sessions

- [x] 4.1 Change `DemoRunService.playGame` to write the finished session result only, submit its score, and retain the summary without a log.
- [x] 4.2 Change the AI branch of `importFinishedSession` to store a statistics-only result; keep the human branch on the action-log write.
- [x] 4.3 Change `recordReplayedSession` to write a result first (log for human, statistics for AI), then submit the score, then delete the older result and row.
- [x] 4.4 Add server tests for a demo run that stores no actions, an AI import that stores statistics, a human import that keeps its log, and an AI replacement that replaces the older result.

## 5. Score and replay reads

- [x] 5.1 Update `buildHighScoreDetail` to accept a stored session result without a log.
- [x] 5.2 Update `buildGameHighScores` to rank a statistics-only AI result and to treat a session without a log as stored.
- [x] 5.3 Update `buildReplayTarget` to read the opening level from an AI result and from a human log.
- [x] 5.4 Update `buildGameReplay` and `toReplaySession` so a session without a log stays out of `GET /v1/games/{gameId}/replays`.
- [x] 5.5 Add server tests for an AI detail, an AI game read, an AI replay target, and an AI row that stays out of the game replay list.

## 6. Client and contract check

- [x] 6.1 Verify that the browser replay flow needs no change: `useReplayStart` reads the replay target, the rail opens a fresh session on the stored game, and the AI import names `engineId` and `gameId`.
- [x] 6.2 Run the web test suite to confirm that no browser test depends on a stored AI action log.

## 7. Documentation and local reset

- [x] 7.1 Update `docs/foundation.md` with the statistics-only AI session row, the unchanged human log rule, and the fact that no schema version or migration was added.
- [x] 7.2 Update `GLOSSARY.md` with the statistics-only AI session result and the rule that an AI session has no durable action log.
- [x] 7.3 Update `README.md` if it names the old AI session log storage.
- [x] 7.4 Record the one-time local data-file reset in the change summary. There is no production data and no migration code.

## 8. Verification

- [x] 8.1 Run `npm run build` and fix every type error.
- [x] 8.2 Run `npm test` and update the core, server, and web cases that assert the old AI log form.
- [x] 8.3 Run `npm run lint` and fix every finding.
- [x] 8.4 Run `openspec status --change "drop-ai-action-logs"` and `openspec validate "drop-ai-action-logs" --strict` and confirm every required artifact is done.
