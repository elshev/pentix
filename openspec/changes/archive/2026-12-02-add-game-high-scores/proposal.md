## Why

The high-score table lists whole tables. A row offers no way to read the best results of the game that owns the row. A player therefore cannot compare results on one game. The next change also needs a game identity to start a replay from this table.

The server still exposes four action endpoints that no client calls. The browser plays locally, and the demo runs use the shared engine directly. Those endpoints repeat engine operations over HTTP and keep a second gameplay path alive.

## What Changes

- Add one `Game` column with a `Scores` button to each stored high-score row. A click opens a modal `Game high scores` dialog.
- The dialog lists at most `20` finished sessions of the clicked row's game. It keeps one row per user and shows that user's best result. It shows the same columns as the main table: rank, name, score, and date.
- The dialog holds one `AI` checkbox that shares the panel state. A `human` read holds human rows, and a `both` read adds AI rows.
- Add `GET /v1/high-scores/{sessionId}/game?type=...`. The read answers `gameId`, `type`, and the compact `scores` entries of that game. It ranks the finished sessions of the game and keeps one row per user. The maximum is `20` rows.
- Add an app-wide loading overlay. One module owns a load count and a message. A caller starts a load with `beginLoading(message)` and ends it with the returned function. The game high-score read uses that overlay.
- **BREAKING** Remove `POST /v1/game-sessions/{id}/move`, `POST /v1/game-sessions/{id}/rotate`, `POST /v1/game-sessions/{id}/tick`, and `POST /v1/game-sessions/{id}/drop`. Keep `POST /v1/game-sessions/{id}/next-piece`.
- Remove `MoveRequestSchema`, `RotateRequestSchema`, the four lifecycle methods, and the HTTP action-log recording path. The session import and the demo runs stay the only log sources.
- Update the OpenAPI document, the README, and the affected specs.

## Capabilities

### New Capabilities

- `loading-overlay`: the app-wide loading count, the overlay view, and the rule that a load always ends.

### Modified Capabilities

- `high-score-panel`: each stored row gains a `Scores` button, and a modal game high-score dialog reads one game.
- `high-scores`: a new game-scoped high-score read ranks one game and keeps one row per user.
- `browser-gameplay`: the client log source sentence names the import and the demo runs instead of the REST gameplay endpoints.
- `logging`: the finished-session record follows an import or a next-piece request.
- `api-reference`: the documented operation set gains the game read and loses the four action operations.
- `api-versioning`: the endpoint list loses four operations, and one removal rule covers an unused endpoint.
- `compact-game-wire`: the session operation list loses the four action endpoints.
- `session-replay`: the server stops recording HTTP gameplay actions.
- `pentix-server-bootstrap`: the endpoint ownership sentence loses the gameplay action endpoints.

## Impact

- Web code: `HighScoreTable.tsx`, `ScoreTable.tsx`, `ScoreRow.tsx`, `RightPanel.tsx`, `Game.tsx`, `App.tsx`, `App.css`, `api/endpoint.ts`, `api/highScores.ts`, and new dialog, read-hook, and loading modules.
- Server code: `api/routes.ts`, `api/schemas.ts`, `server.ts`, and a new game high-score builder.
- Shared code: `packages/pentix-core/src/high-scores.ts` and `index.ts` export `GAME_HIGH_SCORE_ROW_COUNT`, so the server and the client share the `20`-row cap.
- Tests: `tests/pentix-web.test.mjs` and `tests/pentix-server.test.mjs`.
- Documentation: `README.md`, `docs/foundation.md`, the OpenAPI document, and ten spec deltas.
- Dependencies: none. The overlay uses React `useSyncExternalStore`, and the project already depends on React.
- API consumers: none in this repository call the four removed operations. The API has no external consumer today.

## Rollback Plan

Revert the change commit. The dialog and the game read are additive, so a revert removes them without a data migration. The removal half restores four routes, two schemas, four lifecycle methods, the action-log recording path, and their tests. The README and the OpenAPI document return to the earlier operation list. No stored row changes, because the removal touches no table.

## Affected Teams

The web client and the server live in this repository, so one maintainer owns both sides. No external team consumes the API. The four removed operations need a short note in the release text. A reader of an older README then learns why a documented call answers `404`.
