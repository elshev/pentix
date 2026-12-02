# Tasks — refactor pentix-core

Every step keeps the public barrel and every behavior unchanged. Run `npm run build:core` after each step. Run `npm test` and `npm run lint` before you mark a step done.

## 1. One base64 codec

- [x] 1.1 Create `packages/pentix-core/src/base64.ts` and move `BASE64_ALPHABET`, `BASE64_LAST_INDEX`, `encodeBase64`, and `decodeBase64` from `compact-game.ts` into it, without an edit.
- [x] 1.2 Import the codec in `compact-game.ts` and delete the local copy (lines 12-116).
- [x] 1.3 Import the codec in `compact-values.ts` and delete the local copy (lines 10-107).
- [x] 1.4 Keep the messages verbatim: `... is not a padded base64 value.` and `... which is not a base64 digit.`.
- [x] 1.5 Confirm `npm test` passes with no changed assertion.

## 2. One action vocabulary and one dispatcher

- [x] 2.1 Create `packages/pentix-core/src/session-action.ts` with `SESSION_ACTIONS`, `SESSION_ACTION_CODES`, `SessionAction`, `DEMO_ACTION_CODES`, `DemoAction`, `DemoLastTickMove`, `isDemoAction`, and `isDemoLastTickMove`.
- [x] 2.2 Delete those declarations from `session-log.ts` and `demo-actions.ts`, and import them from `session-action.ts`.
- [x] 2.3 Keep `demo-engine-toolkit.ts` re-exporting `isDemoAction` and `isDemoLastTickMove`, so engine modules keep their import path.
- [x] 2.4 Delete `COMPACT_DEMO_ACTIONS` in `session-log.ts` and reject an unknown code with `isDemoAction`, keeping `... has an unknown compact demo action: ${code}.`.
- [x] 2.5 Add `applySessionAction(session, game, code, selectPieceId?)` to `session-log.ts`, returning `AdvancePentixGameSessionResult` for all six codes.
- [x] 2.6 Fold `replayPentixGameSession` through `applySessionAction` and use `SESSION_ACTIONS` instead of the six action literals.
- [x] 2.7 Delete `applyRecordedAction` and call `applySessionAction` from `expandCompactDemoSessionLog`, keeping `Unknown session action: ${code}.`.
- [x] 2.8 Delete `applyDemoAction` in `demo-play.ts`, call `applySessionAction` with `playback.selectPieceId`, and keep the `isDemoAction` guard.
- [x] 2.9 Replace the `'T'` literal in `advanceDemoPlayback` with `SESSION_ACTIONS.tick`.
- [x] 2.10 Keep every barrel export of `session-log.ts` in place: `SESSION_ACTIONS`, `SESSION_ACTION_CODES`, and the four log types.

## 3. One session helper set

- [x] 3.1 Export `getGamePieceKey(game, pieceIndex)` from `session.ts` and delete the copy in `session-engine.ts`.
- [x] 3.2 Export `createSpawnActivePiece(key, width)` from `session.ts` and delete `createActivePieceState` and `createSpawnActive` in favour of it.
- [x] 3.3 Export `withSessionStatistics(session, statistics)` and `withSessionLevel(session, level)` from `session.ts`.
- [x] 3.4 Use `withSessionLevel` in `session-log.applyOpeningState` and in `demo-play.createDemoSession`, and delete both inline spreads.
- [x] 3.5 Use `withSessionStatistics` in `session-engine.drop` for the fall-distance score, and delete the local `withStatistics` helper.
- [x] 3.6 Rewrite `recordAction` to copy `statistics.actions` and add one to the named field, instead of three ternaries.
- [x] 3.7 Keep the identity rule: `move` and `rotate` return the input session object when they reject an operation.

## 4. One text validator

- [x] 4.1 Create `packages/pentix-core/src/text.ts` with `requireNonEmptyText(value, label)`, which throws `${label} must not be empty.`.
- [x] 4.2 Replace `assertUserId`, `assertUserName`, and `assertEngineId` in `user.ts`, keeping the labels `User id`, `User name`, and `User engineId`.
- [x] 4.3 Replace `assertEntityId` in `game.ts`, keeping the label `${entityName} id`.
- [x] 4.4 Replace `assertSessionId` and `assertUserId` in `session.ts`, keeping the labels `PentixGameSession id` and `PentixGameSession userId`.
- [x] 4.5 Call `getPieceDefinitionById` in `game.assertPieceId` and delete the copied `Unknown Pentix piece id: ${id}.` message.

