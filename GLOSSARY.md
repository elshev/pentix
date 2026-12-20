# Pentix Glossary

This file is the single source of truth for Pentix vocabulary. `README.md` links here instead of repeating the terms.

Use these rules when you write code, a spec, a document, or a commit message:

- Use a code name in code and in a spec that cites the code.
- Use the plain term in prose.
- Use one term for one thing. Do not invent a synonym.
- Keep the `Count` suffix on every count value. Write `gameCount`, not `games`.

Each entry gives the term, the code name in parentheses, a definition, and the words to avoid.

## Game objects

**User** (`User`) — A registered player. A `User` has a UUIDv7 `id`, a required non-empty `name`, and a `type` of `human` or `ai`. An AI user also carries the `engineId` of the demo engine that owns it. Only a human user with a password credential can log in.
Avoid: player, account, profile.

**User type** (`UserType`) — The value `human` or `ai` that states whether a user is a person or a demo engine. The user field is `type`, and `createUser` defaults it to `human`.
Avoid: role, kind, user flag.

**Admin flag** (`isAdmin`) — The boolean field of a `User` that marks an operator. `createUser` defaults it to `false`, and the SQLite column `users.is_admin` stores `0` or `1`. Every user JSON answer carries the field. No request sets it to `true`, so an operator runs `UPDATE users SET is_admin = 1 WHERE id = '<userId>'` on the data file. The browser carries the field in `AuthUser` and shows it in no control.
Avoid: role, privilege, superuser.

**User settings** (`UserSettings`) — One JSON document per user, stored in the `user_settings` row and read or replaced through `GET /v1/users/{id}/settings` and `PUT /v1/users/{id}/settings`. The stored default is `{}`, which means `DEFAULT_USER_SETTINGS`: AI rows hidden, counterclockwise rotation, next piece hidden, and starting level `9`. The document holds `highScores.showAi`, `game.rotateDirection`, `game.startingLevel` (a `0`-`9` integer), and `game.showNextPiece`.
Avoid: preferences, profile, config.

**User settings snapshot** (`UserSettingsSnapshot`) — The pair `{ settings, updated }` that the settings resource answers. `updated` is the UTC date of the last replace, or `null` for a user with no row or a row written before the column.
Avoid: settings version, settings stamp, settings record.

**Settings cache** (`pentix.settings.<userId>`) - The browser copy of one signed-in user's settings snapshot, stored in `localStorage`. A page open reads the server first and uses this copy only when that read fails.
Avoid: local settings, offline settings, settings backup.

**Cached profile** (`pentix.auth.profile`) - The browser copy of the last accepted `AuthUser`, the session expiry, and a token fingerprint. The value holds no token. It counts only while its fingerprint equals the stored auth token and its expiry is in the future, and a `401` deletes it with the token.
Avoid: saved user, offline user, remembered account.

**AI user** — The `User` row that one registered demo engine owns. It has `type` `ai` and an `engineId`, and every demo session it plays names it as `userId`.
Avoid: bot user, engine account, demo user.

**Game** (`PentixGame`) — A reusable game definition. A game has a board size, a set of available piece IDs, and a theoretically infinite piece sequence.
Avoid: match, round, board.

**Session** (`PentixGameSession`) — One play of one `PentixGame` by one `User`. Different users can play the same game in different sessions. A login session is a different thing, and the code names that value `AuthSessionView` or `ResolvedAuthSession`.
Avoid: game, run, attempt.

**Session status** (`GameSessionStatus`) — The value `active` or `game-over`.
Avoid: state, phase.

**High score** (`HighScoreEntry`) — One finished session reduced to the values of a high-score table: `sessionId`, `userId`, `name`, `type`, `score`, and `achievedAt`. The `type` is `ai` or `human`, and each table keeps the best `1000` rows of its type.
Avoid: best score, leaderboard row.

**Score surface** — The parts that the high-score panel and the game high-score dialog share. The `ScoreFilter` component holds the `AI` checkbox. `ScoreStateLine` holds the state line, and `scoreStateTexts.ts` holds its texts and `scoreStateLine`. `scoreAnswerRequest` in `apps/pentix-web/src/games/pentix/useScoreRead.ts` builds the request of one read. The message `Loading game high scores…` has one owner there, so the overlay and the dialog line cannot drift.
Avoid: score widget, table chrome, read wrapper.

**High-score detail** (`HighScoreDetail`) — One high-score row with its session `statistics`, its `gameId`, and the score statistics of the best finished sessions of that game. `GET /v1/high-scores/{sessionId}` returns it. Each best-session entry carries `sessionId`, `userId`, `name`, `type`, `score`, `clearedLines`, `blocks`, and `achievedAt`, and it carries no action strings. The list orders by score descending, then `achievedAt`, then the session id. Read the `Game replay` term for the stored game and the actions.
Avoid: score card, score page, row expansion.

**Compact high-score row** — One entry of the `GET /v1/high-scores` list. It is one array of five positions. Position `0` is the session id as a UUIDv7 string. Position `1` is the name, and position `2` is the score. Position `3` is the achievement date as base64 of its `6`-byte big-endian Unix millisecond count. Position `4` is the user type, `human` or `ai`. `encodeTimestamp` and `decodeTimestamp` in `packages/pentix-core/src/compact-values.ts` convert the date. The entry carries no property name.

