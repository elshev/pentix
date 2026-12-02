## Context

`pentix-core` is a pure TypeScript package with 23 source files, and one of them is the public barrel. The package grew feature by feature, so one rule now lives in several modules. A scan of the sources found these copies:

| Rule | Copies | Evidence |
| --- | --- | --- |
| Standard base64 encode and decode | 2 | `compact-game.ts:12-116` and `compact-values.ts:10-107` hold the same `BASE64_ALPHABET`, `BASE64_LAST_INDEX`, `encodeBase64`, and `decodeBase64` |
| Session action alphabet to engine call | 3 | `replayPentixGameSession` (`session-log.ts:118-149`), `applyRecordedAction` (`session-log.ts:208-232`), and `applyDemoAction` (`demo-play.ts:225-257`) |
| Demo alphabet as "session alphabet without tick" | 2 | `demo-actions.ts:37-55` and the `COMPACT_DEMO_ACTIONS` set at `session-log.ts:172-174` |
| Game piece key lookup | 2 | `session.ts:111-120` and `session-engine.ts:143-152` |
| Spawn active piece | 2 | `createActivePieceState` (`session.ts:122-134`) and `createSpawnActive` (`session-engine.ts:132-141`) |
| Session level override | 2 | `applyOpeningState` (`session-log.ts:79-97`) and `createDemoSession` (`demo-play.ts:74-80`) |
| Trim and reject an empty string | 6 | `user.ts:23-48`, `game.ts:47-54`, and `session.ts:72-88` |
| Auth token prefix and length | 2 | `auth-token.ts:9-18` states `ptx_` and `43` twice, next to `AUTH_TOKEN_LENGTH` and `AUTH_TOKEN_RANDOM_BYTES` |
| Piece id rejection message | 2 | `catalog.ts:112` and `game.ts:58` |

The test file carries the same problem. `tests/pentix-core.test.mjs` is 3127 lines. It builds a game 44 times and a session 27 times. It writes the hand-made session literal 10 times. Eleven tests state the default board size as `new Board(12, 22)`. Thirteen tests scan `board.rows.flat()`. The file also copies the action dispatch switch at lines 2075-2101.

The server already follows the single-owner rule for the API version. `apps/pentix-server/src/api/version.ts` owns `/v1` through `API_BASE_PATH` and `versionedPath`. The core has no such owner for its action vocabulary, its base64 codec, and its text validators.

## Goals / Non-Goals

**Goals:**

- Hold each shared rule in one module inside `packages/pentix-core/src`.
- Keep every export of `packages/pentix-core/src/index.ts` unchanged in name, type, and value.
- Keep every observable behavior unchanged: error text, frozen values, scores, action logs, and the identity of an unchanged value.
- Give `tests/pentix-core.test.mjs` shared fixtures, so a test states only what it checks.
- Keep the change reviewable. Each step builds and passes the test suite on its own.
- Record the single-owner rule as the `shared-core-structure` requirement, so later work keeps the layout.

**Non-Goals:**

- No change to a demo-engine plan body. The `demo-engines` spec requires the authored body to stay as authored, so the geometry helper inside an authored engine stays where it is.
- No change to a service boundary, a wire format, a stored row, or a route.
- No refactor of `apps/pentix-server` or `apps/pentix-web` in this change. Both only rebuild against the unchanged barrel.
- No new dependency and no new build step.
- No behavior change. A duplication that still holds one value, such as the spawn row, becomes one value in one place.


## Decisions

### Decision 1: One base64 codec module

Create `packages/pentix-core/src/base64.ts` with `encodeBase64(bytes)` and `decodeBase64(value, label)`. Move the alphabet and the index bound with them. `compact-game.ts` and `compact-values.ts` import the codec.

Why not import one module from the other: `compact-values.ts` is the timestamp codec and `compact-game.ts` is the board and piece codec. A direction from one to the other would state a false ownership. A third module owns the byte codec and both callers stay peers.

The error text stays verbatim, because the tests match on it. The label argument already carries the caller's noun, such as `'Board cell'` and `'Timestamp'`.

### Decision 2: One session-action vocabulary module

Create `packages/pentix-core/src/session-action.ts`. It owns `SESSION_ACTIONS`, `SESSION_ACTION_CODES`, `SessionAction`, `DemoAction`, `DEMO_ACTION_CODES`, `DemoLastTickMove`, `isDemoAction`, and `isDemoLastTickMove`. `session-log.ts`, `demo-actions.ts`, `demo.ts`, and `demo-play.ts` import that module.

