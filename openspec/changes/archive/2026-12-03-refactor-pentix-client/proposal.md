## Why

`apps/pentix-web` grew feature by feature, so several rules now live in more than one module. The 51 modules of the client hold these copies:

- The origin trim lives in `api/endpoint.ts` and again in `logging/endpoint.ts`.
- The bearer header lives in three calls.
- The `import.meta.env` cast lives in four places across three modules.
- The UUID fallback lives in `Game.tsx` and again in `logging/logger.ts`.
- The piece bounding box lives in `PieceMini.tsx` and again in `NextPiecePreview.tsx`.
- The `AI` checkbox and the score state line live in `HighScoreTable.tsx` and again in `GameHighScoreDialog.tsx`.

Two modules also restate rules that `pentix-core` already owns. `gameReducer.ts` spreads the session level by hand, while `withSessionLevel` holds that rule. It also switches over five action codes, while `applySessionAction` holds that mapping.

`tests/pentix-web.test.mjs` carries the same problem at 3671 lines and 184 tests. 89 tests build the initial state through two calls that repeat. 67 tests build the reducer again. 9 tests write a response stub by hand, and 5 write a fetch stub by hand. Two fixtures describe one high-score row.

Every copy is a place where a rule can drift with no failing test. `refactor-pentix-core` and `refactor-pentix-server` set the rule: one module owns each shared rule, and one fixture set serves the tests. This change applies that rule to the browser client and its suite.


## What Changes

### Request and configuration

- Add `apps/pentix-web/src/api/request.ts` with `originEndpoint(origin, path)`, `bearerAuthorization(token)`, `postJsonRequest(body, token?)`, and `UNAVAILABLE_MESSAGE`. `api/auth.ts`, `api/sessionImport.ts`, and `logging/endpoint.ts` import them.
- Delete the second origin trim in `logging/endpoint.ts`. It imports `originEndpoint` from `api/request.ts`.
- Delete `configuredClientLogOrigin`. `logging/clientLogger.ts` calls `configuredServerOrigin()` for the one origin rule.
- Keep the six path constants of `api/endpoint.ts` on `versionedPath`, and add `highScoreListType` beside them.
- Add `apps/pentix-web/src/config/env.ts` with `readEnv(name)` and `readBuildMode()`. One private read of `import.meta.env` serves both, so the four casts move onto that one function.
- Add `apps/pentix-web/src/ids.ts` with `createClientId()`. `Game.tsx` and `logging/logger.ts` call it, so the `crypto.randomUUID` fallback has one owner.

### Game rules

- Add the missing barrel exports to `packages/pentix-core/src/index.ts`: `withSessionLevel`, `applySessionAction`, `mergePentixGame`, `MIN_GAME_LEVEL`, and `MAX_GAME_LEVEL`. The client reaches them through `#pentix/core`, as the import rule requires.
- Move the level cap of `session-engine.ts` onto `MAX_GAME_LEVEL`, and move the piece-list merge of `demo-play.ts` onto `mergePentixGame`. The client then holds no copy of either rule.
- Delegate `applyStartingLevel` in `gameReducer.ts` to `withSessionLevel` from `pentix-core`.
- Replace `demoCodeToEngineStep`, `applyEngineStep`, and `DemoStepAction` with one `applySessionAction` call.
- Replace the `'L'`, `'R'`, `'C'`, `'A'`, `'T'`, and `'H'` literals with `SESSION_ACTIONS`.
- Add `apps/pentix-web/src/engine/phases.ts` with `isPlayerPhase(phase)` and one `PHASE_LABELS` record. The 5 player-phase tests, the 3 demo-phase tests, the status label of `Game.tsx`, and the level lock of `Controls.tsx` call them.
- Add `withPlayerAction(state, result, code)` to `gameReducer.ts`. The `tick` and `drop` cases call it. The `move` and `rotate` cases keep their own guard, because they record only an accepted operation.
- Derive `MIN_LEVEL` and `MAX_LEVEL` from `MIN_GAME_LEVEL` and `MAX_GAME_LEVEL`, and build the level buttons of `Controls.tsx` from the same bounds. `DEFAULT_SETTINGS.startingLevel` reads `DEFAULT_DEMO_STARTING_LEVEL`.
- Replace the `'human' | 'ai'` unions of the client with `UserType` from `pentix-core`, and derive `HighScoreListType` from it. `highScores.ts` calls `isUserType` instead of holding a second type list.
- Replace the letter-pair cases of `keyMap.ts` with one lower-case comparison, and the two space-key branches with one alias set.

### Score surfaces

- Move `highScoreListType` from `useHighScores.ts` to `api/endpoint.ts`, because both score hooks and a test need it.
- Add one `scoreAnswerRequest(fetchAnswer, failureMessage, context)` helper in `useScoreRead.ts`. `useHighScores.ts` and `useGameHighScores.ts` call it for the failure warning of one read.
- Move `ScoreReadState` to `useScoreRead.ts` and delete the `HighScoreReadState` alias.
- Add `ScoreFilter` and `ScoreStateLine` components, and hold their texts and `scoreStateLine` in `scoreStateTexts.ts`. The panel and the dialog render them instead of their own copies.
- Hold the loading message of the game dialog in `scoreStateTexts.ts`, and let the hook and the dialog read it. The string `Loading game high scores…` appears once.
- Add one `entryError(index, message)` builder in `highScores.ts`, so the five entry rejections state only their text.
- Add `UserType` for the two `'human' | 'ai'` unions, and call `isUserType` instead of holding a second type list.

