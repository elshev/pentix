# Pentix Architecture

The repository uses an `apps/` and `packages/` layout so the browser client and `PentixServer` share common game-domain code instead of duplicating it. The [GLOSSARY.md](../GLOSSARY.md) file defines the vocabulary that this note uses.

## What Exists Today

- `apps/pentix-web`: the browser gameplay client. The client has board rendering at the shared board size, the statistics line, the pieces statistics popup, and the ten-button level selector. The client also has the rotation/next-piece settings, pause and restart, and the attract demo. `Control` pauses and resumes a player game and the attract demo, and `Space` resumes a paused game. A pause overlay carries a `Resume` button and shows the paused main board to a signed-in admin. A demo pause enters `demo-paused` and holds the main board and every rail board. The attract demo auto-plays whenever no player game is running, and it cycles as one board set. The main attract demo board keeps a compact piece history for a later step-by-step replay. Rail boards and player games record no history. In a demo pause, an admin sees the demo replay board with `<`, `<<`, `>`, and `>>` controls below it. The controls move one action or one piece and change only the view. `Copy state` copies the `plan()` input of the selected piece. `Copy AI task` copies the rule-check task with its chosen final position. The main panel holds its finished demo until every rail board ends, or until the player presses Space for the next one. The client keeps the demo engine that the player brought to the main board. Every demo session starts with one settled mino on the row before last. Both dialogs render through the one modal view in `apps/pentix-web/src/modal/`. That view owns the overlay, the focus rules, the Escape key, and the rule that no game key acts while a popup is open.
- `apps/pentix-server`: a Node.js server with user management, game creation, session start, and next-piece endpoints, plus background demo batches (`POST /v1/demo-runs`, `GET /v1/demo-runs/{id}`) and the high-score reads (`GET /v1/high-scores`, `GET /v1/high-scores/{sessionId}`, `GET /v1/high-scores/{sessionId}/game`)
- `packages/pentix-core`: shared user, piece, board, game, game-session, gameplay-engine, demo-engine, demo-playback, and session-log primitives

## HTTP Transport

`PentixServer` serves its REST endpoints through an `OpenAPIHono` application mounted on a Node.js HTTP server via `@hono/node-server`. Every route declares its path parameters, request body, and responses as zod schemas in `apps/pentix-server/src/api/schemas.ts` and `apps/pentix-server/src/api/routes.ts`. The same declaration validates the request and generates the OpenAPI 3.1 document served at `GET /openapi.json`. Swagger UI is served at `GET /docs`. Its stylesheet and bundle load from the installed `swagger-ui-dist` package under `/docs/swagger-ui-dist/*` (no CDN). Both documentation endpoints live in `apps/pentix-server/src/api/docs.ts`. The major version lives in `packages/pentix-core/src/api-version.ts`, which supplies the `/v1` prefix for every route path, every browser endpoint path, and the `1.0.0` document version. Routing, the 1 MiB body cap, the `application/json; charset=utf-8` responses, the not-found fallback, and the centralized error handler live in `apps/pentix-server/src/app.ts`. The error handler maps both `HttpError` and Hono `HTTPException` to `{ message }`. The repository-backed lifecycle and process start/stop remain in `server.ts`. `apps/pentix-server/src/http.ts` holds only the Pentix-agnostic HTTP primitives (`HttpError`, `HttpStatus`, `throwHttpErrorIf`, `notFoundFor`). `apps/pentix-server/src/request.ts` keeps the UUIDv7 helpers.

## Shared Piece Model

The shared piece model intentionally uses readable TypeScript names:

- `Offset` instead of Delphi `Ofs`
- `RotationMode` values `none`, `half`, and `full` instead of Delphi `TBlockRotates`
- `Piece` instead of Delphi `TBlock`
- catalog `key` values such as `3Corner` instead of duplicate `bi3Corner`/`3Corner` identities

The piece catalog is ported directly from the legacy Delphi source at [Tetris.pas](C:/ai/pentix/delphi/Tetris.pas). Numeric piece IDs, colors, rotation behavior, and occupied offsets remain compatible with that source.

## 5Corner Decision

The Delphi `5Corner` definition does not contain an occupied `(0, 0)` mino. The port keeps that exact geometry instead of normalizing it, because legacy parity takes priority over reinterpretation.

That means:

- most pieces occupy `(0, 0)` directly
- `5Corner` rotates around the origin even though the origin itself is empty

## User Model

`User` is a JSON-serializable shared primitive with a UUIDv7 `id`, a required non-empty `name`, which serves as the player's nick, and a `type` of `human` or `ai`. An AI user also carries an `engineId`, which names the demo engine that owns it. `createUser` defaults `type` to `human`. Users are retained through the server's user repository and survive a restart. Additional attributes (first name, surname, middle name, creation date, etc.) can be added later without changing the identity contract. `PentixServer` exposes `POST /v1/users` (create, rejecting a duplicate name case-insensitively with `409 Conflict`), `GET /v1/users` (list), and `GET /v1/users/{id}` (fetch). `GET /v1/users/{id}/settings` reads one user's stored settings snapshot, and `PUT /v1/users/{id}/settings` replaces the document and records its UTC update time. Both answer `{ settings, updated }`, and both require that user's bearer token. The document holds the AI-score choice, the rotation direction, the starting level, the next-piece preview, and the ordered `game.demoEngines` rail selection. A created user is always `human`. At startup the server seeds one `ai` user for every configured demo engine and reuses a retained row with the same `engineId`. The list and fetch endpoints therefore return AI users too, and a client filters on `type` to read only human users.

