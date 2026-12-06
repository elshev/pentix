## Why

Every player setting lives only in the running browser tab. The rotation
direction, the next-piece display, the starting level, and the `AI` checkbox all
reset on reload and do not follow a player to another browser. A signed-in player
already has an identity, so the server can keep those choices with that identity.

## What Changes

- A player gains one JSON settings document. The stored default is the empty
  object `{}`, which means every default setting.
- The settings live in a new `user_settings` table with one row per user instead
  of a column on `users`. A settings write therefore never rewrites a user row,
  and the settings can move to a separate store later without touching the user
  entity.
- `PentixServer` gains `GET /v1/users/{id}/settings` and
  `PUT /v1/users/{id}/settings`. Both require the bearer token of the same user,
  and neither is part of `GET /v1/users/{id}`.
- The settings document holds the existing player settings plus one high-score
  setting:
  - `highScores.showAi` - display AI rows beside human rows.
  - `game.rotateDirection` - `clockwise` or `counterclockwise`.
  - `game.startingLevel` - an integer from `0` to `9`.
  - `game.showNextPiece` - display or hide the next-piece preview.
- The browser loads the signed-in player's settings after the token is
  confirmed. It applies them to the game and the high-score panel, and writes
  each change back. A guest keeps the current in-memory defaults and sends
  nothing.
- A guest or a player with no stored settings keeps the current defaults:
  AI rows hidden, counterclockwise rotation, next piece hidden, and starting
  level `9`.
- The SQLite schema version moves from `3` to `4`. The upgrade is additive: it
  creates `user_settings` and drops no table or row.

## Capabilities

### New Capabilities

- `user-settings`: the per-user settings document, its shape, its defaults, the
  separate `user_settings` row, and the authenticated read and replace
  operations.

### Modified Capabilities

- `storage-repositories`: the `user_settings` table, the settings repository in
  both implementations, and the additive schema version `4` open.
- `api-reference`: the document lists the settings read and replace operations,
  their request and response schemas, and their authentication responses.
- `browser-gameplay`: the game settings hydrate from the signed-in player's
  stored settings and every change is written back. A guest keeps the defaults.
- `high-score-panel`: the initial `AI` checkbox state comes from the signed-in
  player's settings, and a change of that checkbox is written to the settings
  document.

## Impact

- `packages/pentix-core/src/`: a `UserSettings` type and the one default
  settings value, shared by the server validation and the browser mapping.
- `apps/pentix-server/src/storage/`: the `user_settings` table, the
  `UserSettingsRepository` contract, both implementations, and schema version
  `4`.
- `apps/pentix-server/src/`: a settings service, two route declarations and
  handlers, request and response schemas, and the route table.
- `apps/pentix-web/src/`: the settings endpoint and API call, a settings hook,
  the settings hydration action in `gameReducer.ts`, the `Game.tsx` wiring, and
  the high-score filter initialization.
- `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`,
  `tests/pentix-database.test.mjs`, and `tests/pentix-web.test.mjs`: the new
  settings cases and the schema version assertion.
- `README.md`, `docs/foundation.md`, and `GLOSSARY.md`: the storage and settings
  terms and the schema version.
- Dependencies: none. The settings document uses JSON and the existing bearer
  token. Affected teams: the server API owner, the storage owner, the browser
  client owner, QA for the four test files, and the documentation owner.

## Rollback plan

1. Run `npm run backup:server` before the deploy, so a version `3` copy of the
   data file exists.
2. Revert the change commit and rebuild both applications.
3. The old build reads a version `4` file as a file it does not manage, and the
   extra `user_settings` table harms no query. Every user, game, session, and
   high-score row survives. A restore is needed only to remove the table.
4. The reverted browser sends no settings request, so the old server sees no
   unknown route. A stored settings change is simply ignored until the change is
   deployed again.
5. To drop the new table as well, restore the pre-deploy backup and restart the
   server. No other stored value depends on `user_settings`.
