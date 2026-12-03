## Context

`apps/pentix-web` holds 51 TypeScript modules and one test file of 3671 lines with 184 tests. The client grew feature by feature, so one rule now lives in more than one module. A scan of the sources found these copies:

| Rule | Copies | Evidence |
| --- | --- | --- |
| Trim the origin and append a path | 2 | `api/endpoint.ts:69-73` and `logging/endpoint.ts:12-16` hold the same `trim().replace(/\/+$/u, '')` |
| `authorization` value of one token | 3 | `api/auth.ts:97`, `api/auth.ts:119`, and `api/sessionImport.ts:65` |
| JSON POST request shape | 3 | The content type, the method, and the keepalive flag repeat in the same three calls |
| Unreachable-server answer of one auth call | 2 | `api/auth.ts:77` and `api/auth.ts:100` hold the same object |
| Read a `VITE_` build value | 4 | `api/endpoint.ts:56-58`, `logging/logger.ts:163`, `logging/sentry.ts:76-78`, and `logging/sentry.ts:89-91` |
| Client id with a `crypto.randomUUID` fallback | 2 | `games/pentix/Game.tsx:61-66` and `logging/logger.ts:152-159` |
| Piece bounding box and occupancy set | 2 | `games/pentix/PieceMini.tsx:8-16` and `games/pentix/NextPiecePreview.tsx:13-21` |
| `AI` checkbox with one shared value | 2 | `games/pentix/HighScoreTable.tsx:65-72` and `games/pentix/GameHighScoreDialog.tsx:92-99` |
| Score state line and scroll body | 2 | The panel and the dialog build the same line and wrapper |
| Player phase test | 5 | `engine/gameReducer.ts:204`, `engine/gameReducer.ts:238`, `engine/gameReducer.ts:795`, `games/pentix/highScoreRows.ts:78`, and `games/pentix/Controls.tsx:21` |
| Demo phase test | 3 | `engine/gameReducer.ts:554`, `engine/gameReducer.ts:684`, and `games/pentix/Game.tsx:94` |
| Session level override | 2 | `engine/gameReducer.ts:169-180` and `withSessionLevel` in `packages/pentix-core/src/session.ts:173-183` |
| Action code to engine call | 2 | `engine/gameReducer.ts:485-524` and `applySessionAction` in `packages/pentix-core/src/session-log.ts:75-100` |
| Action code letters | 6 | `engine/gameReducer.ts:743`, `:766`, `:828`, `:843`, and the five cases of `demoCodeToEngineStep` |
| User type list | 3 | `api/auth.ts:12`, `api/highScores.ts:14` and `:29-32`, next to `USER_TYPES` in `pentix-core` |
| Level bound `9` | 4 | `engine/gameReducer.ts:58`, `engine/gameReducer.ts:76`, `packages/pentix-core/src/session-engine.ts:39`, and `DEFAULT_DEMO_STARTING_LEVEL` |
| One-shot timer hook | 2 | `useGameOverCooldown.ts` and `useDemoRestart.ts` differ in one action name |
| Score read sequence | 2 | `useHighScores.ts:39-57` and `useGameHighScores.ts:38-72` repeat the origin, the endpoint, the read call, and the warning |
| High-score entry guard | 5 | `api/highScores.ts:56-74` states one `throw` per position |
| Key alias pairs | 7 | `engine/keyMap.ts:73-105` states the upper and the lower case of six letters, and the space key twice |

The test file repeats the same rules at its own scale. It calls `createInitialState` 89 times and `createGameReducer` 67 times. It writes one response stub by hand 9 times and one fetch stub 5 times. Two helpers build one high-score row, and six tests state the same UTC date literal.

Three constraints shape the change:

- The root `package.json` maps `#pentix/core` to `packages/pentix-core/dist/index.js`, and ESLint rejects a relative path into the package. The client therefore reaches a core helper through the barrel only.
- `pentix-core` keeps three helpers of the shared rule outside its barrel: `withSessionLevel`, `applySessionAction`, and the level cap of `session-engine.ts`. The barrel needs three added names before the client can call them.
- The two earlier refactors kept one test file each. `package.json` names its test files, so a split edits the script and the documentation.

