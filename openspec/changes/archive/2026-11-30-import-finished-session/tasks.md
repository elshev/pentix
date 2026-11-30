## 1. Server import service

- [x] 1.1 Create `apps/pentix-server/src/session-imports.ts` with
  `importFinishedSession(...)`. Build an empty game at the stored board size from
  the body `pieceIds`.
- [x] 1.2 Replay the body actions through `replayPentixGameSession` at
  `openingLevel`, and take the board, statistics, and status from that replay.
- [x] 1.3 Refuse a replay whose status is not `game-over` with `409` and the
  message `Imported session did not reach game over.`
- [x] 1.4 Find a human user by name without a case difference, or create that
  user. Expose the seam in `PentixGameLifecycle`.
- [x] 1.5 Store the game row and the session log row, submit the score after the
  log write, and then call `retainSession`. Answer with `sessionId`, `score`,
  `clearedLines`, and `blocks`.

## 2. API surface

- [x] 2.1 Add the import body schema to `apps/pentix-server/src/api/schemas.ts`.
  Bound `name` to `1` to `40` characters, `openingLevel` to `1` to `10`,
  `pieceIds` and `pieces` to `1` to `400` entries, and `actions` to `1` to `200`
  characters of `T`, `L`, `R`, `C`, `A`, or `H`. Refuse an unknown key.
- [x] 2.2 Add the response schema: `sessionId` as a UUIDv7 string, `score`,
  `clearedLines`, and `blocks` as integers.
- [x] 2.3 Add `POST /v1/session-imports` to
  `apps/pentix-server/src/api/routes.ts` with tag `Sessions`, and document the
  `201`, `400`, and `409` responses.
- [x] 2.4 Register the route in the route table, so the document test and the
  route comparison see it.

## 3. Client action log

- [x] 3.1 Record one code per applied player operation in
  `apps/pentix-web/src/engine/gameReducer.ts`: `L`, `R`, `C`, `A`, `H`, or `T`.
  Add no entry for a blocked operation.
- [x] 3.2 Group the codes by piece in spawn order, and keep the piece ids and
  the opening level beside them.
- [x] 3.3 Reset the log on `start`, `restart`, and a level restart, and keep it
  empty for an attract demo and every demo board.

## 4. Client import request

- [x] 4.1 Add `sessionImportEndpoint(origin)` and `SESSION_IMPORT_PATH` to
  `apps/pentix-web/src/api/endpoint.ts`.
- [x] 4.2 Create `apps/pentix-web/src/api/sessionImport.ts` with the body
  builder and one `POST` call that answers the parsed `201` body.
- [x] 4.3 Create `apps/pentix-web/src/games/pentix/useSessionImport.ts`. Send
  once per player session id at `game-over`, use `keepalive`, and write one
  `warn` record `Session import failed` with the endpoint on failure.
- [x] 4.4 Call the hook from `apps/pentix-web/src/games/pentix/Game.tsx`.

## 5. Tests

- [x] 5.1 Cover one valid import: `201`, a UUIDv7 `sessionId`, and the derived
  score in `GET /v1/high-scores?type=human` and `type=both`.
- [x] 5.2 Cover a repeated import: a second `201` with a different session id,
  and two stored sessions.
- [x] 5.3 Cover a bad action code, an unknown body key, and a level outside the
  range: each answers `400` and stores nothing.
- [x] 5.4 Cover an unfinished replay: `409` with the fixed message and no stored
  row.
- [x] 5.5 Cover a session repository failure: `500` and no high-score row.
- [x] 5.6 Cover the reducer log in `tests/pentix-web.test.mjs`: recorded moves
  in order, a blocked move, a restart, and no demo entry.
- [x] 5.7 Cover the body builder and `sessionImportEndpoint` for a named and an
  empty origin.
- [x] 5.8 Cover the document: the import operation carries the `Sessions` tag,
  the body fields, and the three response schemas.

## 6. Documentation and validation

- [x] 6.1 Describe the import in `README.md`: the client request, the endpoint,
  and the table effect. Remove the "no session write" limit from the list of
  unimplemented work.
- [x] 6.2 Add the `Session import` term to `GLOSSARY.md`.
- [x] 6.3 Run `npm run build`, `npm test`, and `npm run lint`.
- [x] 6.4 Play one browser game to `game-over`, then read
  `GET /v1/high-scores?type=human` and confirm the row.
