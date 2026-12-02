## 1. Server game high-score read

- [x] 1.1 Extract `rankAllGameSessions(lifecycle, highScores, gameId)` in `apps/pentix-server/src/best-sessions.ts`, and make `rankGameSessions` slice that result.
- [x] 1.2 Add `apps/pentix-server/src/game-high-scores.ts` with `buildGameHighScores(lifecycle, highScores, sessionId, type)`, and import `GAME_HIGH_SCORE_ROW_COUNT` from `pentix-core`. Resolve the `game-over` session and its log, rank its game, filter by type, keep the first row per `userId`, cap at `20`, and answer `{ gameId, type, scores }` with `HighScoreView` rows.
- [x] 1.3 Add the `sessionId` parameter schema and the `{ gameId, type, scores }` response schema to `apps/pentix-server/src/api/schemas.ts`. Reuse `HighScoreQuerySchema` and `HighScoreEntrySchema`.
- [x] 1.4 Register `GET /v1/high-scores/{sessionId}/game` in `apps/pentix-server/src/api/routes.ts` with the `High scores` tag, the `200`, `400`, and `404` responses, and its handler. Add it to `PENTIX_ROUTE_CONFIGS` and the handler table.
- [x] 1.5 Add `tests/pentix-server.test.mjs` cases for the game order, one row per user, the cap after dedupe, and the three type values. Add cases for the date fallback and for the session of a user that is no longer retained. Cover the `400` and `404` answers, the no-repository read, and the OpenAPI operation.

## 2. Remove the four action endpoints

- [x] 2.1 Remove the `move`, `rotate`, `tick`, and `drop` route configs, handlers, and table entries from `apps/pentix-server/src/api/routes.ts`, with their schema imports.
- [x] 2.2 Remove `MoveRequestSchema` and `RotateRequestSchema` from `apps/pentix-server/src/api/schemas.ts`.
- [x] 2.3 Remove `move`, `rotate`, `tick`, and `drop` from `PentixGameLifecycle` in `apps/pentix-server/src/server.ts`. Remove `persistAction` and `appendAction` with their unused imports. Keep `createEmptyLog` and `advanceSession`.
- [x] 2.4 Update `tests/pentix-server.test.mjs`: remove the four endpoint tests, the bad-direction tests, and the action-log tests that call those paths. Seed a stored log directly where a replay test needs one. Keep the next-piece tests.
- [x] 2.5 Run `rg "game-sessions/.*/(move|rotate|tick|drop)|/move|/rotate|/tick|/drop"` over `apps`, `tests`, `README.md`, and `docs`, and remove every stale reference.
- [x] 2.6 Update `README.md`: remove the four endpoint bullets, name the removal, and rewrite the gameplay, action-log, and storage paragraphs that mention them. Keep the `next-piece` description.
- [x] 2.7 Confirm that a request to each removed path answers `404` with the not-found envelope, and that `GET /openapi.json` lists none of the four operations.

## 3. Client endpoint and decode

- [x] 3.1 Add `gameHighScoreEndpoint(origin, sessionId, type)` to `apps/pentix-web/src/api/endpoint.ts`, with the encoded `sessionId` and the existing origin rule.
- [x] 3.2 Add `fetchGameHighScores(fetchImpl, endpoint, type)` to `apps/pentix-web/src/api/highScores.ts`. Read `gameId` and the requested `type`, reuse `decodeHighScoreList`, reject a `gameId` that is absent or empty, and reject more than `20` entries.
- [x] 3.3 Add `tests/pentix-web.test.mjs` cases for the endpoint, a good answer, a wrong type, an absent `gameId`, `21` entries, a bad status, and one bad entry.

## 4. App-wide loading overlay

- [x] 4.1 Add `apps/pentix-web/src/loading/loadingStore.ts` with the count, the first message, `beginLoading`, `subscribeLoading`, and `loadingSnapshot`.
- [x] 4.2 Add `apps/pentix-web/src/loading/LoadingOverlay.tsx` on `useSyncExternalStore`, with the fixed layer, the loading spinner, `role="status"`, and `aria-live="polite"`.
- [x] 4.3 Mount `LoadingOverlay` once in `apps/pentix-web/src/App.tsx`, and add its styles to `apps/pentix-web/src/App.css`. Cover the dialog with its stacking order.
- [x] 4.4 Add `tests/pentix-web.test.mjs` cases for one load, two nested loads, the first message, the last stop, and a repeated stop. Reset the store state between cases.
- [x] 4.5 Run `npm run lint` and `npm run build:web`, and confirm that the overlay renders no layer while no load runs.

## 5. Game high-score dialog

- [x] 5.1 Move the row class and row name helpers into `highScoreRows.ts`, the table shell into `ScoreTable.tsx`, and the row into `ScoreRow.tsx`. Both tables then use one origin color rule, one `AI: ` prefix rule, and one table shape.
- [x] 5.2 Add the `Game` column and one `Scores` button per stored row to `HighScoreTable.tsx`. The button carries the `Game scores for <name>` accessible name, and the table takes the `onOpenGameScores` prop. Give the current-player row no button, and add the column styles.
- [x] 5.3 Add `apps/pentix-web/src/games/pentix/useGameHighScores.ts` on the shared `useScoreRead`: state, rows, `gameId`, `read(sessionId, showAiScores)`, a reset for a new target, the overlay message, and the `Game high scores load failed` warn record.
- [x] 5.4 Add `apps/pentix-web/src/games/pentix/GameHighScoreDialog.tsx` with the dialog semantics, the `Close` button, and the Escape key. It also holds the focus move and return, the four-column table, the state line, the shared `AI` checkbox, and the `20`-row scroll region. Add its styles.
- [x] 5.5 Wire the dialog in `apps/pentix-web/src/games/pentix/Game.tsx` with the target row state and the open and close handlers. A shared `AI` change starts a new read while the dialog is open, and the state keeps `gameId`.
- [x] 5.6 Pass `onOpenGameScores` through `apps/pentix-web/src/games/pentix/RightPanel.tsx`.
- [x] 5.7 Add `tests/pentix-web.test.mjs` cases for the shared row helpers. Cover the dialog state rules that are pure functions, such as the row list and the latest marker.

## 6. Documentation and verification

- [x] 6.1 Update `README.md` with the game read, the `Scores` button, the dialog, the `20`-row per-user rule, and the loading overlay.
- [x] 6.2 Run `npm run lint` and fix every finding.
- [x] 6.3 Run `npm test` and fix every failure.
- [x] 6.4 Run `npm run build` and confirm that the web bundle and the server build.
- [x] 6.5 Smoke-test in a browser: open the panel, open the dialog, and switch `AI`. Confirm that the board keeps running, the overlay shows, and Escape returns the focus.
- [x] 6.6 Confirm that a removed path answers `404` and that the dialog still reads its game.
- [x] 6.7 At archive time, add one row to `docs/decisions/README.md` for the `/v1` removal exception.

