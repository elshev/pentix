## Context

The browser client renders a local game and a rail of demo boards. It owns one `Game` component that holds the reducer state. Two module folders reach the network today: `logging/` for the log batch and `time/` for the display format. No client module reads the game API.

`PentixServer` serves `GET /v1/high-scores?type=human|ai` from an in-memory table. Each entry is one array of four positions: session id, name, score, and a base64 timestamp. Neither value ranks a human row and an AI row together, and position `4` does not exist yet. `packages/pentix-core/src/compact-values.ts` holds `decodeTimestamp`, and `utcDateFromMillis` turns the count into a UTC date string. Both run in the browser already.

The origin rule lives in `apps/pentix-web/src/logging/endpoint.ts` and reads `VITE_PENTIX_SERVER_ORIGIN`. The page logger in `logging/clientLogger.ts` is the one logger of the page. The rail's boards own their timers through `useDemoBoard`, so a board that unmounts stops playing.

Constraints: strict TypeScript, ESLint, `node --test` suites in `tests/`, and no new dependency. The `high-scores` spec gains one list value and one trailing entry position, and the change stays additive inside `/v1`.

## Goals / Non-Goals

**Goals:**

- One right panel that offers the demo boards or the high-score table.
- Exactly one panel visible at a time, with the rail's board set unaffected by the selection.
- One read of the list on each selection, with `type=human` or `type=both`, and one ranked order from the server.
- A stable row shape with the user type, and a clear loading, empty, and failure state.
- Unit coverage in `tests/pentix-web.test.mjs` for the endpoint, the decode, and the row cap, plus server coverage for the `both` list. The client suite imports `.ts` modules only, because Node strips types but not JSX.

**Non-Goals:**

- No type drop-down, no sort, no pagination, and no row detail. The `AI` checkbox is the only control.
- No score submission from the browser client. It still plays local sessions.
- No other server change, no store change, and no new dependency.
- No retry timer and no polling.

## Decisions

### One wrapper keeps both bodies mounted

`RightPanel` renders both bodies and gives the unselected one the `hidden` attribute. A `hidden` element leaves the layout, receives no pointer event, and leaves the accessibility tree, so a hidden board takes no double-click. The element stays mounted, so `useDemoBoard` and `useDemoBoardEventLog` keep their timers and their effect state.

Alternatives:

- Conditional render. It is the shorter code. It stops every demo board while the table is visible, which breaks the rail cadence and the restart gate.
- `display: none` through a class. It behaves like `hidden`, but a test cannot read the intent from an attribute, and a stray `display` rule can undo it.

### The selection lives in `Game` state, not in the reducer

`Game.tsx` holds `rightPanel` with `useState<RightPanelId>`, beside `statsOpen`. No session field depends on the selection. A reducer action would add a UI field to the game state and a test to the reducer suite for no gain.

`RightPanel` receives the selection and one `onSelect` callback. The logging call sits in `Game.tsx` beside the call, so a repeated selection of the same panel writes no record.

### The read starts on a selection and on a checkbox change

A page load with the rail selected sends no high-score request. The first selection sends one read, and each later selection sends it again, so a demo run on the server appears without a reload. A change of the `AI` checkbox starts one read too, because the requested type changed. A read in flight is not repeated by a timer.

The read asks for `type=human` while the box is off and `type=both` while it is on, so one request covers both tables. A read succeeds only when the body carries the requested `type` and every entry holds five valid positions.

The hook keeps the newest `readId`, the `state` (`idle`, `loading`, `ready`, `failed`), and the rows of the last good read. It exposes `read(showAiScores)`, and `Game.tsx` calls it when the table becomes visible or the checkbox changes, so no effect starts a read. An answer whose `readId` is not the newest changes nothing.

### The server ranks both tables in one list

`Game.tsx` holds `showAiScores` with `useState<boolean>`, so a panel switch keeps the choice and the page life owns it. `HighScoreTable` renders one checkbox with the label `AI` and passes a change to `Game.tsx`.

`type=both` answers one `scores` list in the rank order of the `high-scores` spec, so the panel renders that order and sorts nothing. Each entry carries its user type at position `4`, so an AI row takes the `AI: ` name prefix and a human row keeps its bare name. The table holds no type column, because one prefix carries that value in a narrow panel.

Alternatives:

- Two reads and a client merge. It doubles the round trips and repeats the rank rule in the browser.
- Two stacked tables. Each keeps rank `1` at its top, so two rows claim rank `1` and the panel grows twice as tall.
- A `type` drop-down. It hides one table at a time, and the request asks for a leaderboard that holds both.
- A separate type column. The panel spends a column on a value that the `AI: ` prefix already carries.

### The server answers `both` from the two loaded lists

`HighScoreService` keeps both ordered lists in memory. A `list` call with `both` SHALL order the union of the two lists with the one rank rule of `orderHighScoreEntries`, so the server ranks every row. The route passes the value through and `toCompactHighScore` adds the row type at position `4`.

Alternatives:

- A second endpoint for the combined list. Two paths then describe one table, and each needs its own document entry.
- A client merge. It needs two round trips and repeats the rank rule in the browser.
- A grouped body with `human` and `ai` keys. One caller then reads two shapes, and the rank rule moves to the client.

### The origin rule moves to one API module

`apps/pentix-web/src/api/endpoint.ts` exports `configuredServerOrigin()` and `highScoreEndpoint(origin, type)`. `logging/endpoint.ts` keeps its exports and delegates the env read to `configuredServerOrigin()`, so `clientLogEndpoint` and `configuredClientLogOrigin` behave as the `client-logging` spec states.