**High-score panel** (`RightPanel`) — The right column of the game screen. A toggle offers `Demo boards` or `High scores`, an `Engines` button opens the demo-engine chooser, and exactly one panel shows at a time. `High scores` is the default and reads on the first paint. The hidden panel stays mounted, so the rail keeps auto-playing. The table lists every row of one `GET /v1/high-scores` read plus the current-player row, and its `AI` checkbox selects `type=human` or `type=both`. Each stored row carries one `...` button and one `Play` button, and a double-click on the row opens the same game high scores as the `...` button. The `Play` button starts the replay of that row's game. The two action columns carry no visible header. An AI row uses a gray text gradient. A running player game disables both buttons, because a replay would replace the session that the player watches.
Avoid: score board, leaderboard panel, tab bar.
Avoid: score tuple, short row.

**Current-player row** (`currentRow`) — The one table row of the running player session. `Game.tsx` builds it while the session holds a played piece. `withCurrentPlayerRow` in `apps/pentix-web/src/games/pentix/highScoreRows.ts` places it before the first row with a lower score. The row carries the session id, the signed-in user name or `Player01` for a guest, the current score, a UTC date, and the type `human`. Its name cell ends with ` (you)`, and its row carries `scores__row--current` and `aria-current`. A stored row of the same session id replaces it.
Avoid: player row, own row, highlight row.

**Latest score row** (`latestHumanSessionId`) — The human row of one answer with the greatest `achievedAt`, and the smaller session id when two rows share a date. `latestHumanSessionId` in `apps/pentix-web/src/api/highScores.ts` returns its session id, or `undefined` when the answer holds no human row. The table marks that row with `scores__row--latest` and the title `Latest score`, so the run that ended last stands out from the stored rows.
Avoid: last row, best row, newest row.

**Game high scores** (`GET /v1/high-scores/{sessionId}/game`) — The best finished sessions of one game, ranked by score descending, then `achievedAt`, then the session id. The read keeps one row per user, which is that user's best result, and caps the list at `GAME_HIGH_SCORE_ROW_COUNT` (`20`). The response carries `gameId`, `type`, and five-position entries. `buildGameHighScores` in `apps/pentix-server/src/game-high-scores.ts` builds it.
Avoid: game leaderboard, game table, per-game scores.

**Game high-score dialog** (`GameHighScoreDialog`) — The modal dialog that lists one game's `Game high scores`. A `...` button on a stored row, or a double-click on the row, opens it. It renders through the `Modal` view. It carries the `Game high scores` heading, a `Close` button, the shared `AI` checkbox, and the same rank, name, score, and date columns as the panel. It reads `type=both` once per open and filters the cached rows locally when the checkbox changes. Its header carries one `Play` button, because every row names one game and one replay serves them all. It holds no current-player row. `useGameHighScores` in `apps/pentix-web/src/games/pentix/` owns its read and keeps the `gameId`.
Avoid: popup, dropdown, game panel.

**Modal view** (`Modal`, `modalStore`) — The one popup layer of the page. A popup renders through `Modal` in `apps/pentix-web/src/modal/Modal.tsx`, so the popup is modal by default. The layer carries the overlay, the card, `role` `dialog`, `aria-modal`, and the heading label. It also carries the focus entry, the Tab trap, the Escape close, and the focus return. `modalStore.ts` holds the open order, the `modalCount`, and the `topId`, and Escape closes the topmost open view only. While `modalCount` is above zero, `readGameKey` answers no action, so Enter and Space start nothing behind the popup.
Avoid: dialog box, window, popup.

**Pause overlay** (`PauseOverlay`) — The card over the board stage while the phase is `paused` or `demo-paused`. It carries the title `Paused` or `Demo paused`, the `Resume` button with the `Resume (Space)` tooltip, and the hint line `Space resumes · Ctrl pauses`. When the signed-in user has `isAdmin` `true`, the card also shows the compact board of the main session. In `demo-paused`, that admin board shows the `Demo replay` cursor state, with `<`, `<<`, `>`, and `>>` controls below it. A `Copy state` and a `Copy AI task` button below those controls copy the `Demo copy texts`. `Control` toggles the pause, and `Space` resumes a paused game. The pieces statistics popup hides the card.
Avoid: pause dialog, pause screen, resume modal.

**Loading overlay** (`LoadingOverlay`, `beginLoading`) — The app-wide layer over the page while at least one load runs. `beginLoading(message)` raises the load count and answers the stop function, and the last stop hides the layer. The layer carries `role` `status` and `aria-live` `polite`, blocks pointer input, and pauses no game timer. The store lives in `apps/pentix-web/src/loading/loadingStore.ts`.
Avoid: spinner, splash screen, progress bar.

**Loading spinner** (`loading-overlay__spinner`) — The rotating ring inside the `Loading overlay`. It carries `aria-hidden` with the value `true`, because the overlay message carries the status. The ring stops when the layer hides, and it pauses no game timer.
Avoid: spinner icon, loader, throbber.

**Game replay** (`GameReplay`) — One stored game with the best finished sessions of that game and their per-piece action strings. `GET /v1/games/{gameId}/replays` returns it. `game.board` is one row-major `0`/`1` line, `game.pieceIds` is base64 with one byte per id, and entry `j` of `bestSessions[i].actions` applies to `game.pieceIds[j]`. The list orders by score descending, then `achievedAt`, then the session id, and `bestSessionCount` caps it.
Avoid: replay file, playback page.