## Goals / Non-Goals

**Goals:**

- Hold each shared client rule in one module inside `apps/pentix-web/src`.
- Reach every shared game rule through `#pentix/core` instead of restating it.
- Keep every rendered label, log record, request header, response read, and score unchanged.
- Give `tests/pentix-web.test.mjs` one fixture set, so a test states only the values that it checks.
- Keep each step small enough to review and to build on its own.
- Record the rule as the `client-structure` requirement, so later work keeps the layout.

**Non-Goals:**

- No change to the server, the stored rows, the OpenAPI document, or a wire format.
- No new dependency, no new build step, and no change to the Vite configuration.
- No change to the CSS or the visual design. The change moves markup between components with the same class names.
- No split of the test file. The two earlier refactors kept one file each, and a split edits `package.json` and the documentation.
- No change to the demo-engine plan body or to a core engine rule.

## Decisions

### Decision 1: One request module for the origin, the path, and the headers

Create `apps/pentix-web/src/api/request.ts`. It holds four names:

```ts
export const UNAVAILABLE_MESSAGE = 'PentixServer could not be reached. Try again.'

export function originEndpoint(origin: string, path: string): string
export function bearerAuthorization(token: string): string
export function postJsonRequest(body: unknown, token?: string): RequestInit
```

`api/endpoint.ts` keeps the path constants and calls `originEndpoint`. `api/auth.ts` calls `bearerAuthorization` and `postJsonRequest`. `api/sessionImport.ts` calls both and adds `keepalive`. `logging/endpoint.ts` calls `originEndpoint` and drops its own trim.

Why a new module: three modules need at least one of those rules, and none of them owns the other two. A helper inside `api/endpoint.ts` would make `logging/endpoint.ts` import the score path module, which states a false ownership.

The two failure answers of `api/auth.ts` move onto one `unreachable()` builder. The text `PentixServer could not be reached. Try again.` stays byte-identical, because the dialog shows it.

The request flow after the change:

```mermaid
sequenceDiagram
  participant Hook as useAuth
  participant Auth as api/auth.ts
  participant Req as api/request.ts
  participant End as api/endpoint.ts
  participant Server as PentixServer
  Hook->>End: authLoginEndpoint(origin)
  End->>Req: originEndpoint(origin, AUTH_LOGIN_PATH)
  Req-->>End: "http://host/v1/auth/login"
  End-->>Hook: endpoint
  Hook->>Auth: submitCredentials(fetch, endpoint, name, password)
  Auth->>Req: postJsonRequest({ name, password })
  Req-->>Auth: { method, headers, body }
  Auth->>Server: fetch(endpoint, init)
  Server-->>Auth: 200 { token, expiresAt, user }
  Auth-->>Hook: { ok: true, value }
```

### Decision 2: `api/endpoint.ts` keeps one builder, and the log path stays beside its logger

`api/endpoint.ts` builds its six path constants through one `endpointOf(path)` factory. Each constant keeps its exported name, so the client modules and the tests keep their imports.

```ts
function endpointOf(path: string): string {
  return versionedPath(path)
}

export const HIGH_SCORE_PATH = endpointOf('/high-scores')
```

Why keep the factory when `versionedPath` already exists: the factory states the one form of a client path. The task list accepts the direct `versionedPath` call when the factory adds no line.

`logging/endpoint.ts` stays where it is. It holds one constant, one endpoint function, and nothing else, and `logger.ts` and `clientLogger.ts` import it. Moving it into `api/` renames the import of three modules and the test file for no rule gain.

`configuredClientLogOrigin` leaves the client. `logging/clientLogger.ts` calls `configuredServerOrigin()` once, so the client states one origin rule.

### Decision 3: One environment read

Create `apps/pentix-web/src/config/env.ts`:

```ts
export function readEnv(name: string): string {
  const env = import.meta.env as unknown as
    | Readonly<Record<string, string | undefined>>
    | undefined

  return env?.[name]?.trim() ?? ''
}
```

