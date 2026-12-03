# Tasks — refactor pentix client

Every step keeps the rendered output, the request bytes, and the scores unchanged. Run `npm run build:web` after a step that edits a client module. Run `npm test` and `npm run lint` before you mark a group done.

## 1. Core prerequisites

- [x] 1.1 Add `MIN_GAME_LEVEL = 0` and `MAX_GAME_LEVEL = 9` to `packages/pentix-core/src/session.ts`, beside `withSessionLevel`.
- [x] 1.2 Delete `const MAX_LEVEL = 9` in `packages/pentix-core/src/session-engine.ts` and import `MAX_GAME_LEVEL`. Keep the `nextLevel < MAX_GAME_LEVEL` test.
- [x] 1.3 Add `mergePentixGame(shared, next)` to `packages/pentix-core/src/game.ts`. It answers `next` when `next.pieceIds.length > shared.pieceIds.length`, and `shared` otherwise.
- [x] 1.4 Delete the private `mergeGame` in `packages/pentix-core/src/demo-play.ts` and import `mergePentixGame`.
- [x] 1.5 Add five barrel names to `packages/pentix-core/src/index.ts` in three export statements: `MIN_GAME_LEVEL`, `MAX_GAME_LEVEL`, and `withSessionLevel` from `session.js`, `applySessionAction` from `session-log.js`, and `mergePentixGame` from `game.js`.
- [x] 1.6 Run `npm run build:core`, `npm test`, and `npm run lint`. The server and the client must pass with no edit.

## 2. Request and configuration modules

- [x] 2.1 Create `apps/pentix-web/src/api/request.ts` with `originEndpoint(origin, path)`, `bearerAuthorization(token)`, `postJsonRequest(endpoint, body, token?)`, and `UNAVAILABLE_MESSAGE`. Move the trim and the slash rule from `api/endpoint.ts:69-73` without an edit.
- [x] 2.2 Keep `PentixServer could not be reached. Try again.` byte-identical, and answer it from one `unreachable()` builder.
- [x] 2.3 Delete `originEndpoint` from `api/endpoint.ts` and import it from `request.ts`. Keep the six constant names and the four `auth*Endpoint` function names.
- [x] 2.4 Build the six constants through one `endpointOf(path)` factory, or call `versionedPath` directly when the factory adds no line.
- [x] 2.5 Replace the two `authorization` literals in `api/auth.ts:97` and `:119` with `bearerAuthorization`, and the one in `api/sessionImport.ts:65`.
- [x] 2.6 Replace the three POST bodies with `postJsonRequest`. `api/sessionImport.ts` keeps `keepalive: true`.
- [x] 2.7 Delete the trim in `logging/endpoint.ts:12-16` and call `originEndpoint`.
- [x] 2.8 Delete `configuredClientLogOrigin`, and let `logging/clientLogger.ts` call `configuredServerOrigin()`.
- [x] 2.9 Create `apps/pentix-web/src/config/env.ts` with `readEnv(name)`, and move the four `import.meta.env` casts of `api/endpoint.ts:56`, `logging/logger.ts:163`, and `logging/sentry.ts:76` and `:88` onto it.
- [x] 2.10 Create `apps/pentix-web/src/ids.ts` with `createClientId()`, and use it in `games/pentix/Game.tsx:61` and in `createCorrelationId` of `logging/logger.ts`.
- [x] 2.11 Confirm that no client module states the `/v1` string, and that no client module imports a relative path into `packages/pentix-core`.

## 3. Game rules in the reducer

- [x] 3.1 Keep the early return of `applyStartingLevel` at `apps/pentix-web/src/engine/gameReducer.ts:169-180` for an equal level, and call `withSessionLevel` from `#pentix/core` for a different level. The core helper always builds a new frozen session, so the guard keeps the identity answer.
- [x] 3.2 Replace `mergeGame` at `:320` with `mergePentixGame`.
- [x] 3.3 Delete `DemoStepAction`, `demoCodeToEngineStep`, and `applyEngineStep` at `:485-524`. `applyDemoActionStep` calls `applySessionAction` and keeps the `null` answer `{ game, session }`.
- [x] 3.4 Replace the `'L'` and `'R'` literals of the `move` case with `SESSION_ACTIONS.left` and `SESSION_ACTIONS.right`, and the `'C'` and `'A'` literals of the `rotate` case with `SESSION_ACTIONS.clockwise` and `SESSION_ACTIONS.anticlockwise`.
- [x] 3.5 Replace the `'T'` literal of the `tick` case and the `'H'` literal of the `drop` case with `SESSION_ACTIONS.tick` and `SESSION_ACTIONS.hardDrop`.
- [x] 3.6 Re-export `MAX_GAME_LEVEL as MAX_LEVEL` and `MIN_GAME_LEVEL as MIN_LEVEL`, and delete the two local constants at `:57-58`.
- [x] 3.7 Read `DEFAULT_DEMO_STARTING_LEVEL` for `DEFAULT_SETTINGS.startingLevel`, so the value `9` has one owner.
- [x] 3.8 Add `withPlayerAction(state, result, code)` and call it from the `tick` and `drop` cases. Keep the gravity epoch bump of `drop` and the accepted-operation guard of `move` and `rotate`.
- [x] 3.9 Replace `state.phase === 'playing' || state.phase === 'paused'` at `:204`, `:238`, and `:795` with `isPlayerPhase`, and the two demo comparisons with `isDemoPhase`.

