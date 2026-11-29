## Context

The SQLite store keeps `games.board` as a JSON `BoardSnapshot`, with one object
per cell. It keeps `games.available_piece_ids` and `games.piece_ids` as JSON
number arrays, and `game_sessions.pieces` as JSON objects of `pieceId` and
`actions`. A demo board is about `20 KB`. An AI log repeats a piece id per entry
and writes one `T` after each action.

The server already has compact codecs for the high-score detail in
`apps/pentix-server/src/compact-game.ts`: `encodeBoardLine` writes one row-major
`0`/`1` line, and `encodePieceIds` writes one base64 byte per id. The detail
response uses per-piece action strings and drops `T` for AI rows. The SQLite
store does not use either form yet.

`PentixGameLifecycle.load` reads every `SessionActionLog`, finds its game, and
replays the log through `replayPentixGameSession`. The repository contract
returns the full domain shapes, and both SQLite and in-memory stores implement
it. The SQLite schema currently adds missing columns in place, and it has no
schema version marker.

The user accepted the loss of existing game and session data for this change.

## Goals / Non-Goals

**Goals:**

- Store a game and a session in the smallest practical form.
- Use one set of rules for the store and the high-score detail: a board line,
  base64 piece ids, per-piece action strings, and no AI ticks.
- Keep the repository contract and the HTTP API unchanged.
- Rebuild the exact state that live play reached from the compact rows.
- Replace the old game, session, and high-score rows on the first open by this
  version.

**Non-Goals:**

- Migrate an older game, session, or high-score row.
- Change the in-memory store, which holds objects and has no serialized size.
- Re-encode user ids or high-score ids as binary values.
- Change the API, the demo-run snapshot, or the high-score table.
- Keep a `pieceKey` per stored board cell.

## Decisions

### Decision: A schema version resets the game, session, and high-score rows

The store reads `PRAGMA user_version` before it creates anything. A version below
`2` drops `games`, `game_sessions`, and `high_scores`, then creates the new
schema, then writes version `2`. A new file starts at version `0`, so it drops
nothing. User rows stay, and the existing user column migration still runs.

Alternatives considered:

- Migrating every row needs a decoder for the old JSON and rewrites the whole
  file, which the requested data loss makes pointless.
- New `games_v2` tables leave the old rows and their file size in place.
- Keeping `high_scores` leaves rows that point at deleted sessions, so each
  detail read would answer `404`.

### Decision: The game row stores occupancy, not a cell snapshot

The `games` table holds `width` and `height` as integers, `board` as the
row-major `0`/`1` line, and `available_piece_ids` and `piece_ids` as base64
strings with one byte per id. It drops the JSON board, the JSON number arrays,
and `pieceKey`.

The server creates every game with an empty board, so no stored color is lost in
practice. The board line keeps every occupied cell that a replay needs. A custom
game that carries a colored start board would load with occupancy only. The
design accepts that limit and records it in the storage spec.

### Decision: A session row stores per-piece action strings in one field

The `game_sessions.actions` column holds the per-piece action strings joined by
`|`. The separator is safe because the action alphabet is `T`, `L`, `R`, `C`,
`A`, and `H`. An empty piece action string stays an empty segment, so the split
preserves the piece count.

The store treats a log as a demo log when the row has `level` or `seedColumn`.
Every demo log carries both fields, and a human log carries neither. A demo row
drops every `T` code before it writes the string. A human row keeps every
recorded code. A JSON array of strings would add two quotes and a comma per
piece, so the joined line is smaller.

The log holds one entry per played piece. Two pieces in a row with the same id
keep separate entries, so entry index `i` belongs to game piece id `i` for both
kinds of log.

The row does not store piece ids. The game row already holds the sequence, and
the loader attaches `pieceIds[i]` to action string `i`. A session row whose
action count exceeds the game sequence fails with a `StorageError`.

### Decision: The loader expands a compact demo log before replay