**Replay target** (`ReplayTarget`) — The compact game of one stored high-score row, with the opening level of that row. `GET /v1/high-scores/{sessionId}/replay` returns it through `buildReplayTarget` in `apps/pentix-server/src/replay-targets.ts`. The body holds `sessionId`, `game`, and the optional `level`, and it holds no action log. `game.pieceIds` holds the whole piece sequence and `game.cells` holds the opening board. The read answers from lifecycle memory and changes no row.
Avoid: replay file, replay payload, game dump.

**Score replacement** (`recordReplayedSession`) — The rule that one user keeps one result per game. A finished replay of a stored game is stored when that user holds no finished session of that game. A higher score replaces the older session, so the server stores the new log and its row and then deletes the older log and row. A lower score stores nothing. An equal score also stores nothing, and the answer then carries `stored` `false`. The rule lives in `apps/pentix-server/src/replayed-sessions.ts`.
Avoid: overwrite, dedupe, prune.

**Replay cycle** (`ReplayCycle`) — The one board set that replays a stored game. `GameState.replay` holds its `gameId` and `level` while the cycle runs. Every demo board of the cycle records its own action log and imports it when its session ends. A `start`, a `restart`, and a `demo` build a board set with no replay value, and the rail then records nothing.
Avoid: replay run, replay session, replay mode.

**Replay overlay** (`ReplayOverlay`) — The one surface over the board stage between a press of `Play` and the first piece. It shows `Loading…` while the replay read runs, then the countdown `3`, `2`, and `1` at `REPLAY_COUNTDOWN_STEP_MS` (`700`) each. The game starts when the countdown leaves `1`, so no key press is needed, and `Escape` ends the overlay and starts nothing. It carries `role` `status`, and it pauses no game timer.
Avoid: splash screen, countdown dialog, loading layer.

**Compact game row** (`games`) — One `games` row of the SQLite store. It holds `id`, `name`, `width`, and `height`. It also holds one row-major `0`/`1` board line and both piece id lists as base64 bytes, with one byte per id. The board line holds occupancy only, so a reloaded occupied cell carries no piece key.
Avoid: JSON game row, board blob, piece snapshot.

**Compact session row** (`game_sessions`) — One `game_sessions` row of the SQLite store: `id`, `user_id`, `game_id`, the optional opening `level`, the optional demo `seed_column`, and one `actions` field. A human row holds one action string per played piece in `actions`, joined by `|`. An AI row holds its `status` and its `statistics` JSON, and its `actions` field is empty. The loader reads the piece ids from the joined game row.
Avoid: pieces column, JSON session row, action list.

**Game session engine** (`GameSessionEngine`) — The stateless shared engine that provides `move`, `rotate`, `tick`, and `drop`. It returns new values and never mutates its inputs.
Avoid: gameplay engine, game engine, server engine.

## Board and pieces

**Board** (`Board`) — The rectangular playfield. The default size is `12` columns by `22` rows (`DEFAULT_BOARD_SIZE`).
Avoid: grid, field, playfield.

**Board cell** (`BoardCell`) — One cell of the board. A cell has `isOccupied` and an optional `pieceKey`.
Avoid: square, tile, slot.

**Board snapshot** (`BoardSnapshot`) — An immutable JSON-safe copy of the board that the server and the client can send.
Avoid: dump, serialized board.

**Cell value** (`cells`) — The compact board form of a game or session body. It holds base64 with one byte per cell, where byte `0` is an empty cell and byte `pieceId + 1` is a settled cell of that catalog piece. The codecs live in `packages/pentix-core/src/compact-game.ts`.
Avoid: board blob, cell map, cell string.

**Mino** — One square of a piece.
Avoid: block, cell, box, square.

**Hole** (`holeCount`) — An empty board cell with at least one mino above it in the same column. The covering mino does not need to be adjacent.
Avoid: covered cell, buried cell.

**Hole stack** (`holeStackCount`) — The count of minos above one hole in its column. The minos do not need to be contiguous.
Avoid: hole depth, cover height.

**Well cell** — An empty cell with occupied minos or board walls on the left and right, and no mino directly above it.
Avoid: shaft, gap cell.

**Well column** — A maximal vertical run of consecutive well cells in one column.
Avoid: well shaft, well line.

**Shallow well** (`shallowWellCount`) — A well column of exactly two cells. `shallowWellCount` counts shallow well columns, so one shallow well adds `1`.
Avoid: two-deep well, small well.

**Deep well** (`deepWellCellCount`) — A well column of three or more cells. `deepWellCellCount` adds `N - 2` for a deep well column of length `N`. It equals the count of well cells with at least two well cells directly above.
Avoid: deep gap, well bottom.

**Gap count** (`gapCount`) — `holeCount` plus `deepWellCellCount`. A cell that is both a hole and a deep well cell adds `2`. A shallow well adds no gap.
Avoid: hole total, gap total.

**New gap count** (`newGapCount`) — The `gapCount` of the result board minus the `gapCount` of the input board. It is the opposite of `gapDecreaseCount`. A positive value counts the gaps that appear. A negative value counts the gaps that disappear.

**Gap decrease** (`gapDecreaseCount`) — The `gapCount` of the input board minus the `gapCount` of the result board. A positive value counts the gaps that disappear after the placement. A negative value counts the gaps that appear.
Avoid: gap delta, gap loss.

**Piece density** (`pieceDensityCount`) — The contact score of one placement. A surviving piece cell adds its count of orthogonal non-empty neighbours, and a cleared piece cell adds `4`. A cell outside the board counts as non-empty. The maximum is `4 × minoCount`.
Avoid: remaining density, contact score.