## 4. Phase module

- [x] 4.1 Create `apps/pentix-web/src/engine/phases.ts` with `isPlayerPhase`, `isDemoPhase`, and `isActivePhase`, and move the two existing bodies from `gameReducer.ts` without an edit.
- [x] 4.2 Add `PHASE_LABELS` with `Demo`, `Playing`, `Paused`, and `Game over`, and delete the ternary chain of `games/pentix/Game.tsx:244-251`.
- [x] 4.3 Replace the comparison at `games/pentix/Controls.tsx:21` and the one at `games/pentix/highScoreRows.ts:78` with `isPlayerPhase`.
- [x] 4.4 Replace the two comparison chains at `games/pentix/Game.tsx:94` and `gameReducer.ts:684` with `isDemoPhase`.
- [x] 4.5 Confirm that `npm run build:web` passes and that `describeGameEvent` still writes the same four phase records.

## 5. Score surfaces

- [x] 5.1 Move `highScoreListType` from `games/pentix/useHighScores.ts:31` to `apps/pentix-web/src/api/endpoint.ts`, and import it in both hooks.
- [x] 5.2 Create `games/pentix/ScoreFilter.tsx` with the `AI` label and checkbox at `HighScoreTable.tsx:65-72`. Render it from the panel and from `GameHighScoreDialog.tsx:92-99`.
- [x] 5.3 Create `games/pentix/scoreStateTexts.ts` with `ScoreStateTexts`, `scoreStateLine`, `PANEL_STATE_TEXTS`, `GAME_STATE_TEXTS`, and `GAME_LOADING_MESSAGE`, and `games/pentix/ScoreStateLine.tsx` with the one component. The fast-refresh rule keeps a component file to components only. Keep every text verbatim.
- [x] 5.4 Delete `ScoreStateTexts` and `scoreStateLine` from `highScoreRows.ts`, and keep the placement rules and the row text there.
- [x] 5.5 Move `ScoreReadState` to `useScoreRead.ts` and delete the alias `HighScoreReadState` in `useHighScores.ts:20`.
- [x] 5.6 Add `scoreAnswerRequest(fetchAnswer, failureMessage, context)` to `useScoreRead.ts`, next to the request shape it answers, and call it from both score hooks. A separate `scoreRead.ts` only forwarded.
- [x] 5.7 Read `GAME_LOADING_MESSAGE` for `loadingMessage` in `useGameHighScores.ts:39`, so the string `Loading game high scores…` has one owner.
- [x] 5.8 Add `entryError(index, message)` to `api/highScores.ts` and use it for the five entry rejections. Keep every message text. A boolean guard would lose the type narrowing of each position.
- [x] 5.9 Replace the `'human' | 'ai'` union of `AuthUser.type` and `HighScoreType` with `UserType`, and the `HIGH_SCORE_TYPES` list with `isUserType`.
- [x] 5.10 Keep the strings `scores__row--current`, `scores__row--ai`, `scores__row--human`, `AI: `, and `(you)` byte-identical when the row text moves.

## 6. Views

- [x] 6.1 Create `apps/pentix-web/src/engine/pieceGeometry.ts` with `pieceBounds(offsets)` and `pieceCellKeys(offsets, bounds, shiftX?, shiftY?)`.
- [x] 6.2 Rewrite `games/pentix/PieceMini.tsx` onto the two helpers. Keep the class names `piece-mini__cell`, `piece-mini__cell--filled`, and the `--piece-mini-cell` variable.
- [x] 6.3 Rewrite `games/pentix/NextPiecePreview.tsx` onto the two helpers with the centring shift. Keep `PREVIEW_WIDTH`, `PREVIEW_HEIGHT`, the class names, and the `Next piece: <key>` label.
- [x] 6.4 Create `games/pentix/statLabels.ts` with `STAT_LABELS`, and render the three HUD statistic labels through it.
- [x] 6.5 Render the three labels of `DemoBoard.tsx` through `STAT_LABELS`, and keep the `S`, `L`, and `P` short labels with their tooltips.
- [x] 6.6 Extract `games/pentix/GameOverOverlay.tsx` from `Game.tsx`, with the `Play again` and `Demo` buttons, the `Log in` hint, and the `disabled={!gameOverReady}` rule.
- [x] 6.7 Keep every overlay text verbatim: `Paused`, `Resume`, `Game over`, `Play again`, `Sign in to save your score`, and `Log in`.
- [x] 6.8 Build the level buttons of `Controls.tsx` from `MIN_LEVEL` and `MAX_LEVEL`, and keep the `Level <n>` label and the `level-button--active` class.