### Views and hooks

- Add `apps/pentix-web/src/engine/pieceGeometry.ts` with `pieceBounds(offsets)` and `pieceCellKeys(offsets, bounds, shiftX?, shiftY?)`. `PieceMini.tsx` and `NextPiecePreview.tsx` call it, and each keeps only its own frame.
- Add `STAT_LABELS` and read the three labels of `Hud.tsx` and `DemoBoard.tsx` from it. `SecondaryStats.tsx` keeps its own item list, because its labels carry a count.
- Extract `GameOverOverlay.tsx` from `Game.tsx`. The overlay and its buttons leave the screen shell.
- Merge `useGameOverCooldown.ts` and `useDemoRestart.ts` into one `useOneShotTimer(active, delayMs, action)`.
- Replace the level switch of `useGameEventLog.ts` with one call table over `ILogger`.
- Add `withClient(action)` to `sentry.ts`. The four guarded calls state only their action.
- Extract `rejectStoredSession()` in `auth/useAuth.ts`, because the restore path and `rejectToken` repeat one block.
- Delete the unused exports `getActivePiece`, `DEFAULT_CLIENT_LOG_BATCH_SIZE`, `DEFAULT_CLIENT_LOG_FLUSH_INTERVAL_MS`, and `DEFAULT_CLIENT_LOG_MAX_RECORD_COUNT`.

### Tests

- Rebuild `tests/pentix-web.test.mjs` around one fixture set: `createDeps`, `gameState(phase, pieceIds)`, `gameReducerFor(pieceIds)`, `play(reducer, state, ...actions)`, `jsonResponse(status, body)`, `collectingFetch(answer)`, `highScoreRowFixture(...)`, `SAMPLE_TOKEN`, and one `UTC_DATE` constant.
- Replace the 41 `createInitialState` calls that build their own dependency set, the 9 hand-written response stubs, and the 5 hand-written fetch stubs with those fixtures. A test that shares one `deps` value keeps it, because the fixture would hide the piece-id choice.
- Merge `scoreRow` and `highScoreRow` into one fixture, and use `DEFAULT_BOARD_SIZE` from `pentix-core` in place of the copied board size.
- Add one test that decodes an entry of every `USER_TYPES` value, so a new core user type cannot break the client decode.
- Keep one test file. The `test` script names it, and the two earlier refactors kept one file each.

### Scope of the change

- No public API change. The client serves no exported package, and `pentix-core` gains five additive names only.
- No behavior change. Every rendered label, log record, request header, and score stays identical.
- No new dependency and no new build step.

## Capabilities

### New Capabilities

- `client-structure`: one module owns each rule that more than one `apps/pentix-web` module needs. The capability names the request helper, the endpoint owner, the environment read, and the client id. It also names the phase predicates, the level bounds, the piece geometry, the score surfaces, and the test fixtures.

### Modified Capabilities

None. No requirement changes. Every specified behavior of the client stays as it is, and this change moves code only.

## Impact

Affected code:

- `apps/pentix-web/src/api/endpoint.ts`, `auth.ts`, `highScores.ts`, `sessionImport.ts` (new `request.ts`)
- `apps/pentix-web/src/logging/endpoint.ts`, `clientLogger.ts`, `logger.ts`, `sentry.ts`
- `apps/pentix-web/src/engine/gameReducer.ts`, `keyMap.ts`, `logEvents.ts`, `projection.ts` (new `phases.ts`, `ids.ts`, `pieceGeometry.ts`)
- `apps/pentix-web/src/games/pentix/Game.tsx`, `Controls.tsx`, `Hud.tsx`, `DemoBoard.tsx`, `PieceMini.tsx`, `NextPiecePreview.tsx`, `HighScoreTable.tsx`, `GameHighScoreDialog.tsx`, `highScoreRows.ts`, and the score hooks (new `GameOverOverlay.tsx`, `ScoreFilter.tsx`, `ScoreStateLine.tsx`, `scoreStateTexts.ts`, `statLabels.ts`, `useOneShotTimer.ts`)
- `apps/pentix-web/src/config/env.ts` and `apps/pentix-web/src/ids.ts` (new)
- `apps/pentix-web/src/auth/useAuth.ts`
- `packages/pentix-core/src/index.ts`, `session.ts`, `session-engine.ts`, `game.ts`, `demo-play.ts` (five added names in three export statements)
- `tests/pentix-web.test.mjs`

Affected APIs: none. The OpenAPI document, every request body, every response body, and every stored row stays identical.

Affected dependencies: none. This change adds no package and deletes no package.

Affected systems: `pentix-core` gains additive exports, so the core, the server, and the web client must build and pass their tests after the change.

## Rollback plan

Revert the commits of this change. The change moves code and stores no new data, so a revert needs no migration. `npm run build` rebuilds the core, the server, and the client. A browser keeps no value that the reverted code cannot read, because no stored key, token form, or wire field changes.

## Affected teams

One team owns `pentix-core`, the server, and the web client in this repository. No external team consumes the client modules or the test fixtures. The server needs no edit, because the five core names are additive.