## Authentication

A `User` reaches the server through one of two creation paths. `POST /v1/users`
keeps its original contract and writes a profile with no credential, so that user
cannot log in. `POST /v1/auth/register` writes the profile and one credential, and
it answers the token of the new session.

The credential is one salted `scrypt` hash in `users.password_hash`.
`apps/pentix-server/src/credentials.ts` holds `createPasswordHash` and
`verifyPassword`. The stored value carries its scheme, its `N`, `r`, and `p`
parameters, a `16`-byte salt, and a `64`-byte key. A later cost change therefore
reads an older row with the parameters that wrote it. `verifyPassword` compares
with `timingSafeEqual`, and a malformed value answers `false` instead of an
error. No response, no log record, and no stored user read carries the password
or the hash.

An authentication session is one opaque token of the form
`ptx_<43 base64url characters>`. `apps/pentix-server/src/auth.ts` issues the value
and stores only its SHA-256 hash. The row carries `user_id`, `created_at`, and
`expires_at`, and the token lives `730` days. A user holds one row per signed-in
browser, so a logout ends one browser and keeps the other. The server deletes
every expired row at startup and every expired row that a request presents. A
missing, malformed, unknown, or expired value answers one `401` with
`Authentication is required.` and `WWW-Authenticate: Bearer`.

`POST /v1/auth/login` compares the supplied password against the stored hash. A
wrong name, a wrong password, and a user without a credential answer the same
`401` message. Ten failures of one name inside `15` minutes answer `429` with
`Retry-After`. `LoginThrottle` keeps that window in memory, holds at most `1000`
names, and clears on a successful login.

The browser keeps the token in `localStorage` under `pentix.auth.token`, so a
reload, a tab close, and a browser restart keep the player signed in. One
`GET /v1/auth/session` at page start validates the value. A `401` deletes it, and
a network failure keeps it for the next start. The page also stores the last
accepted profile as `{ fingerprint, user, expiresAt }` under
`pentix.auth.profile`. The profile holds a SHA-256 fingerprint of the token and
the session expiry, not the token itself. A network failure or a `5xx` answer
during the session read signs the page in with that profile. The profile must
match the token, and its expiry must be in the future. The page can then read the
user's settings cache. A `401` deletes both keys. A page without a valid token is
a guest: it plays every mode, sends no player `POST /v1/session-imports`, and shows
`Sign in to save your score` at game over. The rail sessions of that player board
set still send their AI imports, so the AI table can gain rows. The header holds
one `Log in` button for a guest, and the player name with `Log out` for a signed-in
player. Both forms live in one dialog, and the switch to the register form sits
inside it. `AUTH_FIELD_METADATA` in `apps/pentix-web/src/auth/authForm.ts` gives
each field its stable id, name, and `autocomplete` value. The name field is
`username`. The password field is `current-password` or `new-password`. The
repeat-password field is `off` with the four vendor ignore attributes. A password
manager fills and saves the first two fields but not the repeat field.

The browser keeps one cached settings snapshot per user under
`pentix.settings.<userId>` in `apps/pentix-web/src/settings/settingsCache.ts`.
The page reads `GET /v1/users/{id}/settings` first and replaces that entry with
the answer. A network failure or a `5xx` answer applies the cached snapshot of that
user, and a user with no entry keeps `DEFAULT_USER_SETTINGS`. A `400`, `403`, or
`429` answer keeps the defaults.
Every change writes the full document to the cache before the `PUT`, and a
successful answer replaces the cache with the server snapshot and `updated`
value. The value is versioned. A malformed or older entry is ignored. A guest
reads and writes no cache.

An external identity provider is a later change, and the `design.md` of
`add-player-authentication` lists the operator work that each provider needs.

## Game And Session Lifecycle

A `PentixGame` (Game) is a reusable playfield definition. It has a board of a defined size, a set of available pieces, and a theoretically infinite sequence drawn from those pieces. The available pieces are identified by stable numeric catalog IDs and their `key`s. A `PentixGameSession` (session) is one play of a Game by one User. Different users can play the same Game in different places and at different times.

`POST /v1/users` creates a `User` with UUIDv7 identity and a required non-empty `name`, rejecting duplicate names case-insensitively. `POST /v1/games` creates a `PentixGame` with UUIDv7 identity, an optional name, an empty board, and a server-owned sequence of catalog piece IDs. `POST /v1/game-sessions` creates a session either with a new game or with a retained game selected by `gameId`, and always for a retained user selected by the required `userId`. Sessions use UUIDv7 `id`, `gameId`, `userId`, and `nextPieceIndex`. The old `sessionId` field is gone.