**Piece** (`Piece`) — A Pentix figure that contains from 1 to 5 minos. A piece has a single `key` and no `name`. The class exposes `minoCount`.
Avoid: block, shape, figure, tetromino.

**Piece key** (`PieceKey`) — The stable simplified key of a piece, for example `3Corner` or `5RMir`. The legacy Delphi `bi*` keys are not part of the contract.
Avoid: piece name, piece type.

**Piece definition** (`PieceDefinition`) — One catalog entry. It carries the stable numeric `id`, the `key`, the `colorName`, the `rotationMode`, and the `offsets`.
Avoid: piece record, block description.

**Piece catalog** (`PIECE_CATALOG`) — The 29 pieces ported from the legacy Delphi `Tetris.pas`. The numeric IDs are stable.
Avoid: block list, piece table.

**Offset** (`Offset`) — A cell position relative to the rotation point of its piece, held as `x` and `y`. The name replaces the Delphi `Ofs`.
Avoid: coord, delta, cell offset.

**Board position** (`BoardPosition`) — A cell position on the board, held as `row` and `column`. An offset is relative to a piece, and a board position is absolute.
Avoid: point, coordinate, location.

**Rotation point** — The mino or empty cell that a piece rotates around. Most pieces occupy `(0, 0)`. The `5Corner` piece rotates around an empty `(0, 0)` for legacy parity.
Avoid: pivot, center, origin point.

**Rotation mode** (`RotationMode`) — The value `none`, `half`, or `full`. The mode gives the count of reachable orientations. The name replaces the Delphi `TBlockRotates`.
Avoid: rotation type, spin mode.

**Rotation angle** (`RotationAngle`) — One of the angles 0, 90, 180, and 270 degrees.
Avoid: orientation index, turn.

## Play loop

**Tick** — One gravity step of internal game time. A tick moves the active piece down or locks it.
Avoid: frame, turn, step.

**Lock** — The event that settles the active piece on the board. A tick locks a piece that cannot move down.
Avoid: place, freeze, commit.

**Level** — The difficulty of a session. A higher level means shorter ticks. The session holds it as `statistics.level`. The demo starts at `DEFAULT_DEMO_STARTING_LEVEL`, which is `9`. The level rises by one every 30 locked pieces and stops at `MAX_GAME_LEVEL`, which is `9`, and the lowest level is `MIN_GAME_LEVEL`, which is `0`. An extra level follows level `9`.
Avoid: speed, difficulty, `GameLevel`.

**Extra level** — The difficulty step above level `9`. The extra level follows `statistics.blocks` alone, so no snapshot, log, storage row, or API body stores a copy of it. `extraLevelForBlockCount` answers `1` from `500` locked pieces, `2` from `1000` locked pieces, and `3` from `1500` locked pieces, and it stops at `MAX_EXTRA_LEVEL`, which is `3`. At extra level `N` the engine draws no piece with `N` or fewer minos, so extra level `3` drops `1Line`, `2Line`, `3Line`, and `3Corner`. The extra level keeps the score multiplier of level `9` and the `100` ms tick. `formatLevelLabel` answers the level text: `9` at extra level `0`, and `9.1`, `9.2`, or `9.3` above it. A player cannot start at an extra level and cannot raise the level to one.
Avoid: bonus level, sub-level, prestige level.

**Active piece** (`ActivePieceState`) — The piece that falls now. It carries `key`, `angle`, and `origin`.
Avoid: current piece, falling piece, block.

**Next piece** — The piece after the active piece. It comes from the game piece sequence at `nextPieceIndex`.
Avoid: preview piece, upcoming piece.

**Next piece index** (`nextPieceIndex`) — The zero-based index into the game piece sequence.
Avoid: cursor, piece counter.

**Line clear** — The removal of a fully occupied row. The rows above it move down.
Avoid: row clear, line removal, collapse.

**Hard drop** (`H`) — The move to the lowest reachable position without a lock. The next tick locks the piece.
Avoid: slam, instant drop.

**Wall kick** — The lateral shift that keeps a rotation legal near a wall. The behavior matches the Delphi original.
Avoid: nudge, push, offset kick.

## Session and replay

**Action code** — One letter from `T`, `L`, `R`, `C`, `A`, and `H`. `T` is a tick, `L` and `R` move, `C` and `A` rotate, and `H` is a hard drop. `SESSION_ACTIONS` maps each operation to its code.
Avoid: move symbol, opcode.

**Piece action log** (`PieceActionLog`) — One played piece with its numeric catalog ID and its action string, for example `"RCTT"`.
Avoid: piece record, move list.

**Session action log** (`SessionActionLog`) — The ordered per-piece action log of one session. It is the durable representation of a human session. A live demo session records one transient log, but an AI session stores no log. A demo log also carries its opening `level` and its `seedColumn`, so replay reproduces the seeded mino and the starting level. A live human log carries neither field, and an imported human log carries `level` so its replay scores at the level the local game opened on.
Avoid: history, recording, transcript.

**Piece history** (`CompactPieceHistoryEntry`, `GameState.history`) — The compact record of locked pieces of the main board's attract demo. One entry is a JSON array `[pieceId, angleStep, row, column]`, plus `[row, cells]` pairs when the lock cleared lines. `angleStep` is the angle step (`angle / 90`, `0` to `3`). `cells` is base64 with one byte per column: `0` is empty and `pieceId + 1` is a mino colour. The stored document is `{"v":1,"e":[...]}` with `PIECE_HISTORY_VERSION` `1`. The piece history lives in page memory only. It starts empty with each new demo session and after a board swap. Rail demo boards and player games record nothing. `capturePieceLock` builds one entry in `packages/pentix-core/src/game-history.ts`, and `encodePieceHistory` and `decodePieceHistory` handle the document.
Avoid: action log, demo log, replay log.

