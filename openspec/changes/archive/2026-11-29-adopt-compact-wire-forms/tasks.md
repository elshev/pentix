## 1. Prerequisites

- [x] 1.1 Archive `add-server-api-versioning`, because its spec text names the `/v1` prefix.
- [x] 1.2 Archive `add-high-score-game-details`, because its spec text owns the detail body.

## 2. Core compact codecs

- [x] 2.1 Create `packages/pentix-core/src/compact-game.ts` and move `encodeBoardLine` and `decodeBoardLine` into it.
- [x] 2.2 Add `encodeBoardCells` and `decodeBoardCells` with byte `0` empty and byte `pieceId + 1` settled.
- [x] 2.3 Add `encodePieceIds` and `decodePieceIds` over a portable base64 encoder and decoder that need no `Buffer`.
- [x] 2.4 Export the six functions from the `packages/pentix-core/src/index.ts` barrel.
- [x] 2.5 Point `high-score-details.ts` and `storage/sqlite.ts` at the core codecs, then delete `apps/pentix-server/src/compact-game.ts`.
- [x] 2.6 Add core tests for the three round trips, the base64 value an earlier build wrote, and every rejection case.

## 3. Compact bodies

- [x] 3.1 Add the `CompactPentixGame` and `CompactPentixGameSession` view types and zod schemas to `api/schemas.ts`.
- [x] 3.2 Add `api/compact-views.ts` with `toCompactGame` and `toCompactSession`, built on the core codecs.
- [x] 3.3 Point `PentixGameSchema`, `PentixGameSessionSchema`, and their routes at the compact bodies, with no version change.

## 4. Tests

- [x] 4.1 Update the existing game contract test for the compact fields and the decoded id lists.
- [x] 4.2 Update the existing session contract test for the compact fields, a settled cell key, and one move.
- [x] 4.3 Update every test that reads `board.rows` or a JSON number array from a game or session body.
- [x] 4.4 Extend the document test with `info.version` `1.0.0` and the compact body schemas.
- [x] 4.5 Keep the web suite green, because the client reads no API body.

## 5. Documentation and validation

- [x] 5.1 Update `README.md` with the compact bodies and the codecs in `pentix-core`.
- [x] 5.2 Update `docs/foundation.md` with the codec module and the two board encodings.
- [x] 5.3 Add the `Cell value` term to `GLOSSARY.md`.
- [x] 5.4 Run the STE linter on the changed specs and documents.
- [x] 5.5 Run `npm run build:core`, `npm run build:server`, and `npm run lint`.
- [x] 5.6 Run `npm test` and record that the core, server, and web suites pass.
- [x] 5.7 Run `openspec validate adopt-compact-wire-forms --type change`.