Alternatives: import `configuredClientLogOrigin` from the logging module. The name states a log concern, and a second caller makes that name false. Read the env twice. Two readers drift on the empty-value rule.

### The wire body becomes one all-or-nothing row list

`apps/pentix-web/src/api/highScores.ts` exports `HighScoreRow`, `decodeHighScoreList(body, type)`, `fetchHighScores(fetchImpl, endpoint)` and `visibleHighScoreRows(rows)`. `decodeHighScoreList` checks the body `type`, takes the row `type` from position `4`, and throws on a body that breaks the entry rule. The hook then marks the read failed and keeps the earlier rows. `visibleHighScoreRows` takes the leading rows of the answer. The date stays a UTC date string in state, and `formatLocalDateTime` runs at render, per the rule of `time/format.ts`.

### The dev server proxies `/v1` to the API

The server sends no CORS header, so a page on the Vite dev origin cannot read the API from another origin. `vite.config.ts` therefore gains one `server.proxy` entry that forwards `/v1` to `http://127.0.0.1:3100`. The page origin then serves the read in development. This entry touches dev configuration only.

### The panel scrolls the whole answer

`HighScoreTable` renders every row of the answer, because the server already bounds it at `1000` rows per table and `2000` rows for a `both` read. A `ResizeObserver` on the board column writes `--board-height`. The list takes that height less `5.5rem` of panel chrome. The toggle, the checkbox, the state line, and the list then end a little above the board bottom. Only the list scrolls, and the page keeps its height.

Alternatives:

- The full board height. The chrome above the list then pushed the panel past the board bottom.
- A stretched grid row with `height: 100%`. The table's content drove the row height, so the whole page scrolled instead of the list.
- A fixed `34rem` list. It left the lower column empty beside the board.

### The import refreshes a visible table

`useSessionImport` takes an `onImported` callback, and `Game.tsx` passes one that reads the list again when the high-score panel is visible. A hidden panel reads at its next selection, so the refresh never runs behind the rail.

Alternatives: a read on a timer. It costs requests and still races the import.

### The panel records go through the page logger

`useHighScores` calls `clientLogger.warn('High scores load failed', { endpoint })` on a failed read, and `Game.tsx` calls `clientLogger.debug('Right panel changed', { panel })` on a selection. It also calls `clientLogger.debug('AI scores shown', { ai })` on a checkbox change. The `logEvents.ts` table stays as it is, because it describes game state changes.

## Request flow

```mermaid
sequenceDiagram
  actor Operator
  participant Panel as RightPanel (Game.tsx)
  participant Hook as useHighScores
  participant API as api/highScores.ts
  participant Server as PentixServer

  Operator->>Panel: click "High scores" or change the "AI" box
  Panel->>Panel: setRightPanel('high-scores') or setShowAiScores(next)
  Panel->>Panel: clientLogger.debug('Right panel changed' / 'AI scores shown')
  Panel->>Hook: read(showAiScores)
  Hook->>Hook: readId += 1, state = loading
  Hook->>API: fetchHighScores(fetchImpl, endpoint)
  API->>Server: GET /v1/high-scores?type=human | both
  alt 200, the requested type, and five valid positions
    Server-->>API: { type: ..., scores: [[id, name, score, date, type], ...] }
    API-->>Hook: HighScoreRow[]
    Hook->>Hook: readId matches, state = ready, rows = answer
  else one status or one body fails
    Server-->>API: error or bad body
    API-->>Hook: throws
    Hook->>Hook: readId matches, state = failed, rows unchanged
    Hook->>Panel: clientLogger.warn('High scores load failed')
  end
  Hook-->>Panel: rows, state
  Panel->>Operator: first 10 rows of the answer or one state line
```

A late answer carries an older `readId`, so the hook drops it and the panel keeps the newer rows.

## Risks / Trade-offs

- The human table stays empty for a browser-only deployment, because the client submits no session. Mitigation: the panel says `No scores yet.`, the proposal states the limit, and the `high-scores` server spec already covers how rows enter the table.
- A hidden rail keeps twelve engines planning and ticking. Mitigation: the cadence stays as it is for the visible rail, and the boards must keep playing for the restart gate. A future change can pause the rail and reseed it.
- A cross-origin deployment needs a CORS header or a proxy. Mitigation: the dev proxy covers local work, and a same-origin deploy needs neither.
- One read per selection costs one round trip per click. Mitigation: the server answers from memory and the body stays within the table size.
- The entry grows from four positions to five, so a strict length check in an old client fails. Mitigation: every current reader indexes the first four positions, the document states the fifth, and the release ships both halves together.
- The `both` order puts an AI row above a human row of a lower score, which can surprise a visitor who expects humans first. Mitigation: the `Type` column names each row, the `AI` box is off by default, and the rank rule is the stored one.
- A row cap of ten hides deeper scores. Mitigation: the cap is one constant, and the column stays short beside the board.
- The suite cannot render a component, because Node strips types but not JSX. Mitigation: the endpoint, the decode, and the row cap live in `.ts` modules with tests, and the components and the hook stay thin over them. `npm run build:web` proves the components compile, and the operator checks the panel once in the browser. The stale-answer guard uses one `useRef` counter in the hook, so a review covers it.

## Migration plan

The change carries no migration and no store rewrite. Deploy the server and the client in one release, because the client reads position `4` and the old server sends four positions. A rollback restores both halves, and every high-score row survives. The change stays additive inside `/v1`: one new enum value and one trailing element. The document keeps `info.version` at `1.0.0`.

## Open questions

- None. A type drop-down and a row detail wait for a later change.

