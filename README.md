# Pentix

Pentix is a TypeScript reboot of a legacy Delphi Pentix/Tetris project. Two applications share the same game-domain code:

- `PentixServer`: the backend responsible for users, Pentix games, and Pentix game history
- `Pentix` browser application: the client that renders the board, the statistics popup, the level selector, the attract demo, and the parallel demo boards in the browser

Both applications consume `packages/pentix-core`, which holds the piece catalog, the board and session snapshots, and the shared gameplay and demo engines.

## Glossary

The canonical glossary lives in [GLOSSARY.md](./GLOSSARY.md). It defines `Mino`, `Piece`, `Board`, `BoardCell`, `Level`, `Tick`, `PentixGame`, `PentixGameSession`, `User`, `Next piece`, and every other term the codebase uses, with the code name and the words to avoid for each term.

## Repository Layout

```text
apps/
  pentix-server/   Server with game/session lifecycle and gameplay APIs
    src/storage/   Engine-agnostic repositories (in-memory and SQLite)
  pentix-web/      Browser gameplay client (board, HUD, controls, attract demo, demo boards)
packages/
  pentix-core/     Shared Pentix domain primitives, gameplay and demo engines
delphi/
  Tetris.pas       Legacy Delphi source used as the migration reference
docs/
  foundation.md    Notes about the current architecture
  demo-engine-task.md  The shared brief for AI-authored demo engines
  decisions/       Index of the archived decision records
  agent-skills.md  The skills each agent carries, with the source of each one
scripts/
  update-agent-skill.ps1  Refresh one ported skill from its upstream repository
GLOSSARY.md        Canonical vocabulary: one entry per term, with its code name
openspec/
  specs/           One spec per capability: requirements and scenarios
  changes/         Proposed changes and the archive of shipped ones
```

The decision records are indexed in [docs/decisions/README.md](./docs/decisions/README.md).

## Current Scope

The codebase currently includes:

- a `PentixServer` implemented with Node.js and TypeScript. It has user management, game creation, session start, next-piece, and gameplay (move/rotate/tick/drop) endpoints. It persists users, games, and sessions through engine-agnostic repositories. It also has on-demand demo batches (`POST /v1/demo-runs`, `GET /v1/demo-runs/{id}`). A batch plays every registered demo engine in the background and ranks them by points, lines, pieces, and planning time. Every registered demo engine owns an AI user, and each finished demo session is stored as an action log. Every finished session also submits one high-score row. `GET /v1/high-scores?type=ai|human` serves one table from memory.
- a shared `pentix-core` package with:
  - `Piece`
  - `Offset`
  - Delphi-compatible rotation behavior
  - the full legacy piece catalog with stable numeric IDs and simplified keys
  - `Board` and `BoardCell`
  - serializable `User`, `PentixGame`, and `PentixGameSession` snapshots
  - the compact codecs `encodeBoardLine`, `decodeBoardLine`, `encodeBoardCells`, `decodeBoardCells`, `encodePieceIds`, and `decodePieceIds`. They run with no Node `Buffer` type, so the browser client can decode the same values that the server writes
  - a shared gameplay engine for movement, rotation, gravity ticks, hard drop, line clearing, scoring, and leveling
  - the demo-engine contract, the validating registry, and nine built-in engines. The contract is one `<engine-id>-demo-engine.ts` module per engine. The module plans from the visible board, the active piece's reachable orientations, and its rotation point. It returns a replayable `L`/`R`/`C`/`A`/`H` action log. That log may end with one post-drop side-step, the engine's last-tick move. The plan uses that move only for pockets that a straight drop cannot reach. The nine built-in engines are the classic `delphi5` and `random`, followed by the seven AI-authored `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, and `qwen-4-max` engines. The shared authored-plan adapter wraps each authored engine, and the `<vendor>-<version>[-<variant>]-<mode>-demo-engine.ts` grammar names it
  - the compact session action log and its deterministic replay
- a browser gameplay client that plays a local session against the shared engine. The board has the next-piece preview, the title-less statistics line, and the pieces statistics popup. A name line sits above the title-less statistics line. The name line holds the placeholder `Player01` while a player game runs. Otherwise the name line holds the name of the demo engine that owns the board. The board also has the ten-button level selector, the rotation and next-piece settings, and the pause/restart controls. An attract demo runs whenever no player game is active, and it cycles as one board set. The main panel holds its finished demo until every rail board ends and the game-over delay runs. Space starts the next cycle at once. The attract demo starts on the `delphi5` engine. It keeps the engine that a double-click brings to the main board, even across player games and restarts. The attract demo opens every demo session with one settled mino on the row before last (a random column). That mino stays until its row is cleared. A demo-board rail also sits beside the board. The rail holds one board per registered demo engine, capped at the rail's `12` slots. The nine built-in engines fill `demo-slot-1` to `demo-slot-9`. Each board has its engine's name at the head, beside an `i` icon that reveals the name and description together. Its primary statistics stay on one line as `S`/`L`/`P`. A `Game over` overlay covers a finished board and repeats the final score, lines, and pieces. Each board is seeded the same way. Each board replays that engine's action log as a gravity tick every interval with one action halfway through it. A hard drop restarts that beat, so the dropped piece side-steps half a tick later and rests a full tick before the next piece appears. Each board starts in parallel with a new main session. Each board shares the player's piece sequence, while it keeps its own session, statistics, and piece index. Each board follows the level chosen while the attract demo runs. Double-clicking a demo board during the attract demo exchanges it with the main board. Then the clicked session and its engine take the main board, and the previous main session takes that rail slot

The following are intentionally not implemented yet:

- durable history endpoints
- a PostgreSQL repository implementation (the interfaces make it a later drop-in)
- multiplayer orchestration beyond sharing one game's piece sequence
- the connection between the browser client and `PentixServer` — the client plays a local session and records no action log

## Server API

With the server running, the API reference is at `/docs` (Swagger UI with **Try it out**) and its OpenAPI 3.1 document at `/openapi.json`. The default origin is `http://127.0.0.1:3100`, and `PENTIX_SERVER_HOST`/`PENTIX_SERVER_PORT` change it. The console loads its stylesheet and bundle from this server under `/docs/swagger-ui-dist/*`, so it needs no CDN or internet access. A request that sends a body without a JSON content type is answered with `415 Unsupported Media Type` and a `{ message }` body.