`POST /v1/game-sessions/{id}/next-piece` is intentionally a state-changing `POST`. It promotes the previous preview, extends the game's piece sequence on demand, advances the cursor, and returns the full updated session. The preview that the player sees is the piece after the current active piece ("next after one"). The engine draws it once the current piece settles and is persisted, or the engine caches it for later persistence. It is shown when the "show next piece" option is enabled. Games, sessions, and users are retained through repositories, so they survive a restart of the owning server process.

## Compact Wire Forms

`packages/pentix-core/src/compact-game.ts` holds the codecs that pack a board and a piece sequence into short strings. It exports `encodeBoardLine`, `decodeBoardLine`, `encodeBoardCells`, `decodeBoardCells`, `encodePieceIds`, and `decodePieceIds`. The module reads one byte per value. It converts base64 with its own encoder and decoder, so it needs no Node `Buffer` type. The browser client can therefore decode the same values that the server writes.

The repository carries two board encodings, and each one serves its reader:

- The **board line** is one row-major string of `0` and `1` characters with `width * height` characters. A stored game row and the game replay use it, because those readers need occupancy only.
- The **cell value** is base64 with one byte per cell. Byte `0` is an empty cell and byte `pieceId + 1` is a settled cell of that catalog piece. The game and session bodies use it, because the browser client colours a settled cell by its piece key. One byte per id also carries a piece id list as base64.

A decoder rejects a size that is not a pair of positive integers. It rejects a length that does not match the size, a character outside the alphabet, and a byte outside the catalog. Every rejection throws an `Error` that names the rejected value.

`apps/pentix-server/src/api/compact-views.ts` maps a `PentixGame` and a `PentixGameSession` to those bodies through `toCompactGame` and `toCompactSession`. The routes in `apps/pentix-server/src/api/routes.ts` return the mapped value, and the zod schemas in `apps/pentix-server/src/api/schemas.ts` describe it in the OpenAPI document.

## Persistence

The lifecycle depends on engine-agnostic repository interfaces in `apps/pentix-server/src/storage/repositories.ts`:

- `UserRepository`, `GameRepository`, and `GameSessionRepository` expose `load`, `create`, `save`, `findById`, and `list`
- `CredentialRepository` exposes `findHash` and `saveHash`, and it reads and writes `users.password_hash`
- `AuthTokenRepository` exposes `load`, `create`, `findById`, `delete`, and `deleteExpired`
- `UserSettingsRepository` exposes `findByUserId` and `save`, and it reads and writes the one `user_settings` row of a user as a `{ settings, updated }` snapshot
- `PentixStorage` bundles the seven repositories plus a `close()` handle release
- `createInMemoryStorage()` provides the non-durable implementation used by tests
- `createSqliteStorage({ dataFile })` persists to a SQLite file through the Node.js built-in `node:sqlite` module (no native dependency)

Users, games, sessions, authentication sessions, and user settings are stored in separate tables (`users`, `games`, `game_sessions`, `auth_tokens`, `user_settings`). The store writes the schema version `6` into `PRAGMA user_version` on every open. A compact game row holds `width`, `height`, one row-major `0`/`1` board line, and both piece id lists as base64 bytes with one byte per id. A human session row holds its optional opening `level`, its optional demo `seed_column`, and one `actions` field with one action string per played piece, joined by `|`. An AI session row holds its optional `level` and `seed_column`, its `status`, one `statistics` field with the JSON form of `GameSessionStatistics`, and an empty `actions` field. The `users` table also holds the user `type`, the optional `engine_id` of an AI user, the optional salted `password_hash`, and the `is_admin` flag as `0` or `1`. An `auth_tokens` row holds the SHA-256 hash of one bearer token, its `user_id`, its `created_at`, and its `expires_at`. A `user_settings` row holds the settings document of one user as JSON text, with `user_id` as its primary key and `{}` as the default. A nullable `updated` column holds the UTC date of the last replace. `npm run migrate:db` adds `updated` to a version `4` file when the column is absent. It adds `users.is_admin` to a version `5` file when the column is absent. The store creates a missing table on open, but it adds no column, so an older local file needs `npm run migrate:db` first. The migration script adds the user `type`, `engine_id`, `password_hash`, and `is_admin` columns to an older file. The `game_sessions` table holds `status` and `statistics` columns. An open of a file below version `2` still drops the `games`, `game_sessions`, and `high_scores` tables before it creates the compact tables. A version `2` file keeps every row, and its open creates the `auth_tokens` table. A version `3` file keeps every row, and its open creates the `user_settings` table after the migration script adds the missing columns. A version `4` file keeps every row, and the migration script adds `user_settings.updated` before the store writes version `5`. A version `5` file keeps every row, and the migration script adds `users.is_admin` before the store writes version `6`. The loader joins each session with its game row, decodes the game, and attaches the game piece id at the same index. A human row with an opening `level` or `seed_column` expands into the full tick log through `expandCompactDemoSessionLog` in `packages/pentix-core/src/session-log.ts`, so replay keeps one path. A live human row keeps its recorded codes. An AI row reads its statistics and status without a replay. A game row keeps occupancy only, so a reloaded occupied cell carries no piece key. The server creates every game with an empty board, so no stored color is lost in practice. `PentixGameLifecycle` keeps its in-memory maps as the request-time working set. It hydrates them via `load()` once at startup and seeds a missing AI user for each configured demo engine. It saves each successful mutation through the matching repository.