**Demo replay** (`DemoReplay`, `GameState.demoReplay`) — The applied-step record of the main board's attract demo. It holds a baseline `PentixGameSession` snapshot, the applied action string of `SESSION_ACTIONS` codes (`T`, `L`, `R`, `C`, `A`, `H`), and `pieceStarts`, the ascending action offsets where each piece starts. `appendDemoReplayStep` adds one code per applied main demo step and adds a start when a spawn occurs. A `null` action adds nothing. The record starts with each new main demo and after a board swap. It stays through a pause and a level change, and lives in page memory only. Rail demo boards and player games record nothing. `createDemoReplayView` rebuilds any session from the baseline through `applySessionAction`, and `replayControlTargets` gives the pause-overlay control targets. The module is `apps/pentix-web/src/engine/demoReplay.ts`.
Avoid: replay log, action log, history.

**Demo copy texts** (`buildCopyStateText`, `buildAiTaskText`) — The two clipboard texts of the demo pause overlay. `buildCopyStateText` returns one JSON object with the three `plan()` inputs `board`, `piece`, and `position` at the selected replay piece start. `buildAiTaskText` returns three blocks and a task list. The blocks hold the board, the starting piece and position, and the final piece position from the state before the locking tick. It answers `undefined` and disables `Copy AI task` when the selected piece has not locked. The selected piece is the piece block at the replay cursor. The module is `apps/pentix-web/src/engine/demoCopy.ts`.
Avoid: analysis prompt, copy payload, clipboard blob.

**AI session result** (`GameSessionResult`) — The durable representation of one session without its action log: `id`, `userId`, `gameId`, `status`, `statistics`, and the optional opening `level` and `seedColumn`. It carries no board. An AI import or demo run stores one, and the score reads rank it. A human session can derive one from its replay, but the log stays the durable human value.
Avoid: stat-only row, AI row, result blob.

**Session import** (`POST /v1/session-imports`) — One finished browser game sent to the server as an opening level, the game piece ids, and one action string per played piece. A human body carries a bearer token, and the server takes the player from that token. The server replays the log, stores the game and the session result, and submits the high-score row. A human import stores its action log. An AI import stores statistics and no log. The body carries no board, no score, and no name.

The body may also carry `gameId`, so the log replays a stored game. The score replacement rule then decides whether the server stores the replay. A body with `engineId` names a demo engine, so its player is the AI user of that engine. Such a body needs no token and carries `seedColumn`. With `gameId` it replays the stored game. Without `gameId` it creates a game for that AI session and submits its AI high-score row. A rail session of a player board set sends such a body even outside a replay. The answer carries `stored`, and it carries `replacedSessionId` when the replay replaced a session.

Avoid: session upload, game upload, sync.

**Replay** (`replayPentixGameSession`) — The reconstruction of a session by folding the recorded actions through the deterministic engine.
Avoid: playback, re-run.

## Demo mode

**Demo engine** (`DemoEngine`) — A pluggable planner module with `id`, `name`, `description`, `provider`, and `plan`. A demo engine is pure and its action log never contains `T`.
Avoid: bot, AI player, strategy, agent.

**Provider** (`DemoEngine.provider`) - The model vendor or family that owns a demo engine, such as `Anthropic`, `Google`, `Zhipu AI`, `Moonshot AI`, `Xiaomi`, or `Alibaba`. The rail uses it to build a provider-diverse default selection.
Avoid: engine owner, vendor id, model family id.

**Demo engine selection** (`game.demoEngines`) — The ordered list of up to `12` engine ids that the rail plays. It excludes `pentix` and `random`, holds no duplicate, and each id must be registered. The user settings store the list, and the `Engines` chooser applies it to the live rail.
Avoid: rail list, engine filter, selected bots.

**Default demo-engine selection** (`defaultDemoEngineIds`) - The rail selection of a user who stored none. It walks the available catalog in registration order, keeps the first engine of each provider, then fills the remaining slots in registration order up to `4` (`DEFAULT_DEMO_ENGINE_COUNT`).
Avoid: built-in rail, first four engines.

**Demo action log** (`DemoActionLog`) — The replayable plan of one piece. It uses `L`, `R`, `C`, `A`, and `H` only.
Avoid: demo moves, plan text.

**Last-tick action** — One `L`, `R`, `C`, or `A` after `H`. It applies before the locking tick. The engine emits it only for a placement a straight drop cannot reach.
Avoid: post-drop step, side shift, extra move.

**Demo engine registry** (`DemoEngineRegistry`) — The registry that maps an engine ID to its engine. It rejects a duplicate ID and an unknown ID.
Avoid: engine list, engine catalog.

**Demo session** — The headless demo play of one game by one engine. It opens with one settled mino on the row before last (`height - 2`) and the default demo level `9`.
Avoid: demo game, demo run.

**Demo session result** (`GameSessionResult` of a demo session) — The stored result of one finished demo session. It carries the AI user, the game, the opening level, the seed column, the status `game-over`, and the finished statistics. It carries no action log. `DemoRunService` writes one when the session reaches `game-over`.
Avoid: demo history, run log, replay file.

**Attract demo** — The browser demo that runs while no player game is active. It cycles as one board set. A pause moves it to the `demo-paused` phase, which holds the main board and every demo board. A resume returns it to `demo`.
Avoid: screensaver, idle mode, auto play.