Every API endpoint carries the `/v1` major-version prefix. A path without the prefix, or with an unknown version such as `/v2`, answers `404 Not Found` with the not-found envelope. The two documentation endpoints stay outside the prefix at `/docs` and `/openapi.json`. The document reports the API version `1.0.0` in its `info.version` field.

- `POST /v1/users` creates a `User` with a UUIDv7 `id`, a required non-empty `name`, and a `type` of `human` or `ai`. A client-created user is always `human`. The server seeds one `ai` user for every registered demo engine, with that engine's id in `engineId`. The server rejects a duplicate name (compared case-insensitively after trimming) with `409 Conflict`.
- `GET /v1/users` lists retained users as `{ "users": [...] }`, including the seeded AI users. A client filters on `type` to read only human users.
- `GET /v1/users/{id}` returns a single retained user, whether human or AI.
- `POST /v1/games` initializes a `PentixGame` with a UUIDv7 ID, an optional name, an empty default board, and at least two catalog piece IDs. The body carries `id`, `name`, `width`, `height`, `cells`, `availablePieceIds`, and `pieceIds`. Both id lists carry base64 with one byte per id, and the body carries no board snapshot.
- `POST /v1/game-sessions` starts a `PentixGameSession` for a required `userId` that references a retained user. An omitted, null, or empty `gameId` creates a game. A supplied UUIDv7 reuses an existing game. Sessions use `id`, `gameId`, `userId`, and a zero-based `nextPieceIndex`. Every game-session operation returns the same compact body: `id`, `userId`, `gameId`, `status`, `width`, `height`, `cells`, `statistics`, `activePiece`, `nextPieceKey`, and `nextPieceIndex`. `cells` carries one base64 byte per cell, so byte `0` is an empty cell and byte `pieceId + 1` is a settled cell of that catalog piece. The body carries no board snapshot and no JSON number array. The game replay keeps its `0`/`1` board line, because its reader needs occupancy only.
- `POST /v1/game-sessions/{id}/next-piece` promotes the preview to the active piece, advances the cursor, extends the parent game's piece sequence when needed, and returns the updated session.
- `POST /v1/game-sessions/{id}/move` shifts the active piece left or right (`{ "direction": "left" | "right" }`).
- `POST /v1/game-sessions/{id}/rotate` rotates the active piece with Delphi near-wall kicks (`{ "direction": "clockwise" | "counterclockwise" }`).
- `POST /v1/game-sessions/{id}/tick` steps gravity. When the piece cannot move down, it locks, clears lines, scores, levels, and spawns the next piece.
- `POST /v1/game-sessions/{id}/drop` scores by fall distance and moves the piece to its lowest position without locking. The following tick locks it.
- `POST /v1/demo-runs` starts a demo batch in the background and answers `202 Accepted` with the run's snapshot. The optional body carries `{ "gameCount": <integer> }`, the number of games to play. That value is `1` by default and `256` at most. The server rejects any other value with `400 Bad Request`. Every engine registered in the shared demo-engine registry competes in every game. Each engine plays its own demo session, created from one shared `PentixGame`. So all engines face the same piece sequence.
- `GET /v1/demo-runs/{id}` reports the run: `status` (`queued`, `running`, `completed`, `failed`), `gameCount`, `completedGameCount`, `engines`, and `games`. `engines` holds one line per engine, ordered winner to loser by `totalPoints`, then `totalLines`, then `totalPieces`, then the shorter `playingTimeMs`, then the engine id. Each line carries `engineId`, `name`, the three `total*` sums, `playingTimeMs`, and `playingTimePer1000PiecesMs`, which is the planning time per `1000` placed pieces. That rate is `null` when `totalPieces` is `0`. A line carries no engine `description`. `games` holds one entry per finished game, so its length equals `completedGameCount`. Each entry carries the zero-based `index`, the stored game `id`, and its own `standings`. A game's `standings` is ordered by that game's `points`, then `lines`, then `pieces`, then the shorter `playingTimeMs`, then the engine id. A row carries `engineId`, `points`, `lines`, `pieces`, and `playingTimeMs`, and it carries no engine name and no rate. The `202` answer already lists the engines with zero totals, and `games` stays empty until the first game ends. There is no UI for runs. The run record lives in server memory only, the `32` most recent completions stay readable, and a restart forgets the run id. Each game and each engine's finished session log is durable in the configured store.
- `GET /v1/high-scores?type=ai|human` returns `{ "type": "...", "scores": [...] }` from memory. A missing or bad `type` answers `400 Bad Request` with one fixed message. Each entry is one array of four positions and carries no property name. Position `0` is the session id as its UUIDv7 string, and position `1` is the name. Position `2` is the score, and position `3` is the achievement date as base64 of its `6`-byte big-endian Unix millisecond count. The compact entry holds `62` characters against `118` for the former object. `encodeTimestamp` and `decodeTimestamp` in `packages/pentix-core/src/compact-values.ts` convert that value, and the count comes from `millisFromUtcDate`. The table keeps the best `1000` rows for AI users and the best `1000` rows for human users. A finished session enters its table once, and its score comes from `statistics.score`. Every `achievedAt` value is a UTC date string of `24` characters in the form `YYYY-MM-DDTHH:mm:ss.sssZ`, and the store rejects any other form. The order is score descending, then the earlier `achievedAt`, then the session id, and two dates compare as instants.
- `GET /v1/high-scores/{sessionId}` returns one row with `sessionId`, `name`, `score`, `achievedAt`, `type`, `gameId`, `statistics`, and `bestSessions`. `statistics` carries `score`, `level`, `clearedLines`, `blocks`, and `actions`, and it carries no `pieceCounts`. The body carries no `game`. `bestSessions` holds the best finished sessions of the same game, at most `bestSessionCount` entries. That count is `9` by default and accepts `1` to `32`. Each entry carries `sessionId`, `userId`, `name`, `type`, `score`, `clearedLines`, `blocks`, and `achievedAt`, and it carries no `actions`, no `engineId`, no `level`, and no `seedColumn`. The list orders by score descending, then the earlier date, then the session id. A missing row, a missing log, a bad id, or a bad count answers `404` or `400` with one fixed message.
- `GET /v1/games/{gameId}/replays` returns `game` and `bestSessions`. `game` carries `id`, `name`, `width`, `height`, `board`, and `pieceIds`. `board` is one row-major line of `0` and `1` characters, and `pieceIds` is base64 with one byte per id. `bestSessions` holds the best finished sessions of that game with the same order and count as the detail. Each entry carries `sessionId`, `userId`, `name`, `engineId` when the user has one, `type`, `level` and `seedColumn` when the log has them, `score`, `clearedLines`, `blocks`, `achievedAt`, and `actions`. `actions[i]` applies to `pieceIds[i]`. An AI entry omits every `T` code, and demo playback adds those ticks. A human entry keeps every recorded `T` code. The client replays an action list against `game`, or starts a human game with `POST /v1/game-sessions` and `game.id`. An unknown game answers `404` with one fixed message.
- `POST /v1/client-logs` writes one browser log batch. The body carries `records` with `1` to `100` entries. Each entry carries `time` as a UTC date string, a `level` of `debug`, `info`, `warn`, or `error`, and a message of `1` to `2000` characters. It carries an optional `context` of at most `20` keys and an optional `error` with a name, a message, and an optional stack. A valid batch answers `202 Accepted` with `acceptedRecordCount`. A batch outside a limit answers `400 Bad Request` and writes no record.

