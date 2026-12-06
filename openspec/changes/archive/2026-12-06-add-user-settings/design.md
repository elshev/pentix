# Design: Per-user settings

## Context

The browser already holds four player choices in the running page:

- `GameSettings.rotateDirection` in `apps/pentix-web/src/engine/gameReducer.ts`.
- `GameSettings.showNextPiece` in the same module.
- `GameSettings.startingLevel`, which the level selector changes.
- `showAiScores`, the local state of `Game.tsx` that both score surfaces share.

Those values start from `DEFAULT_SETTINGS` and `false`, and a reload resets them.
A signed-in player already has a `User` row and a bearer token from the player
authentication work. The token names the one user whose settings a request may
touch.

The server stores users, credentials, authentication sessions, games, sessions,
and high-score rows in separate SQLite tables. The schema version is `3`, and
`prepareSchema` creates every missing table on each open, so a new table is an
additive change. The server loads a working set at startup. Settings do not need
that working set: a settings read is small and can go to the repository on
demand.

Stakeholders are the player, the server API owner, the storage owner, the
browser client owner, and QA.

## Goals / Non-Goals

**Goals:**

- One durable settings document per user, stored separately from the user row.
- The empty object is valid and means every default setting.
- One authenticated read and one authenticated replace operation, separate from
  `GET /v1/users/{id}` and from the user JSON.
- The signed-in player's settings apply after login or token restore and are
  written back on each change.
- A guest keeps the current defaults and sends no settings request.
- The SQLite upgrade is additive and loses no row.

**Non-Goals:**

- Sharing settings between users, an admin read of another user's settings, or a
  public settings read.
- A partial-update operation, a settings history, or a `updatedAt` value.
- Device-specific settings, cross-device conflict resolution, or offline writes.
- Moving the existing display preferences into new server-side columns.
- External identity providers and account deletion, which belong to other
  capabilities.

## Decisions

### D1. Settings live in a separate `user_settings` table

The SQLite store SHALL create:

```sql
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  settings TEXT NOT NULL DEFAULT '{}'
);
```

The row is keyed by the user id and holds one JSON text value. It has no foreign
key, matching the existing tables, which enforce their links in application
code. An absent row means the stored default `{}`.

Why: a settings write touches one small row and never rewrites the user name,
type, engine binding, or credential hash. The separate table also matches the
product direction: settings may later move to another store without changing the
`User` entity or its API. A nullable `users.settings` column would mix a
frequently written preference blob into the identity row and would make a later
move a user-table migration.

Alternatives: a `users.settings` column is the smallest schema change, but it
couples settings to the user record. A `settings` table with one row per
key/value pair allows per-key updates, but it turns a small document into many
rows and needs a key registry. A JSON document in one row keeps replacement
atomic.

### D2. The stored document is `{}` and every default is applied by the reader

`UserSettings` SHALL have optional groups, so all of these are valid:

```json
{}
{ "highScores": { "showAi": true } }
{ "game": { "rotateDirection": "clockwise", "startingLevel": 3 } }
```

The one default value lives in `packages/pentix-core/src/user-settings.ts`:

```ts
export const DEFAULT_USER_SETTINGS = Object.freeze({
  highScores: Object.freeze({ showAi: false }),
  game: Object.freeze({
    rotateDirection: 'counterclockwise',
    startingLevel: DEFAULT_DEMO_STARTING_LEVEL,
    showNextPiece: false,
  }),
})
```

The API returns the stored document, not a filled default document. The browser
merges the stored groups over `DEFAULT_USER_SETTINGS`. A missing group and a
missing field keep their default, so adding a new setting later needs no stored
row rewrite.

Why: the product states that the default value is an empty object. Filling
defaults on write would turn every first read into a write and would freeze
today's defaults into stored rows. Keeping defaults in `pentix-core` gives the
server validation bounds and the browser mapping one source.

Alternatives: the server could always answer a full document. That hides whether
a value is stored, and a changed default would then require a data migration to
distinguish a stored `false` from a default `false`.

### D3. `UserSettings` has four settings in two groups

```ts
export type RotateDirection = 'clockwise' | 'counterclockwise'

export interface UserSettings {
  readonly highScores?: {
    readonly showAi?: boolean
  }
  readonly game?: {
    readonly rotateDirection?: RotateDirection
    readonly startingLevel?: number
    readonly showNextPiece?: boolean
  }
}
```

`startingLevel` SHALL be an integer from `MIN_GAME_LEVEL` (`0`) to
`MAX_GAME_LEVEL` (`9`), the same bounds the level selector already uses. Every
group and every field is optional. Unknown groups and unknown fields SHALL be
rejected, so a typo fails loudly instead of writing a value no reader uses.

Why: this list is exactly the state that the page already keeps and loses on
reload. `Show AI in HighScores` is the new one. The other three already exist in
`GameSettings`. A nested document leaves room for future groups without
renaming existing fields.

Alternatives: flat keys such as `showAiInHighScores` are simpler to validate but
group less clearly as the list grows. A free-form JSON object accepts unknown
data, which makes a typo silent and gives the server no bound to enforce.

### D4. The API is one authenticated subresource with full replacement

`PentixServer` SHALL expose:

- `GET /v1/users/{id}/settings` returns `200 { "settings": <stored document> }`.
- `PUT /v1/users/{id}/settings` takes
  `{ "settings": <document> }`, replaces the stored document, and returns
  `200 { "settings": <stored document> }`.