**Demo board rail** — The strip of demo boards beside the main board. Its capacity is `12` slots (`MAX_SELECTED_DEMO_ENGINE_COUNT`). It uses one row for one or two boards, two rows for three to six, and three rows for seven to twelve. Four boards use a `2 × 2` wall. The mino fits both the rail width and the measured main board height, so a third row stays above the column bottom.
Avoid: sidebar, engine list, panel.

**Demo board** (`demo-slot-N`) — One board on the rail that one registered engine owns. Each board keeps its own session, statistics, and piece index.

**Board-set origin** (`BoardSetOrigin`) — The value `player` or `demo` that says whether the current board set started from a player game or an attract demo. A `start`, `restart`, or `replay` action makes it `player`. An attract demo makes it `demo`. A player origin makes each rail board record its action log and send one AI import when it finishes. An attract demo records nothing.
Avoid: game mode, board mode, session origin.
Avoid: rail panel, mini game.

**Demo run** — One server demo batch that `POST /v1/demo-runs` starts. Every registered engine plays every game of the run. The run record stays in memory, while each finished demo session result is durable.
Avoid: batch job, tournament, demo game.

**Engine standing** (`DemoRunEngineStanding`) — One engine's aggregate result for a demo run. It carries `engineId`, `name`, `totalPoints`, `totalLines`, `totalPieces`, `playingTimeMs`, and `playingTimePer1000PiecesMs`, and it omits the engine `description`. The `engines` list holds one line per engine, ordered by those totals. Ties break on total lines, total pieces, the shorter playing time, then the engine ID.
Avoid: result row, engine card, aggregate row.

**Game standing** (`DemoRunGameStanding`) — One engine's result for one game of a demo run. It carries `engineId`, `points`, `lines`, `pieces`, and `playingTimeMs`, and it omits the engine `name` and the rate. A game's `standings` list holds one row per engine, ordered by points. Ties break on lines, then pieces, then the shorter playing time, then the engine ID.
Avoid: game row, score row, entry.

**Game result** (`DemoRunGameResult`) — One finished game of a demo run. It carries the zero-based `index`, the stored game `id`, and the ranked `standings`. The `games` list holds one entry per finished game.
Avoid: game record, game summary.

**Time per 1000 pieces** (`playingTimePer1000PiecesMs`) — The planning time divided by the piece count and scaled to `1000` pieces, rounded to three decimals. It appears on an engine standing only, and it is `null` when `totalPieces` is `0`.
Avoid: speed, pace, rate per piece.

**Game count** (`gameCount`) — The number of games in a demo run. The default is `1` and the maximum is `256`.
Avoid: games, count, rounds.

**Benchmark suite** (`DemoBenchmarkSuite`, `benchmarks/demo-engine/suite.json`) — The frozen input set of the demo-engine benchmark. It holds `version` `1` (`DEMO_BENCHMARK_SUITE_VERSION`) and `20` cases (`DEMO_BENCHMARK_CASE_COUNT`). Each case holds an `id` from `case-01` to `case-20`, a `seedColumn` from `0` to `9`, and `100` catalog piece ids (`DEMO_BENCHMARK_PIECE_COUNT`). `validateDemoBenchmarkSuite` rejects a broken suite, and the suite never changes after the change that adds it.
Avoid: test data, dataset, fixture set.

**Benchmark case** (`DemoBenchmarkCase`) — One entry of the benchmark suite. `runDemoBenchmarkCase` replays its `pieceIds` in order and stops at the hundredth lock or at game over. Its row carries `caseId`, `score`, `clearedLineCount`, `placedPieceCount`, and `planTimeMs`. `runDemoBenchmarkSuite` sums the rows into `totalScore`, `totalClearedLineCount`, `totalPlacedPieceCount`, and `totalPlanTimeMs`.
Avoid: test, scenario, trial.

**Benchmark result file** (`benchmarks/demo-engine/<engine-id>.md`) — One markdown file per demo engine. Its first line is `# Demo engine: <name> (<id>)` from `formatDemoBenchmarkHeader`. The runner appends one entry at the end of the file, and it changes no earlier byte.
Avoid: report, log file, scoreboard.

**Benchmark entry** (`formatDemoBenchmarkEntry`) — One appended section of a benchmark result file. The heading is the entry title `<date> - <branch>. <comment>` from `formatDemoBenchmarkTitle`, for example `2026-12-20 - PEN-70. refactor-pentix-branch-rules`. The table holds one row per case and one final `Total` row.
Avoid: run record, result block, section.

## Server and storage

**PentixServer** (`apps/pentix-server`) — The backend application. It owns users, games, sessions, and demo runs.
Avoid: API, backend, server app.

**API version** (`API_VERSION`) — The major version in every API path. The current value is `1`, so every endpoint starts with `/v1`, and the OpenAPI document reports `1.0.0`. The value lives in `packages/pentix-core/src/api-version.ts`, so the server and the browser client read one owner.
Avoid: API revision, schema version, version number.

**Password credential** (`users.password_hash`) — The one stored secret of a human user, as a salted `scrypt` hash in the form `scrypt$<N>$<r>$<p>$<salt>$<key>`. `createPasswordHash` writes it and `verifyPassword` checks a password against it in `apps/pentix-server/src/credentials.ts`. No answer, no log record, and no user JSON carries it, and an AI user or a legacy user holds null.
Avoid: password field, login secret, credential blob.

