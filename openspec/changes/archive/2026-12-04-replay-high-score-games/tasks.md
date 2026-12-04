## 1. Storage deletes

- [x] 1.1 Add `delete(sessionId: string): Promise<void>` to `GameSessionRepository` in `apps/pentix-server/src/storage/repositories.ts`, with a comment that an absent id answers without an error.
- [x] 1.2 Implement `delete` in `apps/pentix-server/src/storage/memory.ts` for both repositories, removing the one map entry.
- [x] 1.3 Add the two `DELETE` statements to `apps/pentix-server/src/storage/sqlite.ts` (`game_sessions` by `id`, `high_scores` by `session_id`) and wire each into its repository.
- [x] 1.4 Test in `tests/pentix-server.test.mjs` that a delete drops one row and keeps the other rows. Test that it answers on an absent id, and that `PRAGMA user_version` stays at `3`.

## 2. Server read of the replay target

- [x] 2.1 Add `apps/pentix-server/src/replay-targets.ts` with `ReplayTarget` and `buildReplayTarget(lifecycle, sessionId)`: `sessionId`, `game` from `toCompactGame`, and `level` from the stored log when it carries one.
- [x] 2.2 Add `ReplayTargetSchema` to `apps/pentix-server/src/api/schemas.ts`, reusing the compact game schema and `level` from `0` to `9`.
- [x] 2.3 Declare `GET /v1/high-scores/{sessionId}/replay` in `apps/pentix-server/src/api/routes.ts` with the `High scores` tag and the `200`, `400`, and `404` responses, and register its handler.
- [x] 2.4 Test the read. A stored row answers its game and level. A log without a level answers none. The body holds no `actions`. An unknown session answers `404`, and a bad id answers `400`. No repository read runs.

## 3. Server replacement rule

- [x] 3.1 Add `HighScoreService.remove(sessionId)` in `apps/pentix-server/src/high-scores.ts`, which deletes the row through the repository and rebuilds the memory tables.
- [x] 3.2 Add `PentixGameLifecycle.forgetSession(sessionId)` in `apps/pentix-server/src/server.ts`, which drops the session, its log, and its game index entry.
- [x] 3.3 Add `apps/pentix-server/src/replayed-sessions.ts` with `bestFinishedSessionOfUser(lifecycle, highScores, gameId, userId)` and `recordReplayedSession(...)`: store when no result exists, replace on a strictly higher score, store nothing otherwise.
- [x] 3.4 Keep the replacement order in one place: create the new log, submit its row, delete the older log and row, then update memory.
- [x] 3.5 Test a higher, an equal, and a lower replay, a first replay, another user's session, and the table after a replacement.

## 4. Server import body

- [x] 4.1 Extend `SessionImportRequestSchema` with the optional `gameId`, `engineId`, and `seedColumn`, and extend `SessionImportSchema` with `stored` and the optional `replacedSessionId`.
- [x] 4.2 Add the `200` response to the import route and check the `404` and `409` responses stay documented.
- [x] 4.3 Extend `apps/pentix-server/src/session-imports.ts`: resolve the stored game and check the stored ids are a prefix of the body `pieceIds`. Extend and save the game row when the body is longer, and call `recordReplayedSession`.
- [x] 4.4 Resolve the AI user of a demo body through the engine registry and the retained users, and carry `seedColumn` and `openingLevel` into the log.
- [x] 4.5 Answer `201` for a stored session and `200` for a replay that stores nothing, with `stored` and `replacedSessionId` on both.
- [x] 4.6 Test the stored-game import, the prefix refusal, and a longer play. Test an unknown game, an unknown engine, and an engine without a game. Test a seed outside the board, and the token-free demo body.


## 5. Client replay read

- [x] 5.1 Add `replayTargetEndpoint(origin, sessionId)` to `apps/pentix-web/src/api/endpoint.ts`, through `versionedPath` and `originEndpoint`.
- [x] 5.2 Add `apps/pentix-web/src/api/replayTarget.ts` with `ReplayTarget`, `fetchReplayTarget`, and `decodeReplayTarget`, which decodes `game.cells` through `decodeBoardCells` and `game.pieceIds` through `decodePieceIds`.
- [x] 5.3 Reject a bad status, a body without `sessionId` or `game`, a `level` outside `0` to `9`, and a cell or a piece id outside the catalog.
- [x] 5.4 Test the endpoint, a good decode, a bad status, a bad cell, a bad piece id, and a level outside the range.

## 6. Client start surface