The SQLite store sets `PRAGMA journal_mode = WAL` and `PRAGMA synchronous = NORMAL` after `assertDatabaseIsReadable`. It reads both values back and fails startup with a `StorageError` when the file cannot host the mode. Write-ahead logging can create `pentix.db-wal` and `pentix.db-shm` beside the data file. A crash or power loss can lose the most recent commits, and the file stays consistent.

`startPentixServer` defaults to in-memory repositories so tests are deterministic. `apps/pentix-server/src/main.ts` loads the app settings through `loadPentixServerSettings()` in `apps/pentix-server/src/settings.ts`, builds SQLite repositories for the resolved `dataFile`, and passes them through `PentixServerContext.storage`. The settings file is `apps/pentix-server/settings.json`, which holds `dataFile` (`C:\db\pentix\pentix.db`) and `backupDirectory` (`C:\db\Backups\pentix`). Its module URL decides where the loader finds the file, and a relative path inside it resolves against the folder that holds it. `PENTIX_SERVER_SETTINGS_FILE` names another settings file, and `PENTIX_DATA_FILE` and `PENTIX_BACKUP_DIRECTORY` override the two paths. The settings file wins over no other source, and an environment value wins over the file value. A missing database file starts with empty collections. An unreadable or corrupt file fails startup with a `StorageError` naming the file.

`npm run backup:server` runs `apps/pentix-server/src/backup.ts`, which calls `createStorageBackup` in `apps/pentix-server/src/storage/backup.ts`. The copy goes through the `node:sqlite` backup call. It holds every committed row while the server keeps the data file open, and it needs no copy of the `-wal` or `-shm` file. The file name is `<yyyyMMddHHmm>-pentix.db`, built from the UTC minute of the run instant. A name sort therefore orders the files by their creation instant, and a daylight-saving change never repeats a name. A backup file is a full SQLite database, so a restore copies it back as a data file. An existing backup file is never replaced, and the run exits `1` with the taken path.

### Local schema changes

**There is no production data yet.** `sqlite.ts` creates the current tables and
performs no schema repair. When the table shape changes, stop the server, run
`npm run backup:server`, run `npm run migrate:db`, update `SCHEMA_SQL` in
`sqlite.ts`, and start the server. The migration script adds missing columns and
converts old AI action logs to statistics-only results. A fresh data file needs
no migration. A local file that cannot be migrated is disposable.

## Gameplay

The shared engine ports the Delphi playfield rules from [Tetris.pas](C:/ai/pentix/delphi/Tetris.pas) and the scoring from [Demo/Pentix/Main.pas](C:/ai/pentix/delphi/Demo/Pentix/Main.pas). The stateless `GameSessionEngine` class in `packages/pentix-core/src/session-engine.ts` encapsulates these operations. It exposes `move`, `rotate`, `tick`, and `drop` (plus a shared `gameSessionEngine` instance):

- `move` and `rotate` (with near-wall kicks) only change the active piece when the target placement is valid.
- `tick` steps gravity. A resting piece locks, clears full lines, scores, and spawns the next piece.
- `drop` moves the piece to its lowest position without locking. The next `tick` locks it (the Delphi `toMoveAfterDropDown` grace).
- Scoring: a lock scores `points × level`, a drop scores `points × (height − row) × level ÷ 10`, a cleared line scores `lineIndex × (10 + (height − row)) × level`, plus a `1000`-point empty-field bonus. Level rises every 30 locked pieces up to level 9. The extra level rises with the locked-piece count through `extraLevelForBlockCount`: `1` from `500`, `2` from `1000`, and `3` from `1500`. At extra level `N` the engine draws no piece with `N` or fewer minos. It keeps the level 9 score and tick, and the client shows it through `formatLevelLabel` as `9.1`, `9.2`, or `9.3`.

A session's `status` becomes `game-over` when a spawn is blocked.

## Demo Engines

Demo engines from `packages/pentix-core/src/demo-engines/` drive the attract demo and every rail board. One engine is one module named `<engine-id>-demo-engine.ts` and exporting `id`, `name`, `description`, `provider`, and `plan(board, piece, position)`. The engine sees only what it needs: the visible board as rows of `0`/`1`, the active piece's reachable orientations, and that rotation point. It returns a replayable action log over `L`, `R`, `C`, `A`, `H` and never contains `T`. The demo driver runs one clock at half the gravity interval. Each interval carries a gravity tick, and one action lands halfway between two ticks. A hard drop restarts that rhythm. The log's one post-drop action arrives half an interval later. The tick that locks the piece follows a full interval after the drop. That rhythm is how the classic engine reaches placements under an overhang that a straight drop cannot reach. That **last-tick action** is the piece's one code after `H`: `L`, `R`, `C`, or `A`.

The built-in catalog holds sixteen engines, in registration order: the classic `delphi5` and `random`, these thirteen AI-authored engines, and the hand-written `pentix` engine:

- `claude-opus-5-5-extra` - Claude Opus 5.5 Extra
- `claude-sonnet-5-5-extra` - Claude Sonnet 5.5 Extra
- `deepseek-v4-flash-1107-max` - DeepSeek v4 Flash 1107 Max
- `deepseek-v4-pro-max` - DeepSeek v4 Pro Max
- `glm-5-3-flash-extra` - GLM 5.3 Flash Extra
- `minimax-m3-1-flash-extra` - MiniMax M3.1 Flash Extra
- `chat-gpt-6-luna-extra-high` - Chat GPT 6 Luna Extra High
- `gemini-4-argon-high` - Gemini 4 Argon High
- `glm-5-3-max` - GLM-5.3 Max
- `kimi-k3-1-pro-max` - Kimi K3.1 Pro Max
- `mimo-v2-6-pro-max` - MiMo-V2.6-Pro Max
- `minimax-m4-xhigh` - MiniMax M4 XHigh
- `qwen-4-max-xhigh` - Qwen 4 Max XHigh
- `pentix` - Pentix

`pentix` is the hand-written engine and the registry default. It searches a state graph over `(row, column, orientationIndex)`. It applies each non-drop action and then one gravity tick. From every state it adds the hard drop and the hard drop plus one last-tick action. It also adds a final action whose next tick locks the piece. It scores each settled placement with cleared lines, holes, shallow wells, and deep-well gaps. It also scores the gap decrease, new gaps, piece density, piece position, hole stack, and cleared row. Every branch ranks with one ordered sub-branch list. Branches 5 and 6 skip the sub-branches that cannot vary in their pool. The main board's attract demo opens on it.

`qwen-4-max-xhigh` replaces `qwen-4-max`, which is no longer registered. Each engine carries a `provider` such as `Anthropic`, `Google`, `Zhipu AI`, `Moonshot AI`, `Xiaomi`, or `Alibaba`. The rail uses that value to prefer different providers in the default selection.

The rail offers `delphi5` and excludes `pentix` and `random`. An AI-authored engine follows the file-name grammar `<vendor>-<version>[-<variant>]-<mode>-demo-engine.ts`. In that grammar, `<vendor>` is the model family. `<version>` writes dots as dashes and keeps the model's `v`/`M`/`K` prefix. `<variant>` is an optional size or build token. `<mode>` is the reasoning mode that the source named (`extra`, `high`, `max`, `xhigh`). Optional segments keep their stated position, and a segment the source does not provide is omitted. The bracketed reproduction note — thinking time, `Chat`, credit commentary — is not part of the id. It lives in the engine's `description`, which repeats the name in more detail. For example, `glm-5-3-flash-extra-demo-engine.ts` is GLM 5.3 Flash in Extra mode, and its description says it was produced after 15 minutes of thinking.

`demo-engines/index.ts` is the catalog. A module that you register there becomes available to the engine chooser, with no browser-client change. `DemoEngineRegistry` validates each module's shape, its kebab-case id, and its non-empty provider. It resolves engines by id and lists them in registration order. It exposes `{ id, name, description, provider }` summaries for the UI. `demoEngineAvailableIds()` returns every registry id except `pentix` and `random`. `defaultDemoEngineIds()` fills one engine per provider first, then fills the remaining slots in registration order up to `DEFAULT_DEMO_ENGINE_COUNT` (`4`). A stored or chosen selection still allows up to `MAX_SELECTED_DEMO_ENGINE_COUNT` (`12`) ids. `normalizeDemoEngineIds(settings, registry)` drops unknown, `pentix`, `random`, repeated, and excess ids, and reads the default when the field is absent. The rail's layout follows the board count through `demoRailColumnCount` and `demoRailRowCount` in the web client. One or two boards use one row. Three to six boards use two rows, and four boards use a `2 × 2` wall. Seven to nine boards use three rows of three. Ten to twelve boards keep four columns and three rows. The rail keeps its four-slot width. The mino is the smaller of the width share and the measured main board height share, so a third row stays above the column bottom. The UI shows an engine's name on its board and reveals the name and description together in a panel that the card's `i` icon opens. The `Engines` chooser lists the available engines in catalog order. Each row holds a checkbox, the name, and an `i` info hint that reveals the description. It keeps the selected ids in selected order, with the current rail order first. It applies at most twelve engines to the live rail. The ordered ids are stored as `game.demoEngines` in the user settings. An authored plan function is standalone (no imports). The shared `adaptAuthoredPlan` adapter wraps it. The adapter copies the readonly contract inputs, returns the empty log when the authored body throws, and trims the result to a legal action log. The adapter and the built-in engines use `demo-engine-toolkit.ts` for the minimal geometry helpers (`createDemoEngineInput`, `demoCanPlaceAt`, `demoLandingRow`, `actionsToward(orientation, position, column, lastTickAction)`) and the classic planner. The shared brief for AI-authored engines is [demo-engine-task.md](./demo-engine-task.md). It is self-contained and forbids reusing code or context from another chat. It asks for a short algorithm comment above the function and lists every catalog block. It explains the scoring, and it makes the post-drop side-step a last resort for pockets that a straight drop cannot reach.

## Demo Playback And Server Demo Runs

