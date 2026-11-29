## 1. Compact value codecs

- [x] 1.1 Add `packages/pentix-core/src/compact-values.ts` with a private base64 encoder and decoder that use no `Buffer`.
- [x] 1.2 Add `encodeTimestamp` and `decodeTimestamp`, which use the `6` big-endian bytes of a Unix millisecond count and reject a value outside `0` to `281474976710655` or of the wrong byte count.
- [x] 1.3 Export both codecs from `packages/pentix-core/src/index.ts`.
- [x] 1.4 Add core tests for the round trip (`AaImv0kA`) and for each rejection in `tests/pentix-core.test.mjs`.

## 2. Best-session ranking

- [x] 2.1 Add `apps/pentix-server/src/best-sessions.ts` and move `DEFAULT_BEST_SESSION_COUNT` and `MAX_BEST_SESSION_COUNT` into it from `high-score-details.ts`.
- [x] 2.2 Add `rankGameSessions(lifecycle, highScores, gameId, count)`, which keeps `game-over` sessions with a log, orders by score descending, date ascending, then session id ascending, and caps the list.
- [x] 2.3 Take each date from the high-score row when one exists, and from `achievedAtFromSessionId` otherwise.
- [x] 2.4 Add the two entry mappers: `toBestSession` with `sessionId`, `userId`, `name`, `type`, `score`, `clearedLines`, `blocks`, and `achievedAt`, and `toReplaySession` with those values plus `engineId`, `level`, `seedColumn`, and `actions`.

## 3. High-score detail reduction

- [x] 3.1 Remove `HighScoreGameView`, `toGameView`, `toActions`, and every encoder import from `apps/pentix-server/src/high-score-details.ts`.
- [x] 3.2 Drop `game` from `HighScoreDetail` and use `rankGameSessions` with `toBestSession` for `bestSessions`.
- [x] 3.3 Keep `gameId` and `statistics` in the detail body, and return `undefined` when the row, the log, or the game is absent.

## 4. Replay builder

- [x] 4.1 Add `apps/pentix-server/src/game-replays.ts` with `buildGameReplay(lifecycle, highScores, gameId, bestSessionCount)`.
- [x] 4.2 Return `undefined` when `lifecycle.getGame(gameId)` is absent, and otherwise return `{ game, bestSessions }`.
- [x] 4.3 Build `game` from `encodeBoardLine` and `encodePieceIds`, and `bestSessions` from `rankGameSessions` with `toReplaySession`.

## 5. API schemas

- [x] 5.1 Add `toCompactHighScore` to `apps/pentix-server/src/api/compact-views.ts`, which returns the session id text, the name, the score, and the encoded date.
- [x] 5.2 Replace `HighScoreEntrySchema` with a four-position tuple schema that describes every position and states the timestamp byte form.
- [x] 5.3 Reduce `HighScoreSessionSummarySchema` to the score statistics, and drop `game` from `HighScoreDetailSchema`.
- [x] 5.4 Add `GameReplaySessionSchema` and `GameReplaySchema` with `game` and `bestSessions`, and reuse `HighScoreGameSchema` for the game.
- [x] 5.5 Add `GameReplayParamsSchema` for the `gameId` path parameter and reuse `HighScoreDetailQuerySchema` for `bestSessionCount`.

## 6. API route

- [x] 6.1 Add `getGameReplayRoute` for `GET /v1/games/{gameId}/replays` with the `High scores` tag, the params schema, and the query schema.
- [x] 6.2 Document the `200`, `400`, and `404` responses with `GameReplaySchema` and `ErrorResponseSchema`.
- [x] 6.3 Append the route to `PENTIX_ROUTE_CONFIGS` and its handler to `buildPentixRoutes`.
- [x] 6.4 Answer `404` with `PentixGame ${gameId} was not found.` when the builder returns `undefined`, and return the body through `writeJson` with `200 OK`.
- [x] 6.5 Return the list body with each entry from `toCompactHighScore`, and the detail body without `game`.

## 7. Server tests

- [x] 7.1 Update the list tests to assert four positions per entry, the session id text, the decoded date, and the `118`-to-`62` character drop.
- [x] 7.2 Assert that a list entry with a named field fails the schema, and that the four positions validate.
- [x] 7.3 Update the detail tests to assert the row values, `statistics`, `gameId`, and `bestSessions`, and to assert the absent `game` field and the absent `actions` field.
- [x] 7.4 Add replay tests for the game, the per-piece `actions`, the same-game filter, the order, the default count, and `bestSessionCount=3`.
- [x] 7.5 Assert the AI entry drops every `T` code, the human entry keeps its ticks, and `actions[i]` matches `pieceIds[i]`.
- [x] 7.6 Assert `400` for a non-UUIDv7 game id and for a count of `0`, `33`, and `1.5`, and `404` for an unknown game.
- [x] 7.7 Assert that a replay read performs no repository write and leaves every stored row unchanged.
- [x] 7.8 Assert that the OpenAPI route set holds the replay operation, and that the three score reads carry the `High scores` tag.
- [x] 7.9 Assert that the OpenAPI document holds the new list, detail, and replay schemas.
- [x] 7.10 Validate the list, detail, and replay bodies against their zod schemas.

## 8. Documentation

- [x] 8.1 Update the high-score section of `README.md` with the compact entry positions, the reduced detail, and the replay operation.
- [x] 8.2 Update the high-score section of `docs/foundation.md` with the shared ranking, the reduced detail, and the replay read.
- [x] 8.3 Update the `High-score detail` term in `GLOSSARY.md` and add the `Compact high-score row` and `Game replay` terms.
- [x] 8.4 Run the STE linter on the changed specs and documents.

## 9. Validation

- [x] 9.1 Run `npm run build:core` and `npm run build:server`.
- [x] 9.2 Run `npm run lint`.
- [x] 9.3 Run `npm test` and record that the core, server, and web suites pass.
- [x] 9.4 Run `openspec validate split-high-score-reads --strict`.