`configuredServerOrigin`, `configuredSentryDsn`, and `configuredSentryEnvironment` become one line each. `defaultLevel()` of `logging/logger.ts` keeps its own `DEV` read, because the value is a boolean and not a string.

Why read at call time and not at module load: a test runs without Vite, so `import.meta.env` is absent. A module-level value would freeze the first answer and make the test order matter. The current functions already read at call time, and the change keeps that property.

Why a `config` folder and not `api/env.ts`: the Sentry module and the logger need the read, and neither belongs to the API layer.

### Decision 4: One client id

Create `apps/pentix-web/src/ids.ts` with `createClientId(): string`. It answers `crypto.randomUUID()` when the browser holds it, and otherwise `${utcMillisNow().toString(36)}-${Math.random().toString(36).slice(2)}`.

`Game.tsx` passes it as `dependencies.createId`, and `logging/logger.ts` uses it for the fallback of a correlation id. The module sits at the source root, because the game and the logging layer both need it, and neither owns the other.

Why not a core export: the core never builds an identifier, and `pentix-core` must stay free of `crypto`. The fallback reads `utcMillisNow` from the core, so the clock keeps one owner.


### Decision 5: The core owns the level override, the dispatch, and the piece-list merge

Add five names to the barrel of `packages/pentix-core/src/index.ts`:

```ts
export { MAX_GAME_LEVEL, MIN_GAME_LEVEL, withSessionLevel } from './session.js'
export { applySessionAction } from './session-log.js'
export { mergePentixGame } from './game.js'
```

Core edits:

- `session.ts` declares `MIN_GAME_LEVEL = 0` and `MAX_GAME_LEVEL = 9` beside `withSessionLevel`, and `session-engine.ts` imports the cap instead of holding `const MAX_LEVEL = 9`.
- `game.ts` gains `mergePentixGame(shared, next)`. It answers `next` when its piece list is longer, and `shared` otherwise. `demo-play.ts` calls it instead of its private `mergeGame`.

Client edits in `engine/gameReducer.ts`:

- `applyStartingLevel` keeps its early return for an equal level and calls `withSessionLevel` otherwise. The core helper always builds a new frozen session, and the guard keeps the identity answer of an unchanged level.
- `mergeGame` becomes `mergePentixGame`.
- `demoCodeToEngineStep`, `applyEngineStep`, and `DemoStepAction` become one call:

```ts
function applyDemoActionStep(session, game, action, selectPieceId?) {
  return action === null
    ? { game, session }
    : applySessionAction(session, game, action, selectPieceId)
}
```

Why the barrel changed: the root `package.json` maps `#pentix/core` to the built barrel, and ESLint rejects a relative path into the package. The client cannot reach an unexported helper.

Why the cap moves to `session.ts`: the level lives in `session.statistics.level`, and `withSessionLevel` already owns the level rules. `session-engine.ts` then imports a value instead of restating it.

One demo step crosses the hook, the reducer, and the core engine, so a sequence diagram applies:

```mermaid
sequenceDiagram
  participant Hook as useDemoStepper
  participant Red as gameReducer
  participant Core as pentix-core
  Hook->>Red: dispatch({ type: 'demoAction', action, sessionId, pieceIndex })
  Red->>Red: isCurrentDemoStep(state.session, action)
  Red->>Core: applySessionAction(session, game, code, selectPieceId)
  Core-->>Red: { game, session }
  Red->>Core: mergePentixGame(state.game, result.game)
  Core-->>Red: game
  Red-->>Hook: next state
```

### Decision 6: One phase module

Create `apps/pentix-web/src/engine/phases.ts`:

```ts
export function isPlayerPhase(phase: GamePhase): boolean {
  return phase === 'playing' || phase === 'paused'
}

export function isDemoPhase(phase: GamePhase): boolean {
  return phase === 'demo' || phase === 'demo-over'
}

export function isActivePhase(phase: GamePhase): boolean {
  return phase === 'playing' || phase === 'demo'
}

export const PHASE_LABELS: Readonly<Record<GamePhase, string>> = Object.freeze({
  demo: 'Demo',
  'demo-over': 'Demo',
  playing: 'Playing',
  paused: 'Paused',
  'game-over': 'Game over',
})
```