`packages/pentix-core/src/demo-play.ts` holds the timer-free demo driver. `createDemoSession({ id, userId, game, level, seedColumn })` opens a demo session the way the attract demo opens one. The session starts with one settled `1Line` mino on the row before last. The column is random, or it is the supplied one. The session also starts at the demo's opening level, `DEFAULT_DEMO_STARTING_LEVEL` (`9`). The seed is an ordinary settled cell: it carries a piece key so it survives line-clear rebuilds and adds no score, line, or locked piece.

`createDemoPlayback` returns a state whose `slot` names the next operation, `advanceDemoPlayback` applies exactly that operation, and `playDemoSession` repeats it until the session ends. An action replays one engine log code through `GameSessionEngine`. A tick applies one gravity step. A hard drop makes the next slot an action again, so the log's single post-drop action lands before the locking tick. Once the log ends, ticks alone finish the piece. The playback also records every applied code, including `T`, under the piece that was active. An action that a settling hard drop discards is not recorded. `playDemoSession` returns the final game and session, the recorded `SessionActionLog`, `plans`, and `planTimeMs`. `planTimeMs` measures only the engine's `plan` calls, so playback overhead, engine operations, and ticks are not billed. The browser client still drives its own React hooks. Both paths follow the same rules, and both paths share the seed helper.

`apps/pentix-server/src/demo-runs.ts` plays batches on demand. `POST /v1/demo-runs` with an optional `{ "gameCount": n }` (default `1`, maximum `256`) queues a run and answers `202` with its snapshot. The run plays in the background, one batch at a time, and it yields whenever a piece is planned. Each game creates one `PentixGame` and one demo session per engine in the shared registry, all opened at level `9` and seeded. Then the engines face the same piece sequence, and the standings compare planning rather than luck. The service stores the game through the game repository before the first session. When an engine's session reaches `game-over`, it stores that session's statistics and status under the engine's AI user and submits that session's score. It stores no action log for the AI session. `GET /v1/demo-runs/{id}` reports `queued`, `running`, `completed`, or `failed`. Its `engines` list holds one line per engine, ordered by `totalPoints`, then `totalLines`, then `totalPieces`, then the shorter `playingTimeMs`, then the engine id. Each line names the engine, carries the run totals, and reports `playingTimePer1000PiecesMs`. Its `games` list holds one entry per finished game, with the zero-based `index`, the stored game id, and that game's `standings` ordered by points. The run record is in memory only: the `32` most recent completions stay readable, and a restart forgets the run id. The games and AI session results are durable, so a restart reloads those statistics without replaying an AI log. There is no browser UI for a run. The browser attract demo has no server connection, so it stores nothing.

## High Scores

`apps/pentix-server/src/high-scores.ts` owns the two high-score tables. Each table holds the best `1000` finished sessions for one user type, `ai` or `human`. A row carries the session id, the user id, the user name, the user type, the score, and the achievement date. The score is the finished session's `statistics.score`, and the date is the server clock value at submission, written as a UTC date string. `packages/pentix-core/src/datetime.ts` owns every date conversion, `luxon` holds the zone, and no server module reads a local wall clock. A session enters a table once, and a repeated submission updates that row. Rows order by score descending, then the earlier date, then the session id. Two dates compare as instants through `compareUtcDates`.

`HighScoreService` reads the `high_scores` table once at startup and keeps the two tables in memory. `GET /v1/high-scores?type=ai|human` answers from that memory, so a request reads neither `high_scores` nor `game_sessions`. A successful submission writes through `HighScoreRepository` before the service updates its tables. A failed write fails the import or next-piece request with `500`. A demo run fails with its storage message. Either failure leaves the memory tables unchanged. `apps/pentix-server/src/api/compact-views.ts` maps each row to the five positions of the list body. Position `3` is base64 of the `6` big-endian bytes of the achievement date, which `encodeTimestamp` in `packages/pentix-core/src/compact-values.ts` writes. The millisecond count comes from `millisFromUtcDate`. The session id stays its UUIDv7 string, so a client calls the detail route with the value that the list returned.

The SQLite reader accepts only a value that holds the UTC date form `YYYY-MM-DDTHH:mm:ss.sssZ`. A stored date without a zone fails the load with a `StorageError` that names the session id. The stored text equals what `utcDateFromInstant` writes, so an earlier data file loads unchanged.

`GET /v1/high-scores/{sessionId}` expands one row into its score view. It returns the row values, the replayed session `statistics` without `pieceCounts`, `gameId`, and `bestSessions` with the score statistics of each session. The builder in `apps/pentix-server/src/high-score-details.ts` reads the replayed session and the source log from `PentixGameLifecycle`, which already holds every stored session after `load`. A finished demo run also retains each session through `retainSession`, because the run writes its sessions after startup.

`GET /v1/high-scores/{sessionId}/game` serves one game's best results for the dialog. `apps/pentix-server/src/game-high-scores.ts` ranks the finished sessions of the game of `sessionId`, keeps the first row of each user, and caps the answer at `GAME_HIGH_SCORE_ROW_COUNT` (`20`). The cap follows the user dedupe, so a user with several rows never shrinks the list below the available users. It answers `gameId`, `type`, and the same five-position entries as the list read. A session of a user that is no longer retained counts as `human` and carries the user id as its name.

