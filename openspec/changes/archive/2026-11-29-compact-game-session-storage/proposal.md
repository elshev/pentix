## Why

The SQLite store still writes the pre-detail shapes. Each game board is a JSON
snapshot of every cell. Each piece sequence is a JSON number array. Each session
is a JSON list of `{ pieceId, actions }` objects. A demo board costs about
`20 KB` of JSON, and every AI log repeats both a piece id and every `T`.
The detail endpoint already uses a compact form. The store should use the same
form, so the data file and every write stay small.

## What Changes

- **BREAKING**: The SQLite schema moves to version `2`. On the first open of an
  older file, the store deletes the `games`, `game_sessions`, and `high_scores`
  rows and recreates those tables in the new shape. User rows survive. No game,
  session, or high-score row is migrated.
- Store a game board as one row-major `0`/`1` line plus its `width` and
  `height`. Store `available_piece_ids` and `piece_ids` as base64 strings with
  one byte per id. Drop the JSON board snapshot, the JSON number arrays, and the
  per-cell `pieceKey`.
- Store a session as one `actions` field: the per-piece action strings joined by
  `|`. An AI row drops every `T` code, and a human row keeps every recorded `T`.
  The field replaces the JSON list of `{ pieceId, actions }` objects.
- Load a session by joining its game, so the stored piece bytes supply each
  piece id. Expand an AI action line back into the full tick log through one
  shared core helper before replay.
- Clear the high-score table during the reset. Backfill then finds no old
  session and leaves the table empty.
- Reuse the detail codecs and add their decode sides in
  `apps/pentix-server/src/compact-game.ts`.
- Record the storage rules in the storage specs, `README.md`,
  `docs/foundation.md`, and `GLOSSARY.md`.
- Keep the in-memory store unchanged. It holds domain objects and has no
  serialized size.

Other savings considered and left out:

- UUID columns as 16-byte blobs. User rows must survive the reset, so this
  would need a user migration and a mixed key format.
- Packing `level` and `seed_column` into one integer. The saving is a few bytes
  per session and the columns would lose their meaning.
- The `high_scores` table already holds scalars only.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `storage-repositories`: The SQLite game and session columns change to the
  compact forms. A schema version reset replaces the in-place migration for
  game, session, and high-score data.
- `demo-session-storage`: A stored demo log keeps its opening fields and its
  actions without `T`, and the store rebuilds the full tick log on load.
- `session-replay`: A compact demo action line expands to the same action log
  that live playback recorded, so replay reaches the same state.

## Impact

- `apps/pentix-server/src/storage/sqlite.ts`: new schema, version reset, compact
  encode and decode, and the session-game join.
- `apps/pentix-server/src/compact-game.ts`: decode functions for the board line
  and the base64 piece bytes.
- `packages/pentix-core/src/session-log.ts`: one helper that expands a compact
  demo action list into a full `SessionActionLog`.
- `packages/pentix-core/src/index.ts`: export the new helper and type.
- `apps/pentix-server/src/storage/entities.ts` and `repositories.ts`: no new
  method. The repository contract keeps `SessionActionLog`.
- API: no change. The detail endpoint already returns the compact form.
- Tests: storage round trips, the reset, raw column shapes, AI tick removal,
  human tick retention, compact log expansion, and the existing server and core
  suites.
- Documentation: `README.md`, `docs/foundation.md`, `GLOSSARY.md`, and the three
  spec deltas.
- Data: an older data file loses its games, sessions, and high-score rows on
  the first open by this version. A backup is the rollback path.

## Rollback Plan

Restore the data file from the backup taken before the upgrade and run the
previous build. The previous build cannot read a version `2` file, because the
game and session columns changed. The reset is one way and loses the deleted
game, session, and high-score rows.

## Affected Teams

- Server storage owner: schema, reset, compact codecs, and the session join.
- Core owner: the compact demo log expansion helper.
- QA owner: storage round-trip tests, reset tests, and replay equality tests.
- Operations and documentation owner: backup guidance and the storage notes in
  `README.md` and `docs/foundation.md`.