`isDemoPhase` and `isActivePhase` move out of `gameReducer.ts` with their bodies unchanged. `PHASE_LABELS` replaces the nested ternary chain of `Game.tsx`. The three texts stay identical.

Why a module without React imports: `Controls.tsx` and `highScoreRows.ts` need one comparison, and an import from `gameReducer.ts` would pull the whole reducer into a view module for that. A pure module also keeps the predicate testable without a DOM.


### Decision 7: One level bound set, and one applier per player action

`gameReducer.ts` keeps `MIN_LEVEL` and `MAX_LEVEL` as the core names, so the test file keeps its import:

```ts
import {
  MAX_GAME_LEVEL as MAX_LEVEL,
  MIN_GAME_LEVEL as MIN_LEVEL,
} from '#pentix/core'

export { MAX_LEVEL, MIN_LEVEL }
```

`DEFAULT_SETTINGS.startingLevel` reads `DEFAULT_DEMO_STARTING_LEVEL`, which is `9`. `Controls.tsx` builds its level list from `MIN_LEVEL` and `MAX_LEVEL` instead of the literal array `[0, 1, …, 9]`.

Add one private helper for the player operations:

```ts
function withPlayerAction(
  state: GameState,
  result: AdvancePentixGameSessionResult,
  code: SessionAction,
): GameState {
  return {
    ...applyAdvance(state, result),
    playerLog: recordPlayerAction(state, state.session, result.session, code),
  }
}
```

`tick` and `drop` call `withPlayerAction`, and `drop` adds its gravity epoch. `move` and `rotate` keep their own guard, because they record only an accepted operation and compare the session by identity.

Why the re-export instead of a rename: the test file imports `MAX_DEMO_BOARDS` from `gameReducer.ts`, and one more name keeps the import list of the suite stable.

### Decision 8: One score surface, one text owner, and one read helper

New modules under `apps/pentix-web/src/games/pentix/`:

- `ScoreFilter.tsx` renders the `AI` label and its checkbox. Both surfaces pass the value and the change handler.
- `scoreStateTexts.ts` holds `ScoreStateTexts`, `scoreStateLine`, `PANEL_STATE_TEXTS`, `GAME_STATE_TEXTS`, and `GAME_LOADING_MESSAGE`. `ScoreStateLine.tsx` renders one state line and exports no other value, because the fast-refresh rule allows components only in a component file.
- `useScoreRead.ts` holds one function for the request of one read:

```ts
export function scoreAnswerRequest<T>(
  fetchAnswer: () => Promise<T>,
  failureMessage: string,
  context: LogContext,
): ScoreReadRequest<T>
```

`useHighScores.ts` and `useGameHighScores.ts` build their endpoint and call `scoreRead.read(scoreAnswerRequest(...))`. `highScoreListType` moves to `api/endpoint.ts`, because both hooks and a test need it, and a hook module is the wrong owner for a pure rule.

`highScoreRows.ts` keeps the placement rules and the row text. `ScoreReadState` moves to `useScoreRead.ts`, and the change deletes the alias `HighScoreReadState`. `HighScoreTable.tsx` and `GameHighScoreDialog.tsx` keep the same class names.

The score read flow after the change:

```mermaid
sequenceDiagram
  participant View as HighScoreTable / GameHighScoreDialog
  participant Hook as useHighScores / useGameHighScores
  participant Read as useScoreRead
  participant Api as api/highScores.ts
  participant Server as PentixServer
  View->>Hook: read(showAiScores)
  Hook->>Hook: highScoreListType(showAiScores)
  Hook->>Api: fetchHighScores(fetch, endpoint, type)
  Hook->>Read: read(scoreAnswerRequest(fetchAnswer, message, context))
  Read->>Read: beginLoading(message)
  Read->>Server: fetch(endpoint)
  Server-->>Read: 200 { type, scores }
  Read-->>View: state 'ready' with rows
```