## 5. One auth token form

- [x] 5.1 Build `AUTH_TOKEN_LENGTH` from `AUTH_TOKEN_PREFIX.length` and `AUTH_TOKEN_RANDOM_BYTES`, and build `AUTH_TOKEN_PATTERN` from the prefix and that length.
- [x] 5.2 Add a test that asserts `AUTH_TOKEN_LENGTH === 47` and `AUTH_TOKEN_PATTERN.source === '^ptx_[A-Za-z0-9_-]{43}$'`.
- [x] 5.3 Confirm the server login tests still pass, because `authStore.ts` reads both values.

## 6. Demo-engine catalog

- [x] 6.1 Update the header comment of `demo-engines/index.ts`. It names the three edit points of a new engine: the module, the named export, and the `pentix-core` barrel line.
- [x] 6.2 Change nothing inside an authored engine module. The `demo-engines` spec requires the authored body to stay as authored.

## 7. Test fixtures

- [x] 7.1 Add `createGame`, `createSession`, `sessionFixture`, `boardFixture`, `isBoardEmpty`, `restingSession`, `zeroActions`, and `FILLER_PIECE_KEY` next to the current helpers.
- [x] 7.2 Replace the 11 `new Board(12, 22)` calls with `DEFAULT_BOARD_SIZE` or `boardFixture`.
- [x] 7.3 Replace the 10 hand-written session literals with `sessionFixture`.
- [x] 7.4 Replace the 13 `board.rows.flat()` scans with `isBoardEmpty`.
- [x] 7.5 Replace the 26 `'4Square'` filler keys with `FILLER_PIECE_KEY`.
- [x] 7.6 Replace the inline `{ moves: 0, rotates: 0, drops: 0 }` objects with `zeroActions`, and let `statisticsFixture` accept an `actions` override.
- [x] 7.7 Replace the 44 game builds and 27 session builds with `createGame` and `createSession`.
- [x] 7.8 Confirm the test count and the test names do not change after the fixture edit.
- [x] 7.9 Kept `applyDemoCode` and `replayDemoLog`: they confirm the driver rule against a second implementation, so the test stays a real test.
- [x] 7.10 Kept the single test file. A split also edits the `test` script in `package.json` and the docs, and this change does not need it.

## 8. Remaining internal duplications

- [x] 8.1 Extract one private snapshot builder in `compact-game.ts` for `decodeBoardLine` and `decodeBoardCells`.
- [x] 8.2 Extract one private UTC date helper in `datetime.ts` for `utcDateFromMillis` and `utcDateFromInstant`, and keep both messages.
- [x] 8.3 Compute one landing row in `session-engine.drop` and delete the repeated `canPlace` call below the origin.
- [x] 8.4 Kept the two extents helpers apart: `rotatedExtremes` reads `Offset` values and `demo.pieceExtents` reads board cells, so one helper would need a mapping layer.

## 9. Documentation and verification

- [x] 9.1 Left the `docs/decisions/README.md` row to `/opsx:archive`, as the documentation rule requires.
- [x] 9.2 Confirm `GLOSSARY.md` needs no new term. This change adds no domain word.
- [x] 9.3 Run `npm run build`, `npm test`, and `npm run lint`. The server and the web client must pass without an edit.
- [x] 9.4 Confirm the `shared-core-structure` delta matches the final module layout. No behavior requirement changes.

## 10. Follow-up duplications

- [x] 10.1 Extract `advanceSpawn(game, session, selectPieceId?)` in `session.ts` and call it from `advancePentixGameSession` and `session-engine.spawn`.
- [x] 10.2 Delegate `Board.clearCell` to `Board.setCell`.
- [x] 10.3 Extract `countColumnHoles` in `demo.ts` for `createDemoGrid` and `scorePlacement`.
- [x] 10.4 Add `orientationCells(offsets, angle, rotationMode)` to `demo-actions.ts` and call it from `reachableOrientations` and `planDemoDestination`.
- [x] 10.5 Delete the byte order mark from `demo-engine-toolkit.ts`.
- [x] 10.6 Hold the demo action codes in a `ReadonlySet` for `isDemoAction`.
- [x] 10.7 Collapse the double blank lines in the core sources.
- [x] 10.8 Rewrite `appendPieceCode` as one pass over the log.
