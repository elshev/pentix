## Context

`apps/pentix-server/src/compact-game.ts` holds `encodeBoardLine`,
`encodePieceIds`, and the two decode helpers that the SQLite rows use. The
module imports core types from the built package, and it uses Node `Buffer` for
base64. `GET /v1/high-scores/{sessionId}` and the SQLite rows already use those
forms.

The game and session responses still send a full `BoardSnapshot`, which carries
one object per cell, and two JSON number arrays. `api/schemas.ts` declares those
shapes as `PentixGameSchema` and `PentixGameSessionSchema`.

`apps/pentix-server/src/api/version.ts` owns one prefix, `/v1`, and the app
serves one body per operation. No deployment serves this API, and the browser
client plays a local session with no HTTP call. The game and session bodies are
therefore part of the baseline that this change sets.

The browser client colours a settled cell by `pieceKey`
(`apps/pentix-web/src/engine/projection.ts`). A live board body must therefore
carry the piece id of each settled cell, not only its occupancy.

`packages/pentix-core` compiles with the `ES2023` lib and no Node types, so
`Buffer`, `btoa`, and `atob` are not available there.

## Goals / Non-Goals

**Goals:**

- One codec source that the server and the browser client both run.
- Compact game and session bodies with no board snapshot and no number arrays.
- One `/v1` body per operation, with no version change.
- Identical stored rows and an unchanged high-score detail.

**Non-Goals:**

- Add a new version prefix or a legacy body.
- Change the high-score detail body.
- Change the stored game or session columns.
- Export view types or view decoders from `pentix-core`.
- Connect the browser client to the server.

## Decisions

### Decision: The compact codecs live in `pentix-core`

`packages/pentix-core/src/compact-game.ts` exports six functions:
`encodeBoardLine`, `decodeBoardLine`, `encodeBoardCells`, `decodeBoardCells`,
`encodePieceIds`, and `decodePieceIds`. The package barrel exports all six.
`apps/pentix-server/src/compact-game.ts` is deleted, and the detail builder and
the SQLite store import from `pentix-core`.

Alternatives considered:

- Keeping the codecs in the server leaves the browser client without them, and a
  second copy would drift from the first.
- `btoa` and `atob` need a DOM lib, and `atob` returns a binary string.

### Decision: A portable base64 encoder produces the same bytes as `Buffer`

The encoder reads one byte per value, uses the standard `A–Z`, `a–z`, `0–9`,
`+`, and `/` alphabet, and pads with `=`. The decoder accepts that alphabet and
the padding, and it rejects a value that cannot decode. The outputs match the
values that `Buffer.from(ids).toString('base64')` writes today, so stored rows
and `GET /v1/high-scores/{sessionId}` keep their bytes.

### Decision: Two board encodings, each tied to its reader

The occupancy line stays for the stored rows and the high-score detail. One
`0`/`1` line is the smallest form for a reader that needs occupancy only.

The game and session bodies use `cells`: base64 with one byte per cell, `0`
for an empty cell and `pieceId + 1` for a settled cell. The browser client needs
the piece id to colour a cell, and the byte form keeps that. `width` and
`height` travel in their own fields so a reader can split the bytes.

Alternatives considered:

- One id-byte form everywhere grows each stored row by about `33` percent and
  changes an archived storage decision, for a reader that stores no colour.
- One occupancy form everywhere loses the settled colours of a live board.

### Decision: The game body carries `cells`, not `board`

The compact game body is `id`, `name`, `width`, `height`, `cells`,
`availablePieceIds`, and `pieceIds`. Both id lists are base64. The body has no
`board` field and no number array, so a reader never meets two board forms under
one name. The high-score detail keeps its `board` line, and its spec stays as it
is.

### Decision: The session body carries `cells` and the session state

The compact session body is `id`, `userId`, `gameId`, `status`, `width`,
`height`, `cells`, `statistics`, `activePiece`, `nextPieceKey`, and
`nextPieceIndex`. `statistics` keeps `pieceCounts`, because those are counts and
not a snapshot. The body carries no `board` field.

### Decision: The compact bodies replace the snapshot bodies in place

`POST /v1/games` and every `/v1` game-session operation return the compact body.
`version.ts` stays as it is, `API_VERSION` stays `1`, and the document still
reports `1.0.0`. The server serves one body per operation, and it keeps no legacy
form.

Alternatives considered:

- A new `/v2` prefix keeps the snapshot for a consumer that does not exist. It
  doubles the route table and the document for no reader.
- Adding compact fields beside the snapshot leaves the snapshot in the contract,
  which is the problem this change solves.

### Decision: Core exports codecs, and the server owns the view types

The zod schemas and the mapping functions stay in `api/schemas.ts` and a new
server module, as `HighScoreGameView` does today. The client builds its board
from `decodeBoardCells(width, height, cells)` and its piece sequence from
`decodePieceIds(pieceIds)`. A full session decoder waits for the change that
connects the client.

## Request flow

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Hono app
  participant R as Route table
  participant L as PentixGameLifecycle
  participant W as Compact view
  participant S as compact-game (core)

  C->>A: POST /v1/game-sessions/{id}/move
  A->>R: match the route
  R->>L: move(sessionId, 'right')
  L-->>R: PentixGameSession
  R->>W: toCompactSession(session)
  W->>S: encodeBoardCells + encodePieceIds
  S-->>W: cells string
  W-->>R: compact session body
  R-->>C: 200 OK
```

## Risks / Trade-offs

- A client written against the snapshot breaks. → No client calls the API today.
  The web client plays locally, and a later change connects it with the
  decoders.
- A `12 × 22` `cells` string is `352` characters, against `264` for the line. →
  The body is still about `60` times smaller than the snapshot.
- A decode of an unknown piece id could invent a cell. → The decoder rejects an
  unknown id, a wrong length, and a character outside the alphabet.
- The pending `add-server-api-versioning` and `add-high-score-game-details`
  changes are unarchived, and their spec text names `/v1` and the detail form. →
  Archive them before this change.

## Migration Plan

1. Archive `add-server-api-versioning` and `add-high-score-game-details`.
2. Ship the build. `/v1` returns the compact game and session bodies.
3. Connect the browser client to the compact decoders in a later change.
4. Roll back by reverting the build. The snapshot bodies return, and no stored
   row changed.

## Open Questions

- When does the browser client connect? A later change owns it, and that change
  uses the decoders from this one.