Scoring follows [Demo/Pentix/Main.pas](./delphi/Demo/Pentix/Main.pas): a lock scores `points × level`, a drop scores `points × (height − row) × level ÷ 10`, a cleared line scores `lineIndex × (10 + (height − row)) × level`, and emptying the field awards a `1000`-point bonus. Level increases every 30 locked pieces up to level 9.

`PentixServer` persists users, games, sessions, and high scores through repository interfaces in `apps/pentix-server/src/storage/`, so neither the HTTP layer nor the lifecycle references a storage engine. `startPentixServer` defaults to in-memory repositories for deterministic tests. `npm run start:server` reads `apps/pentix-server/settings.json`, which holds the two storage paths and the log path: `dataFile` (`C:\db\pentix\pentix.db`), `backupDirectory` (`C:\db\Backups\pentix`), and `logDirectory` (`../../logs`). The data file sits outside the working copy. The settings module resolves the settings file from its own module URL, so the working directory does not decide which file the loader reads. `PENTIX_SERVER_SETTINGS_FILE`, `PENTIX_DATA_FILE`, `PENTIX_BACKUP_DIRECTORY`, and `PENTIX_LOG_DIRECTORY` override the file, and an environment value wins over a file value. A settings file without `logDirectory` still loads, and its log path defaults to `logs` two folders above the settings file. A missing, unreadable, or invalid settings file fails startup with a `SettingsError` that names the file. The server writes its startup facts through the logger. Users, games, sessions, and high scores live in separate tables. The store writes the schema version `2` into `PRAGMA user_version`. A compact game row holds `width`, `height`, one row-major `0`/`1` board line, and both piece id lists as base64 bytes. A compact session row holds its optional opening `level`, its optional demo `seed_column`, and one `actions` field. The `actions` field holds one action string per played piece, joined by `|`. There is no soft-drop action. A demo action string holds no `T` code, and a human action string keeps every recorded code. A user row also stores its `type` and its optional `engine_id`. The loader joins each session with its game row, attaches the game piece id at the same index, and expands a demo row through `expandCompactDemoSessionLog`. Sessions are reloaded at startup by replaying those actions through the deterministic shared engine. **A version `2` open drops the game, session, and high-score tables of an older file.** User rows survive, and the user column migration still runs. Run `npm run backup:server` before the upgrade, because the reset is one way. An earlier build cannot read a version `2` file. A high-score table holds the best `1000` rows per user type, and the server keeps it in memory. The server loads it once at startup and updates it after every finished session. An empty table is rebuilt from stored finished sessions. Retained state is loaded at startup, a missing database file starts empty, and a corrupt database file fails startup with a clear error. SQLite opens the file in write-ahead logging mode with `synchronous=NORMAL`, then reads both settings back. The store can create `pentix.db-wal` and `pentix.db-shm` beside the data file. A crash or power loss can lose the most recent commits, and the database stays consistent. Gameplay and next-piece requests are state-changing and not idempotent, so clients must not blindly retry a successful-looking request after an uncertain network failure.

