# Design: Cache user settings in the browser

## Context

`pentix-core` defines `UserSettings` and `DEFAULT_USER_SETTINGS`.
`UserSettingsService` in `apps/pentix-server/src/user-settings.ts` reads and
replaces the one `user_settings` row of a user through
`UserSettingsRepository`. `GET /v1/users/{id}/settings` answers `{ settings }`,
and `PUT /v1/users/{id}/settings` replaces the whole document.

`apps/pentix-web/src/games/pentix/useUserSettings.ts` reads that document once
for the signed-in identity. `Game.tsx` hydrates the game settings and
`showAiScores` from it and sends one `PUT` after every later change. A failed
read leaves the state `error`, and `Game.tsx` then uses the defaults.

`apps/pentix-web/src/auth/authStore.ts` keeps only the bearer token in
`localStorage`, under `pentix.auth.token`. `useAuth` restores the token through
`GET /v1/auth/session`. A `401` drops the token, and a network failure keeps the
token but changes the page to guest. The page therefore knows no user id when the
whole server is unreachable, so it cannot select a cached settings document.

The SQLite store is at schema version `4`. `user_settings` holds `user_id` and
`settings`. It has no modification time. `scripts/migrate-db.mjs` performs the
one-time additive column migration, because the store itself only creates
current tables.

The stakeholders are the player, the server API owner, the storage owner, the
browser client owner, and QA.

## Goals / Non-Goals

**Goals:**

- One browser keeps one cached settings document per signed-in user id.
- A signed-in change reaches the browser cache and the server.
- A page open reads the server first and applies the cache only when that read
  fails.
- A fully offline page keeps the last accepted identity, so it can select that
  user's cache.
- The server records the UTC date of the last settings replace and returns it.
- Schema version `5` is additive: every existing settings row survives.

**Non-Goals:**

- An offline write queue, a retry loop, or last-writer-wins conflict resolution.
  The server document wins whenever it answers.
- A cache version migration UI. A cache entry outside the current shape is
  ignored.
- Settings sync across tabs or across browsers.
- New player settings fields. The examples in the request, rotation direction
  and starting level, already exist.
- Settings for a guest, and a guest cache entry.
- Changes to the score surfaces beyond the existing shared `showAiScores` value.

## Decisions

### D1. `updated` is one nullable UTC column

`user_settings` gains `updated TEXT`. A new row and every replace write the UTC
date string from `utcDateFromInstant(clock())`. A row from schema version `4`
reads `null` after the migration. `STORAGE_SCHEMA_VERSION` becomes `5`.

The repository reads and writes the value with the document:

- `findByUserId(userId)` answers `UserSettingsSnapshot | undefined`.
- `save(userId, snapshot)` writes `settings` and `updated` together.

A stored non-null value outside `UTC_DATE_PATTERN` fails the read with a
`StorageError`, beside the existing JSON-object rule. The in-memory store keeps
the snapshot it receives, so tests get the same contract without a clock.

Why: the row is the one durable record of the document, and the UTC date
belongs beside it. A caller that reads the row gets both values in one round
trip. Nullable is the only additive shape for an existing SQLite table, and
`null` is also the honest answer for a document that predates the column.

Alternatives: `updated_at` with a `DEFAULT CURRENT_TIMESTAMP` would give legacy
rows a fabricated time. A separate history table adds a join and a retention
rule for one value. A Unix millisecond integer breaks the repository UTC rule
that `time-handling` owns.

### D2. The settings answer carries the snapshot

`pentix-core` gains `UserSettingsSnapshot`:

```ts
interface UserSettingsSnapshot {
  readonly settings: UserSettings
  readonly updated: string | null
}
```

`UserSettingsService` takes an optional `clock: () => Date` that defaults to
`utcInstantNow`. `read` answers the stored snapshot, or
`{ settings: {}, updated: null }` when the row is absent. `replace` writes the
validated document with the current UTC date and answers that snapshot.

The shared zod schema `UserSettingsResponseSchema` becomes
`{ settings: UserSettingsSchema, updated: z.string().datetime().nullable() }`,
or the equivalent project schema rule. Both settings operations answer it. The
replace request keeps `{ settings }`, because the server clock owns the value.

