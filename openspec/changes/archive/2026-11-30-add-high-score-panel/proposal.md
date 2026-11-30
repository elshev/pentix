## Why

The server serves `GET /v1/high-scores?type=human|ai`, yet the browser client never
shows those rows. A visitor sees only the demo-board rail. The best human scores
stay invisible in the store, and the page gives no reason to compare a run with
earlier runs. A single table read cannot rank a human row and an AI row together
either. A combined leaderboard would need two requests and a client merge.

## What Changes

- Extend the `type` query parameter of `GET /v1/high-scores` with the value
  `both`. That value answers one list with the rows of both tables, ranked by
  score, then date, then session id. The two current values keep their meaning.
- Add the user type to each list entry as position `4`, so one `Scores` entry
  holds `5` positions and a client can mark each row. The four current positions
  keep their order and their forms. The change is additive inside `/v1`.
- Add a two-button toggle to the right panel. The toggle offers `Demo boards`
  and `High scores`. The panel shows exactly one of the two. The default is
  `Demo boards`, so the first paint keeps today's behavior.
- Add a read-only high-score table to the right panel. It lists the answer in
  the order that the API returns. Each row shows its rank, name, score, and
  achievement date. The panel shows the first `10` rows.
- Add an `AI` checkbox to the panel, off by default. With the box off, the client
  reads `type=human`. With the box on, it reads `type=both`, and an AI row then
  carries the `AI: ` prefix in its name. Each row shows a day-only date, and the
  rank column fits four digits.
- Keep the rail mounted while the high-score panel covers it, so the demo
  boards keep auto-playing. The hidden rail takes no click, no focus, and no
  space in the layout.
- No other control, no detail view, no session statistics, and no pagination in
  this iteration. The `AI` checkbox is the only control of the panel.

Not changed: the browser client still plays local sessions and still submits no
session to the server. A human row enters the table only through the server
API, for example through the Swagger console.

## Capabilities

### New Capabilities

- `high-score-panel`: the right-panel toggle between the demo boards and the
  high-score table. It also covers the one read per selection, the `AI` checkbox
  that asks for the `both` list, and the row form. The empty state, the failure
  state, and the panel records belong to it too.

### Modified Capabilities

- `demo-boards`: the rail can be hidden by the high-score panel. A hidden rail
  keeps its sessions, its engines, and its auto-play cadence, and it takes no
  pointer or keyboard input.
- `high-scores`: the list endpoint accepts `type=both`, answers one ranked list
  for it, and marks the user type in position `4` of every entry.
- `api-reference`: the document states the three `type` values and the five
  entry positions.

## Impact

Affected code:

- `apps/pentix-server/src/api/schemas.ts`: the `both` value in the query enum,
  the fixed message, and the five-position entry schema.
- `apps/pentix-server/src/high-scores.ts`: one list for both tables, in the rank
  order of the spec.
- `apps/pentix-server/src/api/compact-views.ts`: the type in position `4`.
- `apps/pentix-server/src/api/routes.ts`: the handler passes the new value.
- `apps/pentix-web/src/api/endpoint.ts` (new): the server origin and the
  high-score endpoint.
- `apps/pentix-web/src/api/highScores.ts` (new): the list read, the compact
  entry decode, and the ten-row cap.
- `apps/pentix-web/src/games/pentix/RightPanel.tsx` (new): the toggle and the
  two panels.
- `apps/pentix-web/src/games/pentix/HighScoreTable.tsx` (new): the `AI` checkbox
  and the table body.
- `apps/pentix-web/src/games/pentix/useHighScores.ts` (new): the request state.
- `apps/pentix-web/src/games/pentix/Game.tsx`: the right panel replaces the
  bare rail.
- `apps/pentix-web/src/App.css`: the toggle, the table, and the hidden panel.
- `apps/pentix-web/src/logging/endpoint.ts`: the origin read moves to the new
  API module, so both callers share one rule.
- `tests/pentix-server.test.mjs`: the `both` read, its order, the five positions,
  and the new message.
- `tests/pentix-web.test.mjs`: the endpoint, the entry decode, and the row cap.

Affected systems: the browser client and one server read. The store, the wire
form of the other endpoints, and the schema version stay unchanged. No new
dependency enters the repository. The change is additive inside `/v1` under the
`api-versioning` rule. It adds one enum value and one trailing entry position,
and it changes no existing position or status code.

Affected teams: the browser UI owner and the server owner. The server owner
updates the endpoint and its contract tests. The browser owner updates the
panel. The API document owner confirms the new value and the five positions in
the OpenAPI document.

## Rollback plan

The change adds no stored data and no database migration. A revert of the commit restores the rail-only right panel and the four-position entry. The toggle, the table, and the fetch state live in new files plus one `Game.tsx` edit, so no other module keeps state. The one shared edit returns `configuredClientLogOrigin` to its former direct env read. The server revert restores the two `type` values and the fixed message. Ship and revert both halves together, because a five-position client cannot read a four-position entry. A revert keeps every server high-score row, so a later retry reads the same data.