## 7. Hooks and logging

- [x] 7.1 Create `games/pentix/useOneShotTimer.ts` and delete `useGameOverCooldown.ts` and `useDemoRestart.ts`. Arm it twice in `Game.tsx`.
- [x] 7.2 Replace the `writeEvent` switch in `useGameEventLog.ts` with `WRITE_BY_LEVEL`. Keep the `error` call with its `undefined` second argument.
- [x] 7.3 Add `withClient(action)` to `logging/sentry.ts` and use it in `reportError`, `reportMessage`, `addBreadcrumb`, and `setPhase`.
- [x] 7.4 Extract `rejectStoredSession()` in `auth/useAuth.ts`, and call it from the `401` branch of the restore effect and from `rejectToken`.
- [x] 7.5 Replace the letter pairs of `engine/keyMap.ts:73-105` with one lower-case lookup, and the two space branches with `SPACE_KEYS`. Keep every returned action.
- [x] 7.6 Delete the unused exports `getActivePiece`, `DEFAULT_CLIENT_LOG_BATCH_SIZE`, `DEFAULT_CLIENT_LOG_FLUSH_INTERVAL_MS`, and `DEFAULT_CLIENT_LOG_MAX_RECORD_COUNT`.
- [x] 7.7 Confirm that `npm run lint` reports no unused export and that the browser build emits no warning.

## 8. Test fixtures

- [x] 8.1 Add `gameState(phase, pieceIds)`, `gameReducerFor(pieceIds)`, and `play(reducer, state, ...actions)` next to `createDeps`. A `play` fold helper was not added, because each test asserts on an intermediate state of its own reducer.
- [x] 8.2 Add `jsonResponse(status, body)` and `collectingFetch(answer)`, and replace the 9 hand-written response stubs and the 5 hand-written fetch stubs.
- [x] 8.3 Add `highScoreRowFixture(...)` and delete `scoreRow` at `:3153` and `highScoreRow` at `:2805`. Keep both call shapes working through the defaults.
- [x] 8.4 Add one `UTC_DATE` constant and replace the six copies of `'2026-11-29T10:00:00.000Z'`.
- [x] 8.5 Replace the 41 `createInitialState` calls and the 1 `createGameReducer` call that build their own dependency set. A test that builds one `deps` value and drives several states keeps it, because the fixture would hide the piece-id choice that the test names.
- [x] 8.6 Replace the copied `12` by `22` board with `DEFAULT_BOARD_SIZE`. The suite held no copied user-type list, so `USER_TYPES` needed no edit.
- [x] 8.7 Confirm that the test count stays `184` and that the test names do not change after the fixture edit.

## 9. Documentation and verification

- [x] 9.1 Extend the test `the high-score endpoint names the requested table set` with `highScoreListType`, so the moved function keeps a test.
- [x] 9.2 Add one test that `applySessionAction` drives one demo step, so the deleted switch keeps its coverage.
- [x] 9.3 Keep the `Level` term of `GLOSSARY.md` and cite `MIN_GAME_LEVEL` and `MAX_GAME_LEVEL` there. The change adds no new domain word.
- [x] 9.4 Run `npm run build`, `npm test`, and `npm run lint`.
- [x] 9.5 Confirm the spec with `python .cline/skills/asd-ste100/scripts/ste-lint.py openspec/changes/refactor-pentix-client/specs/client-structure/spec.md`.
- [x] 9.6 Leave the `docs/decisions/README.md` row to `/opsx:archive`, as the documentation rule requires.

## 10. Remaining small decisions

- [x] 10.1 Merge the two `'Signed out'` log calls of `useAuth.ts` onto the extracted `rejectStoredSession()`.
- [x] 10.2 Reduce `logging/endpoint.ts` to `CLIENT_LOG_PATH` and `clientLogEndpoint(origin)`, and delete the alias `configuredClientLogOrigin`.
- [x] 10.3 Keep `EMPTY_SCORE_ROWS` in `highScoreRows.ts` and record the open question in the design record.
- [x] 10.4 Keep the two score hooks apart. Their state shapes differ by `gameId`, and one hook with a union would expose a field that the panel never shows.