Why: the browser can keep a server-owned date with the cache, and a later change
can compare two snapshots without a second endpoint. Keeping the snapshot in
`pentix-core` gives the server route and the browser client one shape.

Alternatives: keep the UTC date out of the API and invent a browser clock value
in the cache. That records a client time that no server row holds, so it cannot
answer "when did the server last change this document?". A response header is
harder to type and is lost when a caller reads only the body.

### D3. The cache is one `localStorage` entry per user id

A new client module, `apps/pentix-web/src/settings/settingsCache.ts`, owns the
cache. It exports a storage contract, a browser-storage accessor, and three
functions:

- `settingsCacheKey(userId)` answers `pentix.settings.<userId>`.
- `readCachedUserSettings(storage, userId)` answers a
  `UserSettingsSnapshot | undefined`.
- `writeCachedUserSettings(storage, userId, snapshot)` replaces that entry.

The stored JSON is `{ version: 1, settings, updated }`. A read accepts only a
JSON object, version `1`, a settings object, and `updated` as `null` or a UTC date.
A value outside that shape is treated as absent and is never thrown to the
caller. A storage accessor that throws, a full quota, or a browser without
`localStorage` leaves the page on its in-memory value.

Why: one key per user makes isolation an addressing rule, not a merge rule. A
single map under one key would need a read and a write on every change. One
malformed user entry would hide every other user. The version field lets a later
shape change ignore old entries instead of misreading them.

Alternatives: `sessionStorage` loses the copy at tab close, which defeats the
offline start. IndexedDB is asynchronous and buys no value for a document of four
fields. One key without the user id shares settings between players.

### D4. A change writes the cache before the request

`useUserSettings` exposes the cached snapshot as soon as a read settles. Every
later change runs these steps in order:

1. Write the full next document and the last known `updated` value to
   `settingsCacheKey(userId)`.
2. Send `PUT /v1/users/{id}/settings` with `{ settings }`.
3. On `200`, write the answered settings and `updated` to the cache again.
4. On `401`, call the existing token-rejection path.
5. On any other failure, keep the cache and the local value, and log one
   warning.

The existing hydration rule stays: the render that applies a read or a fallback
sends no `PUT`. A later change sends one.

Why: the cache is current even when the server never answers. The second write
on success records the server `updated` value, so the cache holds the snapshot
that the next offline start presents.

Alternatives: write the cache only after a successful `PUT`. An offline change
would then be missing from the cache, which is the one case the cache serves. A
debounce would add a timer and a loss window at tab close.

### D5. A failed read uses the cache, and the server still wins

`useUserSettings` keeps the three existing non-guest states and adds the cached
source to `ready`:

- `loading` while the request is in flight.
- `ready` with the server snapshot on `200`.
- `ready` with the cached snapshot when the server is unavailable and a valid
  entry exists. An unavailable server means a network failure or a `5xx` answer.
- `error` when the request fails and no valid entry exists.
- `guest` for a page without an identity.

A `200` always replaces the cache, even when the cached document differs. A
`401` calls `onAuthRejected` and reads no cache. A `400`, `403`, or `429` answer
keeps the defaults and reads no cache. A failed read logs one warning that names
the fallback. The first hydration applies either source, so the game
never has to know which one answered.

Why: the server owns the document while it is reachable. The cache is a copy for
the unavailable case, not a second authority.

Alternatives: merge the two documents field by field. That needs a rule for each
field and still cannot tell which side is newer when both wrote offline. A
client-wins rule would overwrite a newer server document from another browser.

### D6. The last accepted user profile lives beside the token

`authStore` gains a second key, `pentix.auth.profile`, whose value is
`{ fingerprint, user, expiresAt }`: a SHA-256 fingerprint of the token, the
`AuthUser` value, and the session expiry. The profile does not hold the token,
because the token already lives under `pentix.auth.token`. The page reads the
profile only when its fingerprint matches the stored token and its expiry is in
the future.

