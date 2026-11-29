## 1. Core compact expansion

- [x] 1.1 Add `CompactSessionActionLog` and `expandCompactDemoSessionLog` to `packages/pentix-core/src/session-log.ts`.
- [x] 1.2 Apply the opening `level` and seed from `seedColumn` before the action strings run.
- [x] 1.3 Apply each action in order and append `T` after it, except after `H` when another code follows.
- [x] 1.4 After each action string, append `T` until the active piece changes or the session ends.
- [x] 1.5 Tick an empty action string until the piece settles.
- [x] 1.6 Reject a code outside `L`, `R`, `C`, `A`, and `H`, and take piece ids from the active piece.
- [x] 1.7 Export the helper and its type from `packages/pentix-core/src/index.ts`.
- [x] 1.8 Add core tests for `LC`, `HL`, a trailing tick run, an empty string, and equality with live demo playback.

## 2. Compact codecs

- [x] 2.1 Add `decodeBoardLine(width, height, line)` to `apps/pentix-server/src/compact-game.ts`.
- [x] 2.2 Add `decodePieceIds(value)` to `apps/pentix-server/src/compact-game.ts`.
- [x] 2.3 Reject a board line of the wrong length or with another character.
- [x] 2.4 Reject a base64 value that decodes to no piece id or to an unknown catalog id.

## 3. SQLite schema and reset

- [x] 3.1 Define `STORAGE_SCHEMA_VERSION` as `2` in `apps/pentix-server/src/storage/sqlite.ts`.
- [x] 3.2 Read `PRAGMA user_version` before the schema runs.
- [x] 3.3 Drop `games`, `game_sessions`, and `high_scores` when the version is below `2`.
- [x] 3.4 Recreate the tables with the compact columns and write `PRAGMA user_version = 2`.
- [x] 3.5 Remove the old `game_sessions` column migration and keep the user column migration.
- [x] 3.6 Keep the WAL and synchronization checks ahead of the reset.

## 4. Game rows

- [x] 4.1 Change the `games` table to `id`, `name`, `width`, `height`, `board`, `available_piece_ids`, and `piece_ids`.
- [x] 4.2 Encode the board as one `0`/`1` line and both id lists as base64 bytes on `create` and `save`.
- [x] 4.3 Decode a game row to `PentixGame` with occupancy cells and the stored id lists.
- [x] 4.4 Throw a `StorageError` that names the game on an invalid board line or id value.

## 5. Session rows

- [x] 5.1 Change the `game_sessions` table to `id`, `user_id`, `game_id`, `level`, `seed_column`, and `actions`.
- [x] 5.2 Write the per-piece action strings as one `|`-separated value.
- [x] 5.3 Drop every `T` code when the log carries `level` or `seedColumn`, and keep every code otherwise.
- [x] 5.4 Load each session with a join on its game row and decode that game.
- [x] 5.5 Map a human action segment to the game piece id at the same index.
- [x] 5.6 Expand a demo action list through `expandCompactDemoSessionLog`.
- [x] 5.7 Throw a `StorageError` that names the session on a missing game, an invalid code, or more action segments than game piece ids.

## 6. Tests

- [x] 6.1 Round-trip a game and a demo session through SQLite and compare the returned values.
- [x] 6.2 Assert the raw `board` field holds `width * height` characters and the raw `actions` field holds no `T`, quote, or brace.
- [x] 6.3 Assert `PRAGMA user_version` reports `2` after the open.
- [x] 6.4 Open a version `1` file with users, a game, a session, and a high-score row. Assert that users remain and the other collections are empty.
- [x] 6.5 Assert a second open keeps version `2` rows, and a new file starts empty.
- [x] 6.6 Compare a reloaded demo log and session with the live playback log and session.
- [x] 6.7 Assert a human log keeps its `T` codes after a round trip.
- [x] 6.8 Assert a missing game row and an invalid action answer a `StorageError`.
- [x] 6.9 Update the earlier migration tests for the destructive reset.
- [x] 6.10 Assert the high-score table stays empty after the reset and the backfill finds no session.

## 7. Documentation

- [x] 7.1 Update the storage and high-score sections of `README.md` with the compact rows and the reset warning.
- [x] 7.2 Update `docs/foundation.md` with the schema version, the game and session columns, and the expansion helper.
- [x] 7.3 Add the `Compact game row` and `Compact session row` terms to `GLOSSARY.md`.
- [x] 7.4 Run the STE linter on the changed specs and documents.

## 8. Validation

- [x] 8.1 Run `npm run build:core`, `npm run build:server`, and `npm run lint`.
- [x] 8.2 Run `npm test` and record that the core, server, and web suites pass.
- [x] 8.3 Run `openspec validate compact-game-session-storage --type change`.