**Password-manager metadata** (`AUTH_FIELD_METADATA`) — The stable ids, names, and `autocomplete` values of the login and register fields in `apps/pentix-web/src/auth/authForm.ts`. The name field is `username`, the password field is `current-password` or `new-password`, and the repeat-password field is `off` with the `data-1p-ignore`, `data-bwignore`, `data-lpignore`, and `data-protonpass-ignore` attributes. A manager may fill and save the first two fields. It ignores the repeat field.
Avoid: autofill tag, autocomplete hint, password manager settings.

**Authentication session** (`auth_tokens`) — One signed-in browser, stored as one row of the token hash, the `user_id`, the creation date, and the expiry date. The token value lives `AUTH_TOKEN_LIFETIME_DAYS` (`730`) days, and the store keeps only its SHA-256 value. A logout deletes one row, and a second browser holds its own row.
Avoid: login, user session, auth record.

**Bearer token** — The value `ptx_` plus `43` base64url characters that a browser sends in `Authorization: Bearer <token>`. The server accepts it on `POST /v1/session-imports`, `POST /v1/auth/logout`, and `GET /v1/auth/session`. A missing, malformed, unknown, or expired value answers `401`.
Avoid: API key, access key, auth header value.

**Guest** — A page that holds no valid bearer token. A guest plays every mode and sends no player session import. A guest player game therefore writes no human user, no player session log, and no human high-score row. The rail sessions of that player board set still send their AI imports, so the AI table can gain rows. The header shows one `Log in` button, the dialog carries the switch to the register form, and the current-player row carries `PLAYER_NAME`.
Avoid: anonymous user, visitor, public user.

**Login throttle** (`LoginThrottle`) — The in-memory window that refuses a login after `MAX_LOGIN_FAILURE_COUNT` failures of one name inside `LOGIN_FAILURE_WINDOW_MINUTES`, in `apps/pentix-server/src/auth.ts`. The answer carries `429 Too Many Requests` with `Retry-After` in whole seconds. A successful login clears the window, the map holds at most `MAX_LOGIN_FAILURE_NAME_COUNT` names, and a restart clears every window.
Avoid: rate limiter, lockout, brute-force guard.

**Repository** (`UserRepository`, `GameRepository`, `GameSessionRepository`, `HighScoreRepository`, `CredentialRepository`, `AuthTokenRepository`, `UserSettingsRepository`) — An engine-agnostic storage interface. The HTTP layer never names a storage engine.
Avoid: store, DAO, data access layer.

**Pentix storage** (`PentixStorage`) — The bundle of the seven repositories plus the `close()` handle release.
Avoid: storage layer, database.

**Game lifecycle** (`PentixGameLifecycle`) — The lifecycle service that owns the request-time working set. It hydrates the maps at startup and saves each successful mutation.
Avoid: manager, controller, service layer.

**App settings** (`apps/pentix-server/settings.json`) — The file that holds the paths of `PentixServer`. It carries `dataFile` and `backupDirectory` as required keys, and it may carry `logDirectory`. The module `apps/pentix-server/src/settings.ts` reads it through `loadPentixServerSettings()`, and `PENTIX_SERVER_SETTINGS_FILE` names another file.
Avoid: config file, appsettings, environment file.

**Data file** (`dataFile`) — The SQLite file that holds every retained user, game, session, high score, and user settings document. The shipped app settings name `C:\db\pentix\pentix.db`, and `PENTIX_DATA_FILE` overrides that value.
Avoid: database path, storage file, db file.

**Backup directory** (`backupDirectory`) — The folder that receives the backup files. The shipped app settings name `C:\db\Backups\pentix`, and `PENTIX_BACKUP_DIRECTORY` overrides that value.
Avoid: dump folder, archive folder, export folder.

**Log directory** (`logDirectory`) — The folder that holds the log files. The shipped app settings name `../../logs`, which resolves to the repository `logs` folder, and `PENTIX_LOG_DIRECTORY` overrides that value. A settings file without the key loads, and its value defaults to the same relative path.
Avoid: log path, output folder, log target.

**Storage backup** (`createStorageBackup`) — One consistent copy of the data file, written by `npm run backup:server` through the `node:sqlite` backup call. The command names the file `<yyyyMMddHHmm>-pentix.db` after the UTC minute of the run instant, and it never replaces an existing file. A name sort therefore orders the files by their creation instant.
Avoid: dump, snapshot, export, database copy.

## Logging

**Logger** (`ILogger`) — The one record contract of the server and the browser client. `debug`, `info`, and `warn` take a message and an optional context, and `error` also takes the caught value as `unknown`. A logger never throws.
Avoid: log service, log adapter, log sink object.

**Log level** (`LogLevel`) — One of `debug`, `info`, `warn`, or `error`. `PENTIX_LOG_LEVEL` sets the lowest level of the server logger, and the default is `info`.
Avoid: severity, verbosity, log type.

**Log context** (`LogContext`) — The read-only record of `unknown` values that travels with one log record. The server line carries it under one `context` key.
Avoid: metadata, extras, fields bag.

**Log record** (`LogRecord`) — One message with its `time`, `level`, `message`, and the optional `context` and `error`. A browser batch carries this form, and the server writes one file line per record.
Avoid: log entry, log event, log item.

**Correlation id** (`correlationId`) — The one opaque value that joins a browser record, its client log batch, and the request records of the server. The browser keeps one value for the page life. The server writes the value into every record of the request and into every client sink line.
Avoid: trace id, request id, session id.

