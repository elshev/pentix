## Context

`HighScoreService` keeps the best `1000` finished sessions of each user type in
memory. `HighScoreService.list` maps each stored row to `HighScoreView`, which
carries `sessionId`, `name`, `score`, and `achievedAt`. The list route returns
`{ type, scores }` and each entry holds four named fields.

`buildHighScoreDetail` in `apps/pentix-server/src/high-score-details.ts` reads
the high-score row, the replayed session, the source `SessionActionLog`, and the
stored `PentixGame` from `PentixGameLifecycle`. It returns the row values, the
session `statistics`, the compact `game`, and `bestSessions` with per-piece
`actions`.

`pentix-core` exports `encodeBoardLine`, `decodeBoardLine`, `encodeBoardCells`,
`decodeBoardCells`, `encodePieceIds`, and `decodePieceIds` from
`packages/pentix-core/src/compact-game.ts`. The base64 helpers in that module
are private functions. The package compiles with no Node type, so it cannot use
`Buffer`.

The API routes build their paths from `versionedPath` and their bodies from zod
schemas in `apps/pentix-server/src/api/schemas.ts`. The browser client in
`apps/pentix-web` makes no HTTP call.

No deployment serves this API. The archived `adopt-compact-wire-forms` change
already replaced the `/v1` game and session bodies in place, and the archived
`add-high-score-game-details` change added the detail read.

## Goals / Non-Goals

**Goals:**

- One high-score list row costs about `62` characters instead of `118`.
- One position in a compact row costs no property name.
- The detail read answers the score and the statistics of one row and of its
  best sessions only.
- One read-only operation returns the game and the action logs that a client
  replays or watches.
- One codec pair for the compact date, usable by the browser client.
- No stored row change and no migration.

**Non-Goals:**

- A new version prefix, a legacy body, or a content encoding.
- A change to the high-score table size, the ranking rules, or the `/v1` game
  and session bodies.
- A browser high-score view.
- A compact form of `name`, which is free text.
- A push or streaming replay. The client replays from the action list.

## Decisions

### Decision: One list entry is one positional array

One list entry becomes one array of four positions:

```json
[ "018f0f3a-4a3f-7000-8000-000000000000", "Ada", 1200, "AaImv0kA" ]
```

The order is the session id, the name, the score, and the achievement date. The
`{ type, scores }` envelope stays, because it carries the table identity and
keeps the body extensible.

Measured on one row of the current table: `118` characters for the object and
`62` characters for the array, with the same values. A full table drops from
about `118 KB` to about `62 KB`.

Alternatives considered:

- Short property names (`s`, `n`, `p`, `d`) cost about `20` characters per row
  and keep a self-describing body. The saving is smaller, and a short name is a
  second vocabulary for the same value.
- A columnar body of four arrays (all ids, all names, all scores, all dates)
  saves the array brackets per row. It splits one row across four places, and a
  client cannot read one row alone.
- A base64 record with fixed-width fields removes the separators. A name has no
  fixed width, so the body then needs a names array and an offset table.

### Decision: The compact value is the achievement date

A session id stays a UUIDv7 string. The client uses that string in the detail
path. A second byte form would give one value two shapes and one decoder on
every reader. Base64 would save `12` characters per row, which is about
`12 KB` per table.

An achievement date is an instant, so a `6`-byte big-endian unsigned value
holds its Unix millisecond count. Base64 turns that into `8` characters
instead of `24`. Six bytes hold every value below `281474976710655`, which
reaches the year `10889`, and a JavaScript number holds that count exactly. The
score is already an integer, and the name is free text, so both keep their
JSON form.

Alternatives considered:

- Base64 of the `16` UUID bytes is `24` characters, and base64url without
  padding is `22`. Both make a client decode the id before it calls the detail
  route, which takes the text form.
- An `8`-byte millisecond value is simpler to write, and its base64 is `12`
  characters. Four of those bytes never carry a bit.
- Unix seconds in `4` bytes are `8` characters as well, and they lose the
  millisecond value that `achievedAt` holds today.
- A compact ISO form such as `20261129100000` is `14` characters, and it still
  needs a parse rule.

### Decision: The two codecs live in a new `compact-values.ts`

`packages/pentix-core/src/compact-values.ts` exports `encodeTimestamp` and
`decodeTimestamp`, and `index.ts` exports both. `compact-game.ts` keeps the
board and the piece-sequence forms.

The base64 helpers of `compact-game.ts` are private, so the new module carries
its own copy of the small encoder and decoder. The alternative is to export the
helpers from `compact-game.ts`, which then places a date codec behind a module
that names a board and a piece sequence.

### Decision: Only the list is compact

The list answers up to `1000` rows, so its per-row cost decides the body size.
The detail answers one row and at most `32` sessions, and a reader inspects
those values, so it keeps named fields and ISO 8601 dates. This matches the
existing split between the `0`/`1` board line for stored readers and the `cells`
value for live bodies.

### Decision: The detail keeps the statistics and drops the replay inputs

`GET /v1/high-scores/{sessionId}` returns `sessionId`, `name`, `score`,
`achievedAt`, `type`, `gameId`, `statistics`, and `bestSessions`. It drops
`game`. Each best-session entry carries `sessionId`, `userId`, `name`, `type`,
`score`, `clearedLines`, `blocks`, and `achievedAt`. Entries drop `actions`,
`engineId`, `level`, and `seedColumn`.

`gameId` stays, because it is the argument of the replay read. A client reaches
the game and the action logs in one further request.

Alternatives considered:

- Keeping `game` in the detail leaves the split undone, and a table view still
  downloads a board line and a piece sequence per row.
