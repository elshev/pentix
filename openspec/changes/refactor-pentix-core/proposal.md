## Why

`pentix-core` grew feature by feature and now repeats the same code in several modules. Two identical base64 codecs, two identical piece-lookup helpers, three action dispatch switches, and six trim validators carry one rule each. Every new action code or validation rule must be written in every copy, and one copy can drift from another without a failing test.

## What Changes

- Extract one base64 codec module and use it from `compact-game.ts` and `compact-values.ts`.
- Extract one session action module that owns the action alphabet. `session-log.ts` and `demo-actions.ts` import it, so the circular import between them ends.
- Add one action dispatcher that maps a session action code to a `GameSessionEngine` call. Replay, compact-log expansion, and demo playback call it instead of three private switches.
- Merge the duplicated session helpers into one module: the game piece key lookup, the spawn active piece factory, the statistics update, and the level override.
- Merge the six trim validators into one helper that takes a label.
- Derive the authentication token pattern from `AUTH_TOKEN_PREFIX` and `AUTH_TOKEN_RANDOM_BYTES`.
- Rebuild the test file around shared fixtures: a game fixture, a session fixture, a board snapshot fixture, and an empty-board assertion.
- Remove four follow-up duplications that the first pass left: the spawn advancement, the board clear, the column hole count, and the orientation cells mapping.
- Clean the module text. Drop the byte order mark, collapse the double blank lines, hold the demo alphabet in a set, and append a piece code in one pass.
- No public API change. Every export of `packages/pentix-core/src/index.ts` keeps its name, its type, and its value.
- No behavior change. Every error message, frozen value, score, and action log stays identical.

## Capabilities

### New Capabilities

- `shared-core-structure`: one module owns each rule that more than one `pentix-core` module needs. The capability names the base64 codec, the session action alphabet, the text validator, and the action dispatcher.

### Modified Capabilities

None. No requirement changes. This change moves code and keeps every specified behavior.

## Impact

Affected code:

- `packages/pentix-core/src/compact-game.ts`, `compact-values.ts` (new shared `base64.ts`)
- `packages/pentix-core/src/session-log.ts`, `demo-actions.ts`, `demo-play.ts`, `demo.ts` (new shared action module and dispatcher)
- `packages/pentix-core/src/session.ts`, `session-engine.ts`, `game.ts`, `user.ts`, `datetime.ts`, `auth-token.ts`, `catalog.ts`
- `packages/pentix-core/src/demo-engines/index.ts` (catalog comment and export shape only)
- `tests/pentix-core.test.mjs`

Affected APIs: none. The barrel keeps every name and type.

Affected dependencies: none. This change adds no package and removes no package.

Affected systems: `apps/pentix-server` and `apps/pentix-web` compile against the barrel, so both must build and pass their tests after the change.

## Rollback plan

Revert the commits of this change. The change moves code and stores no new data, so a revert needs no migration. The `dist` output is rebuilt by `npm run build:core`.

## Affected teams

One team owns `pentix-core`, the server, and the web client in this repository. No external team consumes the package. The server and the web client need no edit, because the barrel keeps every export.