Why a new module: `session-log.ts` holds `expandCompactDemoSessionLog`, and it must reject a `T` code. Today it builds a second set from `SESSION_ACTION_CODES` at line 172, because `demo-actions.ts` imports `SESSION_ACTIONS` from `session-log.ts`. An import from `session-log.ts` to `demo-actions.ts` would close a cycle. A vocabulary module removes the cycle and the second set.

`demo-actions.ts` keeps its geometry helpers: `demoBoardOf`, `demoOffsetCells`, `demoPieceCells`, `demoCanPlaceAt`, `demoCanPlace`, `demoLandingRow`, `actionsToward`, and `createDemoEngineInput`. The demo-engine toolkit keeps re-exporting `isDemoAction` and `isDemoLastTickMove`, so an engine module and the test file keep their import path.

### Decision 3: One action dispatcher

Add `applySessionAction(session, game, code, selectPieceId?)` to `session-log.ts`. It returns `AdvancePentixGameSessionResult` and maps all six codes to the `GameSessionEngine` calls. `replayPentixGameSession`, `expandCompactDemoSessionLog`, and `advanceDemoPlayback` call it.

Why one function: three switches state the same mapping, and the two in `session-log.ts` do not share a case form. One function makes a new action code one edit. It also removes the private `applyDemoAction` from `demo-play.ts` and the test helper that copies it.

The unknown-code error stays `Unknown session action: ${code}.`. `demo-play.ts` keeps its `isDemoAction` guard before the call, so an invalid plan code takes its current path.

A sequence diagram does not apply, because this change adds no message flow between components. Every call stays in-process and synchronous.

### Decision 4: One session helper set in `session.ts`

Export four helpers from `session.ts` for use inside the package only: `getGamePieceKey(game, pieceIndex)`, `createSpawnActivePiece(key, width)`, `withSessionLevel(session, level)`, and `withSessionStatistics(session, statistics)`.

They do not enter the barrel, because the barrel stays as it is. `session.ts` imports nothing from `session-engine.ts`, `session-log.ts`, or `demo-play.ts`, so a runtime import from those modules to `session.ts` adds no cycle.

`session-engine.move` and `session-engine.rotate` keep returning the input session object when they reject an operation. The helpers build a new value only on an accepted operation, and the tests compare a rejected result by identity.

### Decision 5: One text validator

Create `packages/pentix-core/src/text.ts` with `requireNonEmptyText(value: string, label: string): string`. It trims the value, rejects an empty result with `${label} must not be empty.`, and returns the trimmed value.

The callers pass the label that the message needs today: `'User id'`, `'User name'`, `'User engineId'`, `'PentixGame id'`, `'PentixGameSession id'`, and `'PentixGameSession userId'`. The `game.ts` helper passes `${entityName} id`. Every message therefore stays byte-identical and the tests keep their current assertions.

### Decision 6: Derive the auth token pattern

`auth-token.ts` builds `AUTH_TOKEN_LENGTH` and `AUTH_TOKEN_PATTERN` from `AUTH_TOKEN_PREFIX` and `AUTH_TOKEN_RANDOM_BYTES`:

```ts
export const AUTH_TOKEN_LENGTH =
  AUTH_TOKEN_PREFIX.length + Math.ceil((AUTH_TOKEN_RANDOM_BYTES * 4) / 3)
export const AUTH_TOKEN_PATTERN = new RegExp(
  `^${AUTH_TOKEN_PREFIX}[A-Za-z0-9_-]{${AUTH_TOKEN_LENGTH - AUTH_TOKEN_PREFIX.length}}$`,
  'u',
)
```

A test asserts the produced source, `^ptx_[A-Za-z0-9_-]{43}$`, so a drift in a constant fails a test instead of a login. `AUTH_TOKEN_LENGTH` stays `47`.

Why keep the three constants: the server and the client read them. The change removes the hand-copied digits and keeps every name.

### Decision 7: One piece-id rejection in the catalog

`game.ts` calls `getPieceDefinitionById(id)` instead of reading `PIECES_BY_ID` and repeating the message. The thrown text stays `Unknown Pentix piece id: ${id}.`.

### Decision 8: Test fixtures replace the repeated literals

Add these helpers to `tests/pentix-core.test.mjs` and keep the current helper style:

