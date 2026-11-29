## Why

The game and session responses still send a full board snapshot of one object per
cell plus two JSON number arrays. A `12 × 22` board costs about `20 KB` of JSON,
while the same board fits one short string. The high-score detail and the SQLite
rows already use compact forms. The codecs that produce them live in the server,
so the browser client cannot reuse them when it connects.

No deployment serves this API yet, and the browser client plays a local session.
The repository is the baseline, so the game and session bodies can change in
place. No client has to migrate.

## What Changes

- **BREAKING**: `POST /v1/games` returns `width`, `height`, one `cells` string,
  and base64 `availablePieceIds` and `pieceIds`. The board snapshot and the
  number arrays leave the body.
- **BREAKING**: every `/v1` game-session response carries `width`, `height`, one
  `cells` string, and the same statistics, active piece, preview key, and
  cursor. The board snapshot and the number arrays leave the body.
- No API version change. The prefix stays `/v1`, `API_VERSION` stays `1`, and
  the OpenAPI document still reports `1.0.0`. The server serves one body per
  operation.
- `pentix-core` gains the compact codecs: the occupancy line, the cell bytes,
  and the piece id bytes. It encodes base64 without `Buffer`, so the browser
  client can run the same code.
- The server deletes `apps/pentix-server/src/compact-game.ts` and imports the
  codecs from `pentix-core`.
- `README.md` and `docs/foundation.md` describe the two prefixes and the codec
  module.

Out of scope: add an API version prefix or a legacy body, change the high-score
detail, change stored rows, and add view types to `pentix-core`.

## Capabilities

### New Capabilities

- `compact-game-wire`: the compact codecs in `pentix-core` and the field sets of
  the compact game and session bodies.

### Modified Capabilities

- `game-lifecycle`: `POST /v1/games` returns the compact game body.
- `game-session-start`: `POST /v1/game-sessions` returns the compact session
  body.
- `api-reference`: the document describes the compact bodies under `/v1` and
  still reports version `1.0.0`.

## Impact

- Code: `packages/pentix-core/src/compact-game.ts` (new) and `index.ts`,
  `apps/pentix-server/src/api/schemas.ts`, `api/compact-views.ts` (new),
  `api/routes.ts`, `high-score-details.ts`, and `storage/sqlite.ts`.
- Tests: core codec tests, the v1 game and session contract tests, and the
  document test. The tests that parse a `PentixGame` or a `PentixGameSession`
  body now read the compact view.
- API: the `/v1` game and session bodies change their field types. There is no
  legacy body and no version bump.
- Data: none. Stored rows keep the occupancy line, and a restore of an earlier
  data file stays valid.
- Docs: `README.md`, `docs/foundation.md`, `GLOSSARY.md`, and the delta specs.
- Order: `add-server-api-versioning` and `add-high-score-game-details` are
  complete and unarchived. Archive them first, because their spec text names the
  `/v1` prefix and the detail form.

## Rollback Plan

No stored data changes. Revert the release, and the snapshot bodies return with
the previous build. The core codecs are additive, and the previous build ignores
them.

## Affected Teams

- Core owner: the codecs and their tests.
- Server API owner: the compact schemas, the view mapper, and the document.
- Web client owner: consumes the codecs when the client connects.
- QA and documentation owner: the updated contract tests and the documents.