The loader joins each session to its game and decodes the game once. A human row
maps its action segments to `game.pieceIds` directly. A demo row goes through a
new core helper, `expandCompactDemoSessionLog`, which returns a full
`SessionActionLog` with `T` codes, so `replayPentixGameSession` keeps its single
replay path.

The helper mirrors the demo playback slots:

1. Open the session at `level` and seed it from `seedColumn`.
2. Apply one action code from the piece string.
3. Apply one tick and append `T`. A code that settles the piece takes no tick,
   because the next piece starts at once. `H` with another code left takes no
   tick either, because demo playback keeps the action slot for the post-drop
   side-step.
4. After the string ends, apply ticks and append `T` until the active piece
   changes or the session ends.
5. Record the piece id from the active piece, then continue with the next
   string.

This produces the same `action`, then `tick` order that `advanceDemoPlayback`
records. A string with no code ticks until the piece settles. The round-trip
test compares the rebuilt log and the replayed session with live playback.

### Decision: The repository contract keeps the domain shapes

`GameRepository` still returns `PentixGame`, and `GameSessionRepository` still
returns `SessionActionLog`. Only the SQLite implementation encodes and decodes.
The in-memory store keeps objects, so it needs no change and no expansion.

Alternatives considered:

- Returning a compact log type from the repository would change every caller
  and both implementations.
- Moving the compact form into `pentix-core` would tie the domain to a storage
  detail.

### Decision: Only occupancy and domain ids are stored

The reset drops old rows instead of rewriting them. User ids stay as text,
because user rows survive and a mixed text and binary id format would add
conversion at every foreign key. The high-score table keeps its current columns,
because it already stores scalars only.

Further savings considered and rejected:

- UUID columns as 16-byte blobs need a user migration, which this change does
  not allow.
- Packing `level` and `seed_column` into one integer saves a few bytes and hides
  two named values.
- Compressing each text field would move the gain to a codec and make a raw row
  unreadable.

## Load flow

```mermaid
sequenceDiagram
  participant S as createSqliteStorage
  participant D as SQLite file
  participant R as Session repository
  participant C as Core helper
  participant L as PentixGameLifecycle

  S->>D: PRAGMA user_version
  alt version below 2
    S->>D: drop games, game_sessions, high_scores
  end
  S->>D: create schema and set user_version 2
  L->>R: load()
  R->>D: select sessions joined with games
  D-->>R: action line and compact game columns
  alt demo row
    R->>C: expandCompactDemoSessionLog(compact, game)
    C-->>R: full log with T codes
  else human row
    R->>R: map action segments to game piece ids
  end
  R-->>L: SessionActionLog list
  L->>L: replayPentixGameSession per log
```

## Risks / Trade-offs

- An expansion rule that differs from live playback changes a rebuilt session.
  → A round-trip test compares the stored row, the expanded log, and the live
  playback result for a demo game.
- The reset destroys history on first open. → The release notes and
  `docs/foundation.md` state the backup step, and the version check runs once.
- A stored board loses `pieceKey`. → The server creates empty boards, and the
  storage spec states that a reload keeps occupancy only.
- A demo log without `level` and `seedColumn` would store its `T` codes as a
  human log. → Every demo path writes both fields, and a test covers both kinds.
- An old build cannot read a version `2` file. → The rollback restores the
  backup, not the old schema.
- A session row can reference a missing game. → The join returns no game and the
  loader throws a `StorageError` that names the session.
- A separator collision could split one action string. → The action alphabet
  rejects `|`, and the decoder rejects any code outside the alphabet.

## Migration Plan

1. Take a backup of the data file with `npm run backup:server` or a file copy.
2. Deploy the new build. The first open drops the old game, session, and
   high-score rows and creates the version `2` schema.
3. Make sure users load, the high-score table is empty, and a fresh demo run
   writes compact rows.
4. Roll back by stopping the server, restoring the backup, and running the
   previous build.
5. Update `README.md`, `docs/foundation.md`, and `GLOSSARY.md` in the same
   release.

## Open Questions

- None. The reset, the column shapes, the AI rule, and the rollback path are
  fixed.