**Correlation header** (`X-Correlation-ID`) — The request header that carries one correlation id, and the response header that echoes the effective value. The name and the accept rule live in `packages/pentix-core/src/correlation.ts`, and the server replaces an absent or malformed value with its own `v7()` value.
Avoid: trace header, request header id.

**Browser logger level filter** (`loglevel`) — The `1.9.2` package that holds the browser level filter and the console dispatch. One named instance serves each `BrowserLogger`, a custom `methodFactory` adds the buffered record, and `setLevel(level, false)` keeps the level out of browser storage.
Avoid: log bundle, console wrapper, log plugin.

**Server log file** — One file of the server records, named `<yyyyMMdd-HHmmss>-server.log` after the UTC start instant. Each start opens a new file, and a taken name gains a counter.
Avoid: main log, app log, server output.

**Client log file** — One file of the browser records, named `<yyyyMMdd-HHmmss>-client.log` after the UTC start instant of the server that owns the sink. Each start opens a new file.
Avoid: browser log, frontend log, web log.

**Client log batch** (`POST /v1/client-logs`) — One request that carries `1` to `100` browser log records. A valid batch answers `202` with `acceptedRecordCount`, and a batch outside a limit answers `400`.
Avoid: log upload, log payload, log request.

**Log file rotation** (`createRotatingFileSink`) — The rule that opens the next stamped file at `maxFileBytes` and deletes the oldest names beyond `maxFileCount`. The defaults are `10485760` bytes and `14` files, and the rule never touches the other file kind.
Avoid: log rolling, log recycling, log cleanup.

**Error reporter** (`ClientErrorReporter`) — The one reporter of the browser page. `reportError` sends one event, `reportMessage` sends one message, `addBreadcrumb` adds one breadcrumb, and `setPhase` sets the `phase` tag. `createMicroSentryReporter` in `apps/pentix-web/src/logging/sentry.ts` builds it, and an empty `VITE_PENTIX_SENTRY_DSN` value disables every call.
Avoid: Sentry client, error handler, crash reporter.

**Sentry event** — One failure that the page sends to the Sentry project. It carries the exception, the page tags, the report context in `extra`, and the breadcrumbs. `reportFailure` writes one event beside one log record.
Avoid: crash report, incident, error ticket.

**Breadcrumb** — One log record as the Sentry client receives it: the message, the mapped severity, the category `log`, and `data` with the record context and `time`. The client keeps the newest `100` values.
Avoid: trail, hint, crumb.

## Time

**UTC date string** (`UTC_DATE_PATTERN`) — The only date form that a stored row or an API body carries. It holds `24` characters in the form `YYYY-MM-DDTHH:mm:ss.sssZ`, for example `2026-11-29T10:00:00.000Z`. `utcDateFromMillis` and `utcDateFromInstant` write it, and `millisFromUtcDate` reads it. Every conversion passes the `utc` zone to `luxon` inside `packages/pentix-core/src/datetime.ts`. A native local-clock member is an ESLint error outside that module.
Avoid: timestamp, ISO date, date string, locale date.

**Local display date** (`formatLocalDateTime`) — The wall clock that the browser displays for one UTC date string. `apps/pentix-web/src/time/format.ts` reads the browser zone and locale and calls `formatUtcDateInZone`. A view calls the function at render, and a client value that crosses state or the network stays a UTC date string. A value outside the UTC date form reaches the view unchanged.
Avoid: formatted date, display string, local time.

## Process artifacts

**Capability** (`openspec/specs/<capability>/`) — One behavior area with its own spec folder.
Avoid: module, feature area, domain.

**Spec** (`openspec/specs/<capability>/spec.md`) — The `SHALL` contract and the GIVEN/WHEN/THEN scenarios of one capability. A spec records what must be true. It does not record why one option won.
Avoid: design doc, ADR, requirements list.

**Change** (`openspec/changes/<name>/`) — One unit of work. A change carries the proposal, the design record, the specs, and the tasks.
Avoid: ticket, issue, branch.

**Design record** (`openspec/changes/<name>/design.md`) — The context, goals, non-goals, and decisions of one change. The archive holds the record after the change ships, for example `openspec/changes/archive/2026-11-17-add-ai-demo-engines/design.md`.
Avoid: ADR, RFC, spec.

**Authoring brief** (`docs/demo-engine-task.md`) — The self-contained brief that an author of a demo engine needs. It contains the full piece catalog, the action alphabet, the scoring rules, and a worked example.
Avoid: prompt, instructions, demo docs.

**Architecture note** (`docs/foundation.md`) — The standing description of the current architecture. It also states a standing decision, for example the `5Corner` geometry choice.
Avoid: architecture doc, ADR, overview.

**Agent skill** (`.cline/skills/<name>/SKILL.md`) — One skill file with a `name`, a `description`, and the steps of one job. The repository carries four identical copies, one for each agent directory. `docs/agent-skills.md` lists the source of each skill.
Avoid: plugin, command, prompt, workflow.

## Where to look

- A term that describes gameplay behavior: `openspec/specs/gameplay-mechanics/spec.md`.
- A term that describes the shared types: `openspec/specs/shared-game-primitives/spec.md`.
- A term that describes a demo engine: `openspec/specs/demo-engines/spec.md` and `docs/demo-engine-task.md`.
- A term that describes the demo-engine benchmark: `openspec/specs/demo-engine-benchmark/spec.md`.
- A decision and its reason: the `design.md` of the change that made it, then `docs/foundation.md`.