- A `replayUrl` string in the detail body ties the body to the path prefix and
  hides the argument from the OpenAPI document.
- Dropping `gameId` forces the client to read the replay by session id, which
  would make the replay route session-shaped instead of game-shaped.

### Decision: The replay route names the game resource

The route is `GET /v1/games/{gameId}/replays`. A replay needs the stored game
and the finished sessions of that game, so the game is the resource that the
call names. The operation changes no state, and the `Games` tag groups it with
the game routes, because the resource is a stored game.

Alternatives considered:

- `GET /v1/high-scores/{sessionId}/replay` needs a stored row, so it cannot
  serve a game whose best rows left the `1000`-row table.
- `GET /v1/games/{gameId}/sessions` names every session, and the response
  carries finished sessions only.
- `GET /v1/replays/{gameId}` adds a top-level resource with one child shape,
  and it hides the parent game.

### Decision: The replay reuses the best-session rules

The replay read orders the finished sessions of the game by `score` descending,
then the achievement date ascending, then the session id ascending. It takes
the date from the high-score row when one exists, and from the UUIDv7 timestamp
of the session id otherwise. It caps the list at `bestSessionCount`, which
defaults to `9` and accepts `1` to `32`. The name, the default, and the bounds
match the detail read, so one term names one value.

A session that the lifecycle holds without a log cannot produce actions, so the
read skips it.

### Decision: The best-session reads share one module

`apps/pentix-server/src/best-sessions.ts` owns `DEFAULT_BEST_SESSION_COUNT`,
`MAX_BEST_SESSION_COUNT`, and `rankGameSessions`, which returns the capped,
ordered sessions of one game. It also holds the two entry mappers: the
statistics entry and the replay entry. `high-score-details.ts` and the new
`game-replays.ts` both read that one ranking, so the detail and the replay
cannot disagree.

### Decision: The change ships under `/v1`

The prefix stays `/v1`, `API_VERSION` stays `1`, and the document still reports
`1.0.0`. No deployment serves this API, the browser client makes no HTTP call,
and the archived compact wire change set the same baseline. The server keeps
one body per operation and no legacy list or detail body.

The `api-versioning` spec states that a breaking change ships under a new major
prefix. That requirement covers a published version, and `/v1` is not
published. The change records the deviation here. Follow-up work in
`api-versioning` states the unpublished baseline rule.

### Decision: A missing game or an absent log answers per case

A game id outside the lifecycle answers `404 Not Found` with
`PentixGame {gameId} was not found.`, which is the message that the session
start answers today. A game id that is not a UUIDv7 value answers `400 Bad
Request`. A count outside `1` to `32` answers `400` with the count message that
the detail already uses. A stored game with no finished session answers `200`
with an empty `bestSessions` array, because the game exists.

## Request flow

```mermaid
sequenceDiagram
  participant C as Client
  participant R as Replay route
  participant B as game-replays
  participant S as best-sessions
  participant L as PentixGameLifecycle
  participant H as HighScoreService

  C->>R: GET /v1/games/{gameId}/replays?bestSessionCount=9
  R->>L: getGame(gameId)
  L-->>R: PentixGame or undefined
  R->>B: buildGameReplay(lifecycle, highScores, gameId, count)
  B->>S: rankGameSessions(lifecycle, highScores, gameId, count)
  S->>L: listGameSessions(gameId)
  L-->>S: sessions with log and user
  S->>H: find(sessionId) for each session
  H-->>S: row date or undefined
  S-->>B: capped, ordered sessions
  B-->>R: game and bestSessions
  R-->>C: 200 OK
```

## Risks / Trade-offs

- A client that reads a named row stops working. → No client calls the API, and
  the browser client makes no request. The schemas and the tests state the new
  position order.
- A positional array hides the field names in the OpenAPI document. → The
  schema carries a description of the four positions, and the document lists
  them in order. A generated client sees a four-element array.
- A six-byte timestamp ends in the year `10889`, and a value before `1970`
  cannot be encoded. → The server stamps `achievedAt` from its clock at
  submission, so every stored value is in range. The encoder rejects the rest.
- Two date forms exist under one API: a compact value in the list and ISO 8601
  in the detail and the replay. → Each form sits with its reader, as the board
  line and the `cells` value already do. The docs state both.
- The replay response can stay large, because one session carries one action
  string per piece. → The `bestSessionCount` cap of `32` bounds the count, and
  the response carries one game. A later change can join the action strings
  into the `|` form that the stored row already uses.
- The detail no longer answers the board line that a replay needs. → The
  `gameId` field and the replay route replace it with one request.
- A high-score row whose session left the lifecycle has no replay. → The row
  still expands to its statistics, and the replay read lists the sessions that
  the lifecycle holds.
- The in-place `/v1` change contradicts the published-version rule of
  `api-versioning`. → The design records the reason, and a follow-up change
  states the unpublished baseline rule in that spec.
- The order of `actions` depends on a log that follows `game.pieceIds`. → The
  server writes every log from piece index `0`, and the contract test asserts
  the alignment.

## Migration Plan

1. Add the two codecs and their tests in `pentix-core`.
2. Add `best-sessions.ts` and `game-replays.ts`, and reduce
   `high-score-details.ts` to the statistics view.
3. Add the compact list view, the new schemas, and the replay route.
4. Add the contract tests and the OpenAPI route set check in the same release.
5. Update `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.
6. Deploy. No data migration runs, and an earlier data file works as it is.
7. Roll back by reverting the release. The previous bodies return, and no
   stored row changes.

## Open Questions

- None. This design fixes the position order, the byte widths, the route, the
  tag, and the error answers above.