- [x] 6.1 Add `REPLAY_COUNTDOWN_STEP_MS` (`700`) beside `GAME_OVER_COOLDOWN_MS` in `apps/pentix-web/src/engine/gameReducer.ts`.
- [x] 6.2 Add `apps/pentix-web/src/games/pentix/useReplayStart.ts`: `start(row)`, the newest-read guard, the `loading` state, the `3`/`2`/`1` countdown, the `failed` state, and `cancel()`.
- [x] 6.3 Add `apps/pentix-web/src/games/pentix/ReplayOverlay.tsx` with `role` `status`, `aria-live` `polite`, the three states, and the `Close` button of the failed state.
- [x] 6.4 Wire `useReplayStart` and `ReplayOverlay` into `apps/pentix-web/src/games/pentix/Game.tsx`, close the game dialog on a start, and send `Escape` to `cancel`.
- [x] 6.5 Add the `replay-overlay` styles to `apps/pentix-web/src/App.css`: the stage cover, the card, the count and the message lines.
- [x] 6.6 Test the `LoadingвЂ¦` state, the `3`/`2`/`1` order, the start after `1`, a failed read with its record, `Escape`, and a replaced start.

## 7. Client replay action

- [x] 7.1 Add `{ type: 'replay', game, level }` to `GameAction` and the `replay` value to `GameState` in `apps/pentix-web/src/engine/gameReducer.ts`.
- [x] 7.2 Build the board set from the supplied game in `startSession`'s shape, clamp the level, and open the player log at that level.
- [x] 7.3 Clear the `replay` value on `start`, `restart`, `demo`, and `demoRestart`.
- [x] 7.4 Add `seedColumn` and a per-board log to `DemoBoardState`. Pass the column to `withSeededDemoMino`, and record each applied code while the state carries a replay.
- [x] 7.5 Test the stored sequence and the level of both surfaces. Test the kept `gameId` and the cleared value. Test the outlasted sequence, the seed column, and the rail log.

## 8. Client Play control

- [x] 8.1 Add the one glyph value and the `Play` button to `apps/pentix-web/src/games/pentix/ScoreRow.tsx`, with the accessible name `Replay the game of <name>`.
- [x] 8.2 Add the `Play` column to `apps/pentix-web/src/games/pentix/ScoreTable.tsx` and pass the start callback through it.
- [x] 8.3 Pass `onStartReplay` through `HighScoreTable`, `RightPanel`, and `Game`. Give `GameHighScoreDialog` one `Play` button in its header instead of a row control, because every row names one game.
- [x] 8.4 Add the `Play` column and button styles to `apps/pentix-web/src/App.css`.
- [x] 8.5 Test one button per stored row, and no button on the current row. Test both accessible names and the closed dialog on a dialog start. Test the unchanged row class.

## 9. Client replay imports

- [x] 9.1 Extend `SessionImportBody`, `buildSessionImportBody`, and `importSession` in `apps/pentix-web/src/api/sessionImport.ts` with `gameId`, `engineId`, and `seedColumn`, and read `stored` from the answer.
- [x] 9.2 Extend `useSessionImport` to send `gameId` while the state carries a replay, to accept `200` and `201`, and to call the refresh callback only when `stored` is `true`.
- [x] 9.3 Add `apps/pentix-web/src/games/pentix/useDemoSessionImport.ts`: one import per finished rail session id, a replay value in the state, no token, and one `Demo session import failed` warning.
- [x] 9.4 Wire the rail import into `Game.tsx` with the same refresh callback as the player import.
- [x] 9.5 Test the body of a replay import, and the `200` answer. Test the rail body with `engineId` and `seedColumn`. Test one request per session id, and no request outside a replay.

## 10. Documentation and terms

- [x] 10.1 Add `Replay target`, `Replay overlay`, and `Score replacement` to `GLOSSARY.md`, and extend `High score panel` and `Session import` with the new control and fields.
- [x] 10.2 Add the new read and the new import fields to the API list of `README.md`.
- [x] 10.3 Add the replacement rule and the replay start to `docs/foundation.md`.
- [x] 10.4 After `openspec archive`, add one row to `docs/decisions/README.md` for this change.

## 11. Verification

- [x] 11.1 Run `npm run test` and fix every failure.
- [x] 11.2 Run `npm run lint` and fix every error.
- [x] 11.3 Run `npm run build`.
- [x] 11.4 Run `powershell -NoProfile -File scripts\ste-lint.ps1 -Change replay-high-score-games` and fix every hard violation.
- [x] 11.5 Run `openspec validate replay-high-score-games`.