## Logging

`packages/pentix-core/src/logging.ts` holds one `ILogger` contract for the server and the browser client. `debug`, `info`, and `warn` take a message and an optional `context`. `error` also takes the caught value, and that value may be `unknown`. A logger never throws, so a failed sink cannot change a request or a page.

The server implements the contract on Pino. Each start opens one new file per record origin, for example `logs/20261130-100000-server.log` and `logs/20261130-100000-client.log`. The stamp is the UTC start instant in `yyyyMMdd-HHmmss` form. A taken name gains a counter, such as `-2`. Each line is one JSON object with `level`, `time`, `service`, `message`, and the optional `context` and `err`. The same line also reaches standard output.

A file rotates at `10` MiB, and the folder keeps the newest `14` files of each kind. `PENTIX_LOG_LEVEL` sets the lowest level, and it accepts `debug`, `info`, `warn`, and `error`. The default is `info`. `PENTIX_LOG_DIRECTORY` moves the folder.

The server writes one record per HTTP request, at the level of the response status. It also records its startup facts, a finished session, a demo run start and end, a failed demo run, and a failed high-score write. Every response carries the request correlation id in `X-Correlation-ID`, and every record of that request carries the same value as `correlationId`.

The browser logger implements the contract on `loglevel` `1.9.2`. `loglevel` holds the level filter and calls the console, and one custom `methodFactory` writes each record into a bounded buffer. The buffer keeps `100` records. A flush at `20` records or after `5000` milliseconds posts one batch to `POST /v1/client-logs` with `keepalive`, and a `202` clears the batch. Any other outcome drops the batch and writes one warning. An optional `onDeliveryFailure` sink receives the first failure of the logger. `VITE_PENTIX_SERVER_ORIGIN` names the server origin, and an empty value means the page origin.