### Decision 9: One piece geometry module

Create `apps/pentix-web/src/engine/pieceGeometry.ts`:

```ts
export interface PieceBounds {
  readonly minX: number
  readonly minY: number
  readonly width: number
  readonly height: number
}

export function pieceBounds(offsets: readonly Offset[]): PieceBounds
export function pieceCellKeys(
  offsets: readonly Offset[],
  bounds: PieceBounds,
  shiftX?: number,
  shiftY?: number,
): ReadonlySet<string>
```

`PieceMini.tsx` calls both and renders a grid of `width` by `height` cells. `NextPiecePreview.tsx` calls both with the centring shift of its fixed frame. The class names, the cell size variables, and the accessible labels stay as they are.

Why not one shared component: the two views differ in the frame size, the cell class, and the size variable. A component with three props would hide that difference and save no line.


### Decision 10: One label set for the HUD and the rail

Add `apps/pentix-web/src/games/pentix/statLabels.ts`:

```ts
export const STAT_LABELS = Object.freeze({
  score: 'Score',
  lines: 'Lines',
  pieces: 'Pieces',
})
```

`Hud.tsx` and `DemoBoard.tsx` read their three labels from that record. `SecondaryStats.tsx` keeps its own item list, because its labels carry a count rather than a value.

Why no shared component: the HUD renders a `div` with a popup button among its statistics, and the rail renders a `span` with a short label. A component with a variant prop would hide that difference and save no line.

### Decision 11: One one-shot timer hook

Merge `useGameOverCooldown.ts` and `useDemoRestart.ts` into `useOneShotTimer.ts`:

```ts
export function useOneShotTimer(
  active: boolean,
  delayMs: number,
  action: GameAction,
  dispatch: Dispatch<GameAction>,
): void
```

`Game.tsx` arms it twice: once for the game-over cooldown and once for the demo restart. The timer body, the cleanup, and the dependency list stay as they are.

Why one hook: the two files differ in one action name and one constant. A reader who fixes a timer bug today must find both files.

### Decision 12: One call table for the log levels

`useGameEventLog.ts` replaces its switch with one table:

```ts
const WRITE_BY_LEVEL: Readonly<
  Record<LogLevel, (event: GameLogEvent) => void>
> = Object.freeze({
  debug: (event) => clientLogger.debug(event.message, event.context),
  info: (event) => clientLogger.info(event.message, event.context),
  warn: (event) => clientLogger.warn(event.message, event.context),
  error: (event) => clientLogger.error(event.message, undefined, event.context),
})

function writeEvent(event: GameLogEvent): void {
  WRITE_BY_LEVEL[event.level](event)
}
```

Why a table: `LogLevel` has four values, and a table makes a new level a compile error at one place. The `error` call keeps its `undefined` second argument, because the logger signature takes the error before the context.

### Decision 13: One guarded client call in the reporter

`sentry.ts` gains one private helper:

```ts
function withClient(action: (client: SentryEventClient) => void): void {
  if (client === undefined) {
    return
  }

  runSafely(() => action(client))
}
```

`reportError`, `reportMessage`, `addBreadcrumb`, and `setPhase` state only their call. The empty-DSN rule and the never-throw rule keep one statement each.

### Decision 14: One key table

`keyMap.ts` keeps its branches for Enter and Space, because the phase decides them. The letter cases become one lower-case lookup:

```ts
const LETTER_ACTION_BY_KEY: Readonly<Record<string, () => GameAction>> = ...
const buildAction = LETTER_ACTION_BY_KEY[key.toLowerCase()]
```

The digit branch keeps its switch, because a digit answers a level or a movement by phase. `SPACE_KEYS` holds `' '` and `'Spacebar'` once, and both current copies of the pair read it.

Why the table: six letter keys state two cases each today, and a new shortcut then needs one entry instead of two.


### Decision 15: One fixture set for the test suite

Add these helpers to `tests/pentix-web.test.mjs` and keep the current style:

- `createDeps(pieceIds)` stays as it is.
- `gameState(phase, overrides)` builds the state from `createInitialState` with one dependency set.
- `gameWithReducer(pieceIds)` answers the state and the reducer together.
- `play(state, ...actions)` folds the actions through one reducer.
- `jsonResponse(status, body)` builds the response stub.
- `collectingFetch(answer)` builds a fetch stub and records every call.
- `highScoreRowFixture({ sessionId, score, type, achievedAt })` replaces `scoreRow` and `highScoreRow`.
- `SAMPLE_TOKEN` stays, and `USER_TYPES` and `DEFAULT_BOARD_SIZE` replace the copied values.
- One `UTC_DATE` constant replaces the six copies of `'2026-11-29T10:00:00.000Z'`.

The suite keeps its 184 tests and its names. The fixture edit lands in one commit, and the assertion edit lands in the next, so a weakened test shows up as a changed assertion.

### Decision 16: Rejected alternatives

- Split the test file into one module per area. The `test` script names each file, so a split edits `package.json` and a documentation line. Both earlier refactors rejected that edit for the same reason.
- Adopt React Testing Library for the views. It adds a dependency and a DOM environment, and this change moves no view behavior.
- Move every view under a `features` folder. The move renames 20 imports and hides the real edit of this change.
- Reuse `advanceDemoPlayback` from `pentix-core` inside `useDemoStepper`. The core playback folds a whole session and records its codes. The client dispatches one action per timer slot and keeps the session in React state.
- Replace the `'active'` and `'game-over'` literals with constants. TypeScript already checks them against `GameSessionStatus`, and neither value carries a second rule.

## Risks / Trade-offs

- [A moved message text changes and a test reddens] → Keep every message and label verbatim. The task list names each string that must survive, and the suite matches many of them by exact text.
- [A moved helper creates an import cycle] → `api/request.ts`, `config/env.ts`, `ids.ts`, `engine/phases.ts`, and `engine/pieceGeometry.ts` import no client module except `#pentix/core`. The build rejects a cycle, and the tasks build after each step.
- [The client loses a behavior through the core dispatch] → `applySessionAction` maps the five demo codes to the same engine calls as the deleted switch. A test asserts that one demo step moves the piece without a gravity step, and that a hard drop restarts the slot.
- [The level cap moves and one clamp changes] → `MAX_GAME_LEVEL` keeps the value `9`, and `session-engine.ts` keeps its `nextLevel < MAX_GAME_LEVEL` test. The level tests keep their current assertions.
- [A large test edit hides a weakened test] → Edit the fixtures first and the assertions second. Run `npm run test:web` after the fixture step and compare the test count and the test names.
- [The change grows past review] → One commit per module group. The task order puts the low-risk moves first and the test rewrite last.
- [A new folder name drifts from the repository style] → The new modules sit in an existing folder where one exists: `api`, `engine`, `config`, and `games/pentix`. Only `config` and `ids.ts` are new, and each holds one module.

## Migration Plan

1. Add the five core names and change the two core callers. Run `npm run build:core` and `npm test`.
2. Add the client modules of the shared rules, and change their callers in the same commit.
3. Change the reducer and the views onto the core rules, and run `npm run build:web` after each group.
4. Rewrite the test fixtures, then the assertions. Run `npm run test:web` after each of the two commits.
5. Run `npm run build`, `npm test`, and `npm run lint` on the last commit.
6. Revert one commit to roll back one step. The client stores no value that the reverted code cannot read.

## Open Questions

- Should `EMPTY_SCORE_ROWS` move beside `HighScoreRow` in `api/highScores.ts`? It is an empty list rather than a rule, and three modules import it today. This change keeps it in `highScoreRows.ts`.
- Should the two score hooks merge into one hook with a request parameter? Their state shapes differ by the `gameId` of the dialog. One hook with a union would make the panel read a field that it never shows.
- Should `Game.tsx` keep nine hook calls, or split the score wiring into one `useGameScores()` hook? The split moves the shared `showAiScores` value between two hooks, and the change keeps the current shape.