- Login and register write the token and the profile.
- A successful `GET /v1/auth/session` writes the profile again.
- Logout and a `401` delete both keys.
- A network failure or a `5xx` answer during the session read keeps the token
  and the profile. `useAuth` signs the page in with the cached profile.
- A malformed profile, a profile for another token, or an expired profile is
  ignored. The page stays a guest until an online read answers.
- A token with no profile keeps today's behavior. It restores only online.

The settings cache does not hold identity. It is addressed by the user id that
the auth state answers.

Why: the settings request needs a user id, and the server is exactly the
component that is unavailable. The fingerprint and expiry prevent a stale
profile from selecting another user's cache after two accounts shared the
browser.

Alternatives: decode a user id from the opaque token. The token carries no
claims and exposes no identity. Store the user id inside the settings cache and
show the last cached user as the signed-in name. That guesses an identity for
every offline page, including one whose token was revoked. A separate offline
mode in `Game.tsx` would duplicate the identity rule.

### D7. The server flow and the browser flows

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as PentixServer

  B->>B: read token and cached profile
  B->>S: GET /v1/auth/session
  alt 200
    S-->>B: user
    B->>B: write cached profile
    B->>S: GET /v1/users/{id}/settings
    alt 200
      S-->>B: { settings, updated }
      B->>B: write cache
    else network failure, 5xx, invalid body
      B->>B: read cache for that user id
      B->>B: apply cache, or defaults when absent
    end
  else 401
    B->>B: clear token and profile
    B->>B: play as guest
  else network failure or 5xx
    B->>B: sign in with the cached profile
    B->>S: GET /v1/users/{id}/settings
    S--xB: no answer
    B->>B: read cache for that user id
    B->>B: apply cache, or defaults when absent
  end
```

```mermaid
sequenceDiagram
  participant U as Player
  participant B as Browser cache
  participant S as PentixServer

  U->>B: change rotation, level, next piece, or AI rows
  B->>B: write { settings, updated } for user id
  B->>S: PUT /v1/users/{id}/settings
  alt 200
    S-->>B: { settings, updated }
    B->>B: write the answered snapshot
  else 401
    S-->>B: unauthorized
    B->>B: drop token and profile
  else network failure or 5xx
    S--xB: no answer
    B->>B: keep cache, log one warning
  end
```

## Risks / Trade-offs

- **A revoked token shows the cached name while offline** -> The page trusts only
  a profile whose fingerprint equals the stored token. The first online request
  that answers `401` clears both keys. Offline settings changes never reach the
  server, so no write happens under the stale identity.
- **Offline edits can be lost when the server returns** -> The server document
  wins, and this change keeps no dirty flag. `README.md` and the design state the
  limit. A later change can add a queue on top of the snapshot.
- **A shared browser exposes another player's cached settings** -> The cache key
  holds the user id and a guest reads no entry. The game reads the cache only
  for the identity that the auth state answers. Settings hold no secret.
- **A file upgraded to version `5` is opened by an older build during rollback.**
  The extra column is nullable and the old build never reads it. The old build
  reads every row and only rewrites `PRAGMA user_version`.
- **Two tabs write different documents** -> Each tab writes the full document
  and the server keeps the last answer. The cache follows the last local write.
  This change adds no tab coordination.
- **The response gains a field** -> `UserSettingsResponseSchema` is the one
  consumer, and both the browser reader and the contract tests read the shared
  shape. An older browser ignores the extra field.

## Migration Plan

1. Run `npm run backup:server`, so a version `4` data file exists.
2. Build the server and run `npm run migrate:db`. The script adds
   `user_settings.updated` when the column is absent and leaves every row in
   place.
3. Start the server. `STORAGE_SCHEMA_VERSION` writes `5` on the first open.
   `GET` of an old row answers `updated` `null`. The first `PUT` fills it.
4. Deploy the web build. Existing tokens restore online as before. The first
   successful restore writes the profile key and enables the offline start.
5. Roll back by reverting the commit and rebuilding. The old build reads the
   extra nullable column as unused data and keeps every row. Restore the backup
   only when the column itself must disappear.

## Open Questions

- None. An offline write queue, multi-tab conflict handling, and a visible
  UTC date are explicitly later changes.