`apps/pentix-web/src/logging/clientLogger.ts` holds the one page logger and the one error reporter. The logger takes one correlation id for the page life, and every batch carries that value in the `X-Correlation-ID` header. The server writes the same value into each client file line. The client records its start, the two global errors, and each game phase change. It also records the game-over result, each settings change, each level change, the statistics popup, each finished demo board, and each demo board swap.

`apps/pentix-web/src/logging/sentry.ts` holds the error reporter. `createMicroSentryReporter` builds one `BrowserMicroSentryClient` from `@micro-sentry/browser` `7.1.1` when `VITE_PENTIX_SENTRY_DSN` holds a value. An empty value builds no client, so the page sends no event. Every event carries the tags `correlationId`, `app`, `url`, and the last game phase. The `app` tag holds the value `pentix-web`. The report context reaches `extra`, and each kept record becomes one breadcrumb with the category `log`. `VITE_PENTIX_SENTRY_ENVIRONMENT` names the Sentry environment.

`reportFailure` writes one log record and reports the same caught value, so an event keeps the original stack. A failed client log delivery writes one `Client log delivery failed` event, because that batch leaves no server trace.

## Commands

- `npm run build`: build the shared core, server, and web app
- `npm run start:server`: build and start PentixServer. It persists to the `dataFile` of `apps/pentix-server/settings.json` (default `C:\db\pentix\pentix.db`). Open `http://127.0.0.1:3100/docs` for the API reference
- `npm run backup:server`: build the core and the server, then write one consistent copy of the data file into the `backupDirectory` of `apps/pentix-server/settings.json` (default `C:\db\Backups\pentix`) as `<yyyyMMddHHmm>-pentix.db`, named by the UTC minute. The run works while the server runs. An existing backup file is never replaced, and the run exits `1` when another file holds that name
- `npm run dev:web`: run the browser app with Vite
- `npm run test`: verify shared primitives, game/session lifecycle behavior, server APIs, and the browser reducer, engine, and demo planner
- `npm run lint`: run ESLint across the repository
- `powershell -NoProfile -File scripts\ste-lint.ps1 [-Change <name>] [-Path <file,...>]`: run the STE linter in one pass. With no option it lints the shipped documents and specs. `-Change` adds one change folder, and `-Path` adds named files

## Legacy Notes

The piece catalog is ported from [Tetris.pas](./delphi/Tetris.pas). It keeps stable numeric IDs and Delphi geometry, and it uses single simplified keys such as `1Line`, `3Corner`, and `5RMir`. The `bi*` TypeScript identifiers and the duplicate `name` field are not part of the shared contract. Most pieces occupy `(0, 0)` as the rotation-center mino. One known exception is `5Corner`, whose legacy Delphi offsets rotate around an empty origin. This repository intentionally preserves that behavior for parity with the original code.

More detail about the current architecture lives in [docs/foundation.md](./docs/foundation.md).