Both operations SHALL require the bearer token of the user whose id is in the
path. A missing, malformed, unknown, or expired token SHALL answer `401` with the
existing authentication message. A valid token for another user SHALL answer
`403`. A malformed id SHALL answer `400`. The replace body SHALL be validated
against the schema in D3 before any write.

The path sits under `/v1/users` because the row is owned by a user, but the
operations are a separate resource, not fields of `GET /v1/users/{id}`. A later
move to `/v1/user-settings` or a separate store changes the route table, not the
`User` JSON.

Why: the token is already the one source of the caller identity. The server
validates both the token and the owner, so one player's preferences stay private.
A full replace lets the browser send one complete snapshot for every change. It
needs no merge rule on the server. `PUT` states the replace rule. The body
carries a wrapper so a later `updatedAt` or a revision can join the response
without changing the settings schema.

Alternatives: `PATCH` with a server-side merge supports tiny updates, but then a
client cannot remove a stored override and the server needs a deep merge rule.
An unauthenticated read would leak one player's choices to every visitor. Name-
based endpoints would collide with the unique-name rule and the id is already
the stable key.

### D5. The browser loads once per identity, hydrates, then writes every change

`apps/pentix-web/src/games/pentix/useUserSettings.ts` SHALL own the settings
request of the page. Its flow is:

```mermaid
sequenceDiagram
  participant Page as App / Game
  participant Hook as useUserSettings
  participant API as PentixServer
  participant Reducer as gameReducer

  Page->>Hook: token and user id confirmed
  Hook->>API: GET /v1/users/{id}/settings
  API-->>Hook: 200 { settings }
  Hook->>Reducer: applySettings(effective game settings)
  Hook->>Page: showAiScores = highScores.showAi ?? false
  Page->>Hook: settings or AI checkbox changed
  Hook->>API: PUT /v1/users/{id}/settings (full document)
  API-->>Hook: 200 { settings }
  Note over Hook,Page: A save starts only after the first read settles.
```

The hook SHALL have four states: `guest`, `loading`, `ready`, and `error`. A guest
uses the defaults and sends nothing. A signed-in page starts in `loading`. It
applies the answer and moves to `ready`, or keeps the defaults and moves to
`error` on a failed read. A `401` calls the existing `onAuthRejected` callback.
Only the newest read may hydrate the page, so a slow answer for an earlier user
cannot replace a newer one.

After the first read settles, a change of `state.settings` or `showAiScores`
SHALL send one `PUT` with the full document. A save is not started during
hydration, because that would write defaults over stored values. A failed save
keeps the local value and writes a client log. The next change retries with the
new full document.

The initial high-score read SHALL wait for the settings state to leave `loading`,
so the first `GET /v1/high-scores` uses the stored AI choice. This avoids a
second read for the opposite table set.

Why: the reducer already owns the game settings and `Game.tsx` already owns the
AI checkbox, so hydration is one new reducer action. The save effect reads the
values that the UI renders. Gating the first save on `ready` is the one rule that
prevents data loss.

Alternatives: move every setting out of the reducer into the hook. That would
touch every action that reads `state.settings`, including rotation and the demo
level, for no behavior gain. Debouncing saves would reduce requests, but one
click already produces one setting change, and an immediate write keeps the
stored state close to the screen.

### D6. The schema version moves to 4 without a reset

`STORAGE_SCHEMA_VERSION` SHALL become `4`. `prepareSchema` already runs the
`CREATE TABLE IF NOT EXISTS` statements on every open, so an older file gains
`user_settings` without a column migration or a drop. An open of a version `4`
file keeps every row. `scripts/migrate-db.mjs` needs no new step, because it
already creates the current tables on open.

Why: the version records the schema this build writes. A new table is a schema
change even when the upgrade is additive. The bump makes a version `3` file
distinguishable from a version `4` file without adding a reset.

Alternatives: keep version `3`, because no existing table changes. That hides the
new table from an operator who reads `PRAGMA user_version`, and the next change
would have to infer when the table arrived.

## Risks / Trade-offs

- [The first save writes defaults over stored settings] -> The save effect stays
  disabled until the first read settles. A test covers a signed-in page whose
  first render must send no `PUT`.
- [A slow read for an earlier user hydrates a later page] -> The hook keys its
  request on the token and user id. It ignores an answer that no longer matches
  the current identity.
- [A network failure loses the latest change] -> The local value stays, the
  failure is logged, and the next change writes the full document again. There is
  no offline queue by design.
- [A future setting needs a schema change] -> The strict schema rejects unknown
  fields. Adding a setting is therefore an explicit API and type change, not a
  silent stored value.
- [Every change sends a full document] -> The document is four scalar fields, so
  one small request per click is cheaper than a merge protocol.
- [A version `3` server opens a version `4` file] -> The old build sets the
  version back to `3` and ignores the extra table. A rollback loses no row, and a
  restore is needed only to remove the table.

## Migration Plan

1. Run `npm run backup:server` and keep the version `3` copy.
2. Deploy the server and the browser together. The first open of the data file
   creates `user_settings` and writes `PRAGMA user_version = 4`.
3. A signed-in page reads its settings. A user with no row receives `{}` and sees
   the current defaults. A settings change creates the one row.
4. To roll back, revert the commit and rebuild. The old build ignores the table
   and sets the version back to `3`. Restore the backup only when the table must
   be removed.