- `createGame(pieceIds, id = 'game-1')` builds the game and its sequence selector.
- `createSession(game, overrides)` builds a real session from a game.
- `sessionFixture({ board, activePiece, statistics, status })` builds the hand-written session literal once.
- `boardFixture(rows)` builds a `Board` from a `0`/`1` row list.
- `isBoardEmpty(snapshot)` answers the `rows.flat()` scan.
- `zeroActions` states `{ moves: 0, rotates: 0, drops: 0 }` once.
- `FILLER_PIECE_KEY` states `'4Square'` once.
- `restingSession(game, session)` runs the tick-until-rest loop that two tests copy.

`DEFAULT_BOARD_SIZE` replaces `new Board(12, 22)`, so a board-size change fails a test in one place.

`demoInput` keeps its independent orientation derivation. The test `the engine input orientation order matches repeated clockwise rotations` needs a second derivation to be a real check. A comment in the helper states why it does not call `createDemoEngineInput`.

### Decision 9: The demo-engine catalog comment matches the code

`demo-engines/index.ts` states that adding an engine is one module plus one entry in `builtInDemoEngines`. The file also needs one named export in that module and one line in the `pentix-core` barrel. The comment changes to name all three points. The exports stay, because the web client and the tests import them by name.

### Decision 10: Rejected alternatives

- Reuse `createDemoEngineInput` inside `planDemoDestination`. The two build the orientation list in a different order: `candidateAngles` starts at `0` and `reachableOrientations` starts at the current angle. `planDemoDestination` maps the chosen index back to an angle, so a half-rotation piece at `90` would report another angle. The change would produce another recorded log.
- Merge `preferCandidate` with `isBetterPlacement`. `preferCandidate` breaks a full tie at random, and `isBetterPlacement` must answer `false` for a tie, so the last-tick move does not shuffle the piece. One function with a mode flag would hide that rule.
- Replace the `'active'` and `'game-over'` literals with constants. TypeScript already checks them against `GameSessionStatus`, and neither value carries a second rule.
- Split the test file into several modules. The `test` script lists its files, so a split also edits `package.json` and the docs. This change does not need it. The task list carries the split as an optional step.


### Decision 11: Four small internal duplications

Four further copies stay inside one file each. The change merges them too, because each merge needs no new module:

- `compact-game.ts` builds the same frozen row list in `decodeBoardLine` and `decodeBoardCells`. One private snapshot builder serves both.
- `datetime.ts` repeats the `null` check of `toISO()` in `utcDateFromMillis` and `utcDateFromInstant`. One private helper takes the label that each message needs.
- `session-engine.drop` tests the row below the origin twice: once for the settle branch and once as the first step of its landing loop. One landing-row loop replaces both.
- `session-engine.rotatedExtremes` and `demo.pieceExtents` both answer the smallest and largest cell of a shape. They read different cell shapes, so one generic helper would add a mapping layer. The task list keeps that merge optional.

## Risks / Trade-offs

- [A moved helper changes an error message and a test reddens] → Keep every message verbatim. The tasks list each message that must survive. The suite matches most messages by regular expression, so a drift fails at once.
- [A moved helper creates an import cycle] → `base64.ts`, `text.ts`, and `session-action.ts` import nothing from the action modules. The tasks build the core after each move, and the build rejects a cycle.
- [A frozen value stops being frozen, or an unchanged value stops sharing identity] → Every helper keeps its current `Object.freeze` calls. The helpers return the input object when an operation changes nothing. The identity assertions on a rejected move cover that path.
- [The derived auth pattern accepts a value that the old pattern rejected] → The derivation changes no character and a new test pins the produced source. `AUTH_TOKEN_LENGTH` and the server login keep their current behavior.
- [A large test edit hides a weakened test] → Edit the fixtures first and the assertions second. Run the suite after the fixture step and check that the test count and the test names do not change.
- [The change grows past review] → Use one commit per module group. The task order puts the low-risk moves first.

## Migration Plan

1. Add the new modules and helpers, and change their callers inside the package.
2. Rebuild with `npm run build:core`. The package keeps one barrel, so the server and the web client need no edit.
3. Run `npm test` and `npm run lint`. The suite passes with no changed assertion.
4. Revert one commit to roll back one step. The package holds no state and writes no data, so a revert needs no migration.

## Open Questions

- Should `Piece.points` stay next to `Piece.minoCount`? Both answer the same number and the score uses `points`. The term is legacy Delphi vocabulary. This change keeps both and asks for a decision later.
- Should the test file split into one module per core area? The split needs a `package.json` change and a documentation line.
