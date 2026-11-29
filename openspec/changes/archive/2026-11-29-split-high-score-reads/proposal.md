## Why

`GET /v1/high-scores` repeats four property names in every row. One row costs
`118` characters, so a full table of `1000` rows costs about `118 KB`. One of
the four values is longer than its content needs. An achievement date is a
`24`-character ISO 8601 string, and its instant fits `8` characters.

`GET /v1/high-scores/{sessionId}` also returns the stored game and every action
string of up to `32` sessions. A client that shows a score and its statistics
downloads the full replay data. A client that watches a replay first needs a
score row to name one session.

## What Changes

- **BREAKING**: one entry of `GET /v1/high-scores` becomes one positional array
  of four values: the session id, the name, the score, and the achievement
  date. The session id stays a UUIDv7 string, and the date becomes base64 of
  its `6`-byte Unix millisecond value. The `type` and `scores` fields stay in
  the body.
- **BREAKING**: `GET /v1/high-scores/{sessionId}` keeps the row values, the
  session `statistics`, and `bestSessions`. It drops `game`, and each best
  session entry drops `actions`, `engineId`, `level`, and `seedColumn`. The
  body keeps `gameId`, so a client can request the replay of that game.
- Add the read-only `GET /v1/games/{gameId}/replays` operation with the
  optional `bestSessionCount` query parameter. Its body carries the stored game
  in compact form and the best finished sessions of that game. Each session
  carries every value that the detail returned until now, including `actions`.
- `pentix-core` gains two codecs for the compact date: `encodeTimestamp` and
  `decodeTimestamp`.
- No new version prefix. The path prefix stays `/v1`, and the document still
  reports `1.0.0`. No deployment serves this API, and the browser client makes
  no API call, as the earlier compact wire change established.

The high-score table size and its ranking rules stay as they are. This change
does not compact the game body or the session body. It changes no stored row and
adds no browser high-score view.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `high-scores`: The list entry becomes one compact positional array. The
  detail drops the stored game and the action strings. It keeps the row values,
  the session statistics, and the best-session score statistics.
- `session-replay`: The stored-log read moves from
  `GET /v1/high-scores/{sessionId}` to `GET /v1/games/{gameId}/replays`.
- `compact-game-wire`: The package gains the timestamp codecs, their byte
  form, and their rejection rules.
- `api-reference`: The document lists the new operation and documents the
  changed list and detail schemas.

## Impact

- Code: a new `packages/pentix-core/src/compact-values.ts` and its barrel
  export, `apps/pentix-server/src/api/compact-views.ts`,
  `apps/pentix-server/src/high-score-details.ts`,
  `apps/pentix-server/src/api/schemas.ts`, and
  `apps/pentix-server/src/api/routes.ts`.
- API: two response bodies change their shape, and one read-only operation is
  new. The prefix stays `/v1`, and there is no legacy body.
- Data: none. The `high_scores` table keeps its ISO 8601 date text, and an
  earlier data file stays valid.
- Tests: core codec tests, the high-score contract tests, the replay contract
  tests, and the OpenAPI route set check.
- Dependencies: none.
- Docs: `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.
- Order: this change needs no earlier change. It builds on the archived
  `adopt-compact-wire-forms` decision.

## Rollback Plan

No stored data changes, so a rollback loses no row. Revert the release, and the
previous list and detail bodies return with the previous build. The new route
and the two codecs disappear with the same revert. An older client reads the
previous bodies, because the high-score tables and the session logs keep their
stored forms.

## Affected Teams

- Core owner: the timestamp codecs and their tests.
- Server API owner: the compact list view, the reduced detail builder, the
  replay builder, the schemas, and the route.
- QA owner: the contract tests and the OpenAPI route set check.
- Documentation owner: the API reference, `README.md`, `docs/foundation.md`,
  and `GLOSSARY.md`.
- Browser client owner: consumes the compact list, the reduced detail, and the
  replay operation when the client connects.