The browser right panel defaults to `High scores` and reads the list on the first paint. Its row action is one `...` button with the accessible name `Game scores for <name>`, and a double-click on a stored row opens the same dialog. The two action columns carry no visible header. An AI row uses a neutral gray text gradient. Each stored import refreshes the list even while the rail is visible, so the table already holds the new row when the operator selects it.

The game dialog `GameHighScoreDialog` reads `GET /v1/high-scores/{sessionId}/game?type=both` once per open and keeps the at-most-`20` answer. The shared `AI` checkbox filters those cached rows locally, so it sends no second request. `visibleGameScoreRows` in `apps/pentix-web/src/games/pentix/highScoreRows.ts` is the one filter rule. A game that started from a replay shows `New game` at game over, so the restart action is not read as replaying the same stored game.

`GET /v1/games/{gameId}/replays` serves a replay. `apps/pentix-server/src/game-replays.ts` returns `game` with `width`, `height`, one row-major `0`/`1` line in `board`, and a base64 `pieceIds` string with one byte per id. Each entry of `bestSessions` is a stored human log and carries its `actions` array, and entry `i` belongs to `pieceIds[i]`. A human entry keeps its recorded `T` codes. A statistics-only AI session stays out of `bestSessions`, because it has no per-piece actions. Its replay target supplies the game and opening level. A client replays an action list against the compact game, or it starts a human game on the same piece sequence with `POST /v1/game-sessions` and `game.id`.

The browser client starts one replay of a stored game from the `Play` button of a stored row. `apps/pentix-server/src/replay-targets.ts` answers that start through `GET /v1/high-scores/{sessionId}/replay`, which carries the compact game and the opening level of the stored session result. The body carries no action log, because a log of a long session is the largest value the server holds. The client rebuilds one `PentixGame` from `game.pieceIds` and `game.cells` through `decodePieceIds` and `decodeBoardCells` in `apps/pentix-web/src/api/replayTarget.ts`. `apps/pentix-web/src/games/pentix/useReplayStart.ts` shows one overlay over the board stage while it reads. That overlay shows `Loading…`, then the countdown `3`, `2`, and `1` at `REPLAY_COUNTDOWN_STEP_MS` (`700`) each. The `replay` action of `apps/pentix-web/src/engine/gameReducer.ts` then opens the player session and every rail session on the stored game at that level. Every rail session records its own transient action log and seed column, then sends one AI import when it ends.

A finished replay lands on the stored game. `apps/pentix-server/src/replayed-sessions.ts` holds the score replacement rule, which keeps one result per user per game. A replay that scores higher replaces the older session result and its row. A replay by a human stores the new action log. A replay by an AI user stores statistics and no log. A replay that scores equal or lower stores nothing and answers `200` with `stored` `false`. The rule stores the new result and its row before it deletes the older ones, so a failed write never deletes a result. `GameSessionRepository.delete` and `HighScoreRepository.delete` delete those older rows. `HighScoreService.remove` and `PentixGameLifecycle.forgetSession` keep the memory tables in step. Every rail board of a player board set sends its finished session through the same import with `engineId` and `seedColumn`. A replay body also carries `gameId`. A fresh player game omits it, so the server creates a game for that AI session. The server takes the player from that engine's AI user and applies the replacement rule when a stored game is named.

Both reads take their list from `apps/pentix-server/src/best-sessions.ts`. `rankAllGameSessions` keeps the `game-over` sessions of one game and orders them by score descending, then the earlier achievement date, then the session id. `rankGameSessions` caps that list at `bestSessionCount` for the detail and the replay. The date comes from the high-score row when one exists, and from the UUIDv7 timestamp of the session id otherwise. The parameter defaults to `9` and accepts `1` to `32`.

Every completion path submits a score. `PentixGameLifecycle.advanceSession` submits when a session changes to `game-over`, and `importFinishedSession` submits after it stores the imported game and log. `DemoRunService.playGame` submits after it stores a finished engine session. The service stamps the date through the `highScoreClock` server-context seam, so a test can pin it.

An empty table is rebuilt at startup from stored finished sessions. The backfill uses the UUIDv7 timestamp inside each session id as its achievement date. That date is the session start, so it is an approximation. A session whose id is not a UUIDv7 value is skipped. A table that holds at least one row is not rewritten. The store creates the `high_scores` table when it opens the file. A version `1` file loses its high-score rows in the compact reset, so the backfill finds no finished session and the table stays empty.

## Logging

`packages/pentix-core/src/logging.ts` defines one `ILogger` contract, `LOG_LEVELS`, `LogContext`, `LogRecord`, `createNoopLogger`, and `createMemoryLogger`. `debug`, `info`, and `warn` take a message and an optional `context`. `error` takes a message, the caught value as `unknown`, and an optional `context`. A logger never throws, so a sink failure cannot change a request result or a page event.

