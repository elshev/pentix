## Why

The browser client plays a local session and stores nothing on `PentixServer`. The
human high-score table therefore stays empty for a browser-only deployment. A
player can finish ten games and never see one row. The client already holds the
whole game as an action log, so one finished game can reach the table with one
request.

## What Changes

- Add `POST /v1/session-imports` to `PentixServer`. The body carries a user name,
  an opening level, the game's piece ids, and one action log per played piece.
- The server SHALL replay the actions through the shared engine and derive the
  final board and statistics. It SHALL NOT trust a client board, score, or
  statistic.
- The server SHALL store the imported game and its session log, retain them in
  memory, and submit the derived score to the human high-score table. The
  response SHALL carry the new session id, the score, the cleared line count,
  and the locked piece count.
- An import SHALL answer `400` for a body outside the rules, and `409` for a
  session that is not finished. A repeated request SHALL create a second row,
  because one client request accompanies one finished game.
- The browser client SHALL send one import when a player game reaches
  `game-over`. It SHALL send no import for an attract demo or a demo board. A
  failed import SHALL write one warning and SHALL NOT stop the page.
- The client SHALL keep the local game. The import adds a server copy of the
  same play, so the table shows the run without a reload of the client engine.

Not changed: the client still creates no server session before `game-over`, and
it sends no per-action request. A live server session path stays out of scope.

## Capabilities

### New Capabilities

- `session-import`: the import endpoint, its payload rules, the replay check,
  the stored game and session, the score submission, and the one client request
  at game over.

### Modified Capabilities

- `api-versioning`: the versioned endpoint list gains `POST /v1/session-imports`.
- `api-reference`: the document and the Swagger console list the import
  operation with its request and response schemas.
- `session-replay`: an imported human session log carries its opening `level`,
  while a live human log still omits it.

## Impact

Affected code:

- `apps/pentix-server/src/api/schemas.ts`: the import body and response schemas.
- `apps/pentix-server/src/api/routes.ts`: the new route and handler.
- `apps/pentix-server/src/session-imports.ts` (new): the replay, the storage
  writes, and the score submission.
- `apps/pentix-server/src/server.ts`: the lifecycle seam that an import uses to
  find or create the human user and to retain the imported session.
- `apps/pentix-web/src/api/sessionImport.ts` (new): the one import request.
- `apps/pentix-web/src/engine/sessionImport.ts` (new): the body of a finished
  local game.
- `apps/pentix-web/src/games/pentix/useSessionImport.ts` (new): the one call at
  `game-over`.
- `apps/pentix-web/src/games/pentix/Game.tsx`: the hook call.
- `tests/pentix-server.test.mjs` and `tests/pentix-web.test.mjs`: the endpoint
  rules, the replay, the stored row, and the request body.

Affected systems: one new server endpoint, one store write path, and one client
request. The store schema, the wire form of every current endpoint, and the
`/v1` version stay as they are. A new endpoint is additive inside `/v1` under the
`api-versioning` rule. No new dependency enters the repository.

Affected teams: the server owner, the browser owner, and the API document owner.
The server owner owns the replay rule and its contract tests. The browser owner
owns the request and its failure path. The document owner reviews the operation
in `/openapi.json` and `/docs`.

## Rollback plan

The change adds one endpoint and one client request, and it stores rows in the
existing game, session, high-score, and user tables. No schema migration runs. A
revert removes the route and the client call, and the stored rows stay readable
by the current build. Rows that an import created are ordinary finished human
sessions, so a later read of the table needs no cleanup. A revert of the server
alone leaves a client request that answers `404`, and the client already treats
any failure as one warning.