`apps/pentix-server/src/logging.ts` implements the contract on Pino. `createPinoLogger` builds one JSON line per call, sends it to a rotating file and, when `writeToStdout` is `true`, to standard output. `messageKey` makes the line carry `message`, the level formatter makes it carry the level name, and the whole context sits under one `context` key. An `Error` becomes `err` with `type`, `message`, and `stack`, and any other value becomes `err` with `type` and the text form. `readLogLevel` reads `PENTIX_LOG_LEVEL` and defaults to `info`.

`createRotatingFileSink` names every file `<stamp>-<fileName>`, where the stamp is the UTC start instant as `yyyyMMdd-HHmmss`. Each factory call opens a new file, and a taken name gains a counter such as `-2`. A line that would push a file past `maxFileBytes` opens the next stamped file. The default is `10485760` bytes. On open and after a rotation the sink lists the folder, keeps its own kind, and deletes the oldest names beyond `maxFileCount`, which defaults to `14`. A name starts with its UTC stamp, so a name sort follows the creation order.

`apps/pentix-server/src/main.ts` builds the server logger over `server.log` and the client sink over `client.log`, both under the resolved `logDirectory`, and passes them through `PentixServerContext.logger` and `PentixServerContext.clientLogger`. A caller without a logger receives `createNoopLogger()`. `createPentixApp` registers one correlation middleware before its routes. The middleware normalizes the `x-correlation-id` request header with `normalizeCorrelationId` from `packages/pentix-core/src/correlation.ts`. It uses the value, or one `v7()` value when the header is absent or invalid. It writes the value to the `X-Correlation-ID` response header and stores it on the context, before the handlers run, so every `404` and `500` answer carries it too. `createPentixApp` writes one `HTTP request` record per request with `method`, `path`, `statusCode`, `durationMs`, and `correlationId`. The level is `error` from `500` up, `warn` from `400` to `499`, and `info` otherwise. Its error handler writes one record with the error value, the method, the path, and the correlation id. `PentixGameLifecycle` records its load counts, each created user, game, and session, and each finished session with its score. `DemoRunService` records a run start, a run end, and a run failure. `HighScoreService` records a failed score write before it rethrows, and `createSqliteStorage` records the open with `dataFile` and `schemaVersion`.

`POST /v1/client-logs` accepts one batch of `LogRecord` values. `api/schemas.ts` bounds the batch to `100` records, a message to `2000` characters, a context to `20` keys of at most `1000` characters, and a stack to `8000` characters. The route documents the optional `x-correlation-id` header. `apps/pentix-server/src/client-logs.ts` maps each record onto the client sink at its own level, adds `source` `client`, the browser `time` as `clientTime`, and the request correlation id, and answers `acceptedRecordCount`.

`apps/pentix-web/src/logging/logger.ts` implements the contract on `loglevel` and a buffer. One named `loglevel` instance per logger holds the level filter, and `setLevel(level, false)` keeps the level out of browser storage. A custom `methodFactory` writes the console line and appends the record, so a call below the level reaches neither. `error` reads `(message, error, context)` and the other levels read `(message, context)`. The logger takes one correlation id for the page life, falls back to `crypto.randomUUID()`, and sends the value in the `X-Correlation-ID` header of every batch. An optional `onRecord` sink receives each kept record, and the page reporter turns each one into a breadcrumb. An optional `onDeliveryFailure` sink receives the first failed delivery, with `false` for a rejected batch and the caught value for a thrown send. The buffer keeps `100` records. A flush at `20` records or after `5000` milliseconds posts one batch with `keepalive`. A `202` clears the batch, and any other outcome drops it and writes one warning. `endpoint.ts` builds the endpoint from `VITE_PENTIX_SERVER_ORIGIN`, and an empty value keeps the page origin.

`apps/pentix-web/src/logging/sentry.ts` implements `ClientErrorReporter` over `@micro-sentry/browser` `7.1.1`. `createMicroSentryReporter` builds one `BrowserMicroSentryClient` only when the DSN holds a value or the caller passes a stub client. It sets the tags `correlationId`, `app`, and `url` once, and `app` holds `pentix-web`. `reportError` and `reportMessage` write the report context into `extra` with one `setExtras` call, so an event carries only its own context. `setPhase` writes the `phase` tag. A `LogRecord` becomes one breadcrumb with the category `log`, the mapped severity, and `data` with the context and the record `time`. Every client call runs inside one `try` block. `clientLogger.ts` builds the one logger and the one reporter, exports `reportFailure`, and reports the one delivery failure of the page at `warn`.

`apps/pentix-web/src/engine/logEvents.ts` holds the record table of the browser game. `describeGameEvent` compares two states and returns one `GameLogEvent` or `undefined`. A phase change wins over a settings change, and a settings change wins over a session level change. `describeDemoBoardEvent` does the same for one demo board. `useGameEventLog` keeps the previous state in a ref and writes the described event from an effect, so the reducer stays pure. That hook also sets the page phase tag when the phase changes. `Game.tsx` and `DemoBoard.tsx` use the hook. `main.tsx` logs the start, calls `reportFailure` from the uncaught `error` and `unhandledrejection` listeners, and flushes once on `pagehide`.

## Next Likely Steps

- add PentixGame history models and durable history endpoints
- add a PostgreSQL repository implementation behind the existing interfaces
- migrate the browser's attract demo onto the shared playback step rules so one module owns the cadence
