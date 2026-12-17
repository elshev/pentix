import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type StatementSync } from 'node:sqlite'

import {
  SESSION_ACTIONS,
  SESSION_ACTION_CODES,
  createNoopLogger,
  decodeBoardLine,
  decodePieceIds,
  encodeBoardLine,
  encodePieceIds,
  expandCompactDemoSessionLog,
  isUserType,
  isUtcDate,
  USER_TYPES_BY_TABLE,
  type GameSessionResult,
  type GameSessionStatus,
  type ILogger,
  type PentixGame,
  type SessionActionLog,
  type User,
  type UserSettings,
  type UserSettingsSnapshot,
  type UserType,
} from '#pentix/core'
import type {
  AuthTokenCollection,
  AuthTokenRecord,
  GameCollection,
  GameSessionCollection,
  HighScoreCollection,
  HighScoreEntry,
  StoredGameSession,
  UserCollection,
} from './entities.js'
import { StorageError } from './errors.js'
import {
  decodeSessionStatistics,
  encodeSessionStatistics,
} from './session-statistics.js'
import type {
  AuthTokenRepository,
  CredentialRepository,
  GameRepository,
  GameSessionRepository,
  HighScoreRepository,
  PentixStorage,
  UserRepository,
  UserSettingsRepository,
} from './repositories.js'

export interface SqliteStorageOptions {
  /** Path of the SQLite file. The store creates the file and its parent directory when they are missing. */
  readonly dataFile: string
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

/** The live settings of the store connection. */
export interface SqliteStoragePragmas {
  readonly journalMode: string
  readonly synchronous: number
}

/**
 * Durable storage backed by one SQLite file, plus a read-only view of its
 * connection settings.
 */
export interface SqliteStorage extends PentixStorage {
  /** Reads `journal_mode` and `synchronous` from the live connection. */
  pragmas(): SqliteStoragePragmas
}

/**
 * The schema version this build writes. The store creates the current tables
 * and performs no schema repair. A data file from another shape needs the
 * one-time migration script before this build opens it.
 */
export const STORAGE_SCHEMA_VERSION = 6

/** The rank clause of every high-score read, so one rule orders every table. */
const HIGH_SCORE_RANK_ORDER = 'score DESC, achieved_at ASC, session_id ASC'

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'human',
  engine_id TEXT,
  password_hash TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS auth_tokens_expiry
  ON auth_tokens (expires_at ASC);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  settings TEXT NOT NULL DEFAULT '{}',
  updated TEXT
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  board TEXT NOT NULL,
  available_piece_ids TEXT NOT NULL,
  piece_ids TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  level INTEGER,
  seed_column INTEGER,
  actions TEXT NOT NULL,
  status TEXT,
  statistics TEXT
);

CREATE TABLE IF NOT EXISTS high_scores (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  user_type TEXT NOT NULL,
  score INTEGER NOT NULL,
  achieved_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS high_scores_rank
  ON high_scores (user_type, ${HIGH_SCORE_RANK_ORDER});
`

interface UserRow {
  readonly id: string
  readonly name: string
  readonly type: string
  readonly engine_id: string | null
  readonly is_admin: number
}

interface GameRow {
  readonly id: string
  readonly name: string
  readonly width: number
  readonly height: number
  readonly board: string
  readonly available_piece_ids: string
  readonly piece_ids: string
}

/** One session row with the columns of its game from the load join. */
interface GameSessionRow {
  readonly id: string
  readonly user_id: string
  readonly game_id: string
  readonly level: number | null
  readonly seed_column: number | null
  readonly actions: string
  readonly status: string | null
  readonly statistics: string | null
  readonly game_row_id: string | null
  readonly game_name: string | null
  readonly game_width: number | null
  readonly game_height: number | null
  readonly game_board: string | null
  readonly game_available_piece_ids: string | null
  readonly game_piece_ids: string | null
}

interface HighScoreRow {
  readonly session_id: string
  readonly user_id: string
  readonly name: string
  readonly user_type: string
  readonly score: number
  readonly achieved_at: string
}

/** One authentication session row. */
interface AuthTokenRow {
  readonly id: string
  readonly user_id: string
  readonly created_at: string
  readonly expires_at: string
}

/** One settings document row. */
interface UserSettingsRow {
  readonly user_id: string
  readonly settings: string
  readonly updated: string | null
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Puts the file into write-ahead logging with normal synchronization, then
 * reads both values back. A file that cannot host the mode fails the open.
 */
function configureWriteAheadLogging(
  database: DatabaseSync,
  dataFile: string,
): void {
  try {
    const modeRow = database
      .prepare('PRAGMA journal_mode = WAL')
      .get() as unknown as { readonly journal_mode?: unknown } | undefined
    const mode = modeRow?.journal_mode
    if (mode !== 'wal') {
      throw new StorageError(
        `Pentix data file "${dataFile}" could not use write-ahead logging: journal_mode is "${String(mode)}".`,
      )
    }

    database.exec('PRAGMA synchronous = NORMAL')
    const levelRow = database
      .prepare('PRAGMA synchronous')
      .get() as unknown as { readonly synchronous?: unknown } | undefined
    if (levelRow?.synchronous !== 1) {
      throw new StorageError(
        `Pentix data file "${dataFile}" could not use normal synchronization: synchronous is "${String(levelRow?.synchronous)}".`,
      )
    }
  } catch (error) {
    if (error instanceof StorageError) {
      throw error
    }

    throw new StorageError(
      `Pentix data file "${dataFile}" could not use write-ahead logging: ${describeError(error)}`,
      error,
    )
  }
}

/** Creates the current tables and records the schema version. */
function prepareSchema(database: DatabaseSync): void {
  database.exec(SCHEMA_SQL)
  database.exec(`PRAGMA user_version = ${STORAGE_SCHEMA_VERSION}`)
}

/**
 * Opens the SQLite file with write-ahead logging, then brings the schema to the
 * current version. A file that exists but is not a readable SQLite database
 * fails fast with a `StorageError`.
 */
function openDatabase(dataFile: string): DatabaseSync {
  const dataDirectory = path.dirname(dataFile)

  try {
    mkdirSync(dataDirectory, { recursive: true })
  } catch (error) {
    throw new StorageError(
      `Pentix data directory "${dataDirectory}" could not be created: ${describeError(error)}`,
      error,
    )
  }

  let database: DatabaseSync
  try {
    database = new DatabaseSync(dataFile)
  } catch (error) {
    throw new StorageError(
      `Pentix data file "${dataFile}" could not be opened: ${describeError(error)}`,
      error,
    )
  }

  try {
    assertDatabaseIsReadable(database, dataFile)
    configureWriteAheadLogging(database, dataFile)
    prepareSchema(database)
  } catch (error) {
    database.close()
    if (error instanceof StorageError) {
      throw error
    }

    throw new StorageError(
      `Pentix data file "${dataFile}" could not be initialized: ${describeError(error)}`,
      error,
    )
  }

  return database
}

function assertDatabaseIsReadable(
  database: DatabaseSync,
  dataFile: string,
): void {
  let integrity: string | undefined

  try {
    const result = database
      .prepare('PRAGMA integrity_check')
      .get() as unknown as { readonly integrity_check?: string } | undefined
    integrity = result?.integrity_check
  } catch (error) {
    throw new StorageError(
      `Pentix data file "${dataFile}" is not a readable SQLite database: ${describeError(error)}`,
      error,
    )
  }

  if (integrity !== undefined && integrity !== 'ok') {
    throw new StorageError(
      `Pentix data file "${dataFile}" is not a readable SQLite database: ${integrity}`,
    )
  }
}

function readUserType(value: unknown): UserType {
  if (!isUserType(value)) {
    throw new StorageError('Pentix storage contains an invalid user type.')
  }

  return value
}

function readUserAdminFlag(value: unknown): boolean {
  if (value === 0) {
    return false
  }

  if (value === 1) {
    return true
  }

  throw new StorageError('Pentix storage contains an invalid user admin flag.')
}

function readUserRow(row: UserRow): User {
  const engineId =
    typeof row.engine_id === 'string' && row.engine_id.trim().length > 0
      ? row.engine_id
      : undefined

  return Object.freeze({
    id: row.id,
    name: row.name,
    type: readUserType(row.type),
    ...(engineId === undefined ? {} : { engineId }),
    isAdmin: readUserAdminFlag(row.is_admin),
  })
}

function readGameRow(row: GameRow): PentixGame {
  const label = `game ${row.id}`

  try {
    return Object.freeze({
      id: row.id,
      name: row.name,
      board: decodeBoardLine(row.width, row.height, row.board),
      availablePieceIds: decodePieceIds(row.available_piece_ids),
      pieceIds: decodePieceIds(row.piece_ids),
    })
  } catch (error) {
    throw new StorageError(
      `Pentix storage contains an invalid ${label}: ${describeError(error)}`,
      error,
    )
  }
}

const SESSION_ACTION_SET: ReadonlySet<string> = new Set(SESSION_ACTION_CODES)

/** The codes a stored demo action string may hold: every code except `T`. */
const DEMO_ACTION_SET: ReadonlySet<string> = new Set(
  SESSION_ACTION_CODES.filter((code) => code !== SESSION_ACTIONS.tick),
)

/** Splits the `|`-separated action field into one string per piece entry. */
function readActionSegments(value: string): readonly string[] {
  return value.length === 0 ? [] : value.split('|')
}

/** Rejects a code that the log kind does not allow. */
function assertActionCodes(
  segments: readonly string[],
  codes: ReadonlySet<string>,
  label: string,
): void {
  for (const segment of segments) {
    for (const code of segment) {
      if (!codes.has(code)) {
        throw new StorageError(
          `Pentix storage contains an invalid ${label} action "${code}".`,
        )
      }
    }
  }
}

/** Reads an optional integer column, rejecting a value of the wrong kind. */
function readOptionalInteger(
  value: number | null,
  label: string,
): number | undefined {
  if (value === null) {
    return undefined
  }

  if (!Number.isInteger(value)) {
    throw new StorageError(`Pentix storage contains an invalid ${label}.`)
  }

  return value
}

/** Rebuilds the game of one session row from the load join. */
function readSessionGame(row: GameSessionRow): PentixGame {
  if (
    row.game_row_id === null ||
    row.game_name === null ||
    row.game_width === null ||
    row.game_height === null ||
    row.game_board === null ||
    row.game_available_piece_ids === null ||
    row.game_piece_ids === null
  ) {
    throw new StorageError(
      `Pentix storage contains game session ${row.id} whose game ${row.game_id} is missing.`,
    )
  }

  return readGameRow({
    id: row.game_row_id,
    name: row.game_name,
    width: row.game_width,
    height: row.game_height,
    board: row.game_board,
    available_piece_ids: row.game_available_piece_ids,
    piece_ids: row.game_piece_ids,
  })
}

/**
 * Reads one session row. A demo row expands its action strings into the full
 * tick log that live playback recorded. A human row keeps its recorded codes
 * and takes each piece id from the game sequence.
 */
function readSessionLog(row: GameSessionRow): SessionActionLog {
  const label = `game session ${row.id}`
  const level = readOptionalInteger(row.level, `${label} level`)
  const seedColumn = readOptionalInteger(row.seed_column, `${label} seed column`)
  const segments = readActionSegments(row.actions)
  const demo = level !== undefined || seedColumn !== undefined

  assertActionCodes(segments, demo ? DEMO_ACTION_SET : SESSION_ACTION_SET, label)

  const game = readSessionGame(row)
  if (segments.length > game.pieceIds.length) {
    throw new StorageError(
      `Pentix storage contains an invalid ${label}: ${segments.length} action strings for ${game.pieceIds.length} game piece ids.`,
    )
  }

  if (demo) {
    return expandCompactDemoSessionLog(
      {
        sessionId: row.id,
        userId: row.user_id,
        gameId: row.game_id,
        ...(level === undefined ? {} : { level }),
        ...(seedColumn === undefined ? {} : { seedColumn }),
        pieces: segments,
      },
      game,
    )
  }

  return Object.freeze({
    sessionId: row.id,
    userId: row.user_id,
    gameId: row.game_id,
    pieces: Object.freeze(
      segments.map((actions, index) =>
        Object.freeze({ pieceId: game.pieceIds[index], actions }),
      ),
    ),
  })
}

/** Reads the finished status of an AI session result. */
function readResultStatus(value: string | null): GameSessionStatus {
  if (value !== 'game-over') {
    throw new StorageError(
      'Pentix storage contains an invalid AI session result status.',
    )
  }

  return value
}

/** Reads one statistics-only AI session row. */
function readSessionResult(row: GameSessionRow): StoredGameSession {
  const label = `game session ${row.id}`
  const level = readOptionalInteger(row.level, `${label} level`)
  const seedColumn = readOptionalInteger(row.seed_column, `${label} seed column`)
  readSessionGame(row)

  return Object.freeze({
    kind: 'result' as const,
    result: Object.freeze({
      id: row.id,
      userId: row.user_id,
      gameId: row.game_id,
      status: readResultStatus(row.status),
      statistics: decodeSessionStatistics(row.statistics, row.id),
      ...(level === undefined ? {} : { level }),
      ...(seedColumn === undefined ? {} : { seedColumn }),
    }),
  })
}

/** Reads one session row as a human log or a statistics-only AI result. */
function readStoredSession(row: GameSessionRow): StoredGameSession {
  if (row.statistics !== null) {
    return readSessionResult(row)
  }

  return Object.freeze({ kind: 'log' as const, log: readSessionLog(row) })
}

function readHighScoreRow(row: HighScoreRow): HighScoreEntry {
  const label = `high score ${String(row.session_id)}`
  const type: unknown = row.user_type

  if (
    typeof row.session_id !== 'string' ||
    row.session_id.length === 0 ||
    typeof row.user_id !== 'string' ||
    row.user_id.length === 0 ||
    typeof row.name !== 'string' ||
    row.name.trim().length === 0 ||
    !isUserType(type) ||
    !Number.isInteger(row.score) ||
    row.score < 0 ||
    typeof row.achieved_at !== 'string' ||
    !isUtcDate(row.achieved_at)
  ) {
    throw new StorageError(`Pentix storage contains an invalid ${label}.`)
  }

  return Object.freeze({
    sessionId: row.session_id,
    userId: row.user_id,
    name: row.name,
    type,
    score: row.score,
    achievedAt: row.achieved_at,
  })
}

function readAuthTokenRow(row: AuthTokenRow): AuthTokenRecord {
  const label = `authentication session ${String(row.id)}`

  if (
    typeof row.id !== 'string' ||
    row.id.length === 0 ||
    typeof row.user_id !== 'string' ||
    row.user_id.length === 0 ||
    typeof row.created_at !== 'string' ||
    !isUtcDate(row.created_at) ||
    typeof row.expires_at !== 'string' ||
    !isUtcDate(row.expires_at)
  ) {
    throw new StorageError(`Pentix storage contains an invalid ${label}.`)
  }

  return Object.freeze({
    id: row.id,
    userId: row.user_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  })
}

/** Parses one settings snapshot row, rejecting a value outside a JSON object. */
function readUserSettingsRow(row: UserSettingsRow): UserSettingsSnapshot {
  const label = `user settings for ${String(row.user_id)}`
  let value: unknown

  try {
    value = JSON.parse(row.settings)
  } catch {
    throw new StorageError(`Pentix storage contains an invalid ${label}.`)
  }

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new StorageError(`Pentix storage contains an invalid ${label}.`)
  }

  if (row.updated !== null && !isUtcDate(row.updated)) {
    throw new StorageError(
      `Pentix storage contains an invalid update time of the ${label}.`,
    )
  }

  return Object.freeze({
    settings: Object.freeze(value as UserSettings),
    updated: row.updated,
  })
}

/** Runs synchronous statements in one write transaction. */
function inTransaction<T>(database: DatabaseSync, action: () => T): T {
  database.exec('BEGIN IMMEDIATE')
  try {
    const result = action()
    database.exec('COMMIT')
    return result
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

/**
 * Durable storage backed by a single SQLite file. Users, games, and sessions
 * live in separate tables. A game's board is one `0`/`1` line, its piece ids
 * are base64 bytes, and a session's actions are one `|`-separated field.
 */
export function createSqliteStorage(
  options: SqliteStorageOptions,
): SqliteStorage {
  const dataFile = path.resolve(options.dataFile)
  const logger = options.logger ?? createNoopLogger()
  const database = openDatabase(dataFile)

  try {
    const storage = createRepositories(database)
    logger.info('SQLite storage opened', {
      dataFile,
      schemaVersion: STORAGE_SCHEMA_VERSION,
    })
    return storage
  } catch (error) {
    database.close()
    if (error instanceof StorageError) {
      throw error
    }

    throw new StorageError(
      `Pentix data file "${dataFile}" could not be used: ${describeError(error)}`,
      error,
    )
  }
}

function writeGameRow(statement: StatementSync, game: PentixGame): void {
  statement.run(
    game.id,
    game.name,
    game.board.width,
    game.board.height,
    encodeBoardLine(game.board),
    encodePieceIds(game.availablePieceIds),
    encodePieceIds(game.pieceIds),
  )
}

function writeUserRow(statement: StatementSync, user: User): void {
  statement.run(
    user.id,
    user.name,
    user.type,
    user.engineId ?? null,
    user.isAdmin ? 1 : 0,
  )
}

/**
 * Writes one session log as one `|`-separated action field. A log entry holds
 * one played piece, so the entry index aligns with the game piece sequence. A
 * demo log loses every tick, because the loader rebuilds them. A human log
 * keeps every recorded code.
 */
function writeSessionLog(statement: StatementSync, log: SessionActionLog): void {
  const demo = log.level !== undefined || log.seedColumn !== undefined
  const actions = log.pieces.map((piece) =>
    demo ? piece.actions.replaceAll(SESSION_ACTIONS.tick, '') : piece.actions,
  )

  statement.run(
    log.sessionId,
    log.userId,
    log.gameId,
    log.level ?? null,
    log.seedColumn ?? null,
    actions.join('|'),
    null,
    null,
  )
}

/** Writes one statistics-only AI session result as one row. */
function writeSessionResult(
  statement: StatementSync,
  result: GameSessionResult,
): void {
  statement.run(
    result.id,
    result.userId,
    result.gameId,
    result.level ?? null,
    result.seedColumn ?? null,
    '',
    result.status,
    encodeSessionStatistics(result.statistics),
  )
}

function writeHighScoreRow(
  statement: StatementSync,
  entry: HighScoreEntry,
): void {
  statement.run(
    entry.sessionId,
    entry.userId,
    entry.name,
    entry.type,
    entry.score,
    entry.achievedAt,
  )
}

function createRepositories(database: DatabaseSync): SqliteStorage {
  const selectUsers = database.prepare(
    'SELECT id, name, type, engine_id, is_admin FROM users ORDER BY rowid',
  )
  const selectUserById = database.prepare(
    'SELECT id, name, type, engine_id, is_admin FROM users WHERE id = ?',
  )
  const upsertUser = database.prepare(
    `INSERT INTO users (id, name, type, engine_id, is_admin)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       type = excluded.type,
       engine_id = excluded.engine_id,
       is_admin = excluded.is_admin`,
  )

  const selectGames = database.prepare(
    'SELECT id, name, width, height, board, available_piece_ids, piece_ids FROM games ORDER BY rowid',
  )
  const selectGameById = database.prepare(
    'SELECT id, name, width, height, board, available_piece_ids, piece_ids FROM games WHERE id = ?',
  )
  const upsertGame = database.prepare(
    `INSERT INTO games (id, name, width, height, board, available_piece_ids, piece_ids)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       width = excluded.width,
       height = excluded.height,
       board = excluded.board,
       available_piece_ids = excluded.available_piece_ids,
       piece_ids = excluded.piece_ids`,
  )

  const selectSessions = database.prepare(
    `SELECT s.id, s.user_id, s.game_id, s.level, s.seed_column, s.actions,
            s.status, s.statistics,
            g.id AS game_row_id, g.name AS game_name,
            g.width AS game_width, g.height AS game_height,
            g.board AS game_board,
            g.available_piece_ids AS game_available_piece_ids,
            g.piece_ids AS game_piece_ids
       FROM game_sessions AS s
       LEFT JOIN games AS g ON g.id = s.game_id
      ORDER BY s.rowid`,
  )
  const upsertSession = database.prepare(
    `INSERT INTO game_sessions
       (id, user_id, game_id, level, seed_column, actions, status, statistics)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       user_id = excluded.user_id,
       game_id = excluded.game_id,
       level = excluded.level,
       seed_column = excluded.seed_column,
       actions = excluded.actions,
       status = excluded.status,
       statistics = excluded.statistics`,
  )

  const selectHighScores = database.prepare(
    `SELECT session_id, user_id, name, user_type, score, achieved_at
       FROM high_scores
      ORDER BY user_type, ${HIGH_SCORE_RANK_ORDER}`,
  )
  const upsertHighScore = database.prepare(
    `INSERT INTO high_scores (session_id, user_id, name, user_type, score, achieved_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(session_id) DO UPDATE SET
       user_id = excluded.user_id,
       name = excluded.name,
       user_type = excluded.user_type,
       score = excluded.score,
       achieved_at = excluded.achieved_at`,
  )
  const insertHighScore = database.prepare(
    `INSERT INTO high_scores (session_id, user_id, name, user_type, score, achieved_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
  const deleteHighScoreOverflow = database.prepare(
    `DELETE FROM high_scores
      WHERE session_id IN (
        SELECT session_id FROM high_scores
         WHERE user_type = ?
         ORDER BY ${HIGH_SCORE_RANK_ORDER}
         LIMIT -1 OFFSET ?
      )`,
  )
  const deleteAllHighScores = database.prepare('DELETE FROM high_scores')
  const deleteSessionById = database.prepare(
    'DELETE FROM game_sessions WHERE id = ?',
  )
  const deleteHighScoreById = database.prepare(
    'DELETE FROM high_scores WHERE session_id = ?',
  )

  const selectCredentialHash = database.prepare(
    'SELECT password_hash FROM users WHERE id = ?',
  )
  const updateCredentialHash = database.prepare(
    'UPDATE users SET password_hash = ? WHERE id = ?',
  )

  const selectAuthTokens = database.prepare(
    'SELECT id, user_id, created_at, expires_at FROM auth_tokens ORDER BY rowid',
  )
  const selectAuthTokenById = database.prepare(
    'SELECT id, user_id, created_at, expires_at FROM auth_tokens WHERE id = ?',
  )
  const insertAuthToken = database.prepare(
    `INSERT INTO auth_tokens (id, user_id, created_at, expires_at)
     VALUES (?, ?, ?, ?)`,
  )
  const deleteAuthToken = database.prepare('DELETE FROM auth_tokens WHERE id = ?')
  const deleteExpiredAuthTokens = database.prepare(
    'DELETE FROM auth_tokens WHERE expires_at <= ?',
  )

  const selectUserSettings = database.prepare(
    'SELECT user_id, settings, updated FROM user_settings WHERE user_id = ?',
  )
  const upsertUserSettings = database.prepare(
    `INSERT INTO user_settings (user_id, settings, updated)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       settings = excluded.settings,
       updated = excluded.updated`,
  )

  const credentials: CredentialRepository = {
    async findHash(userId: string): Promise<string | undefined> {
      const row = selectCredentialHash.get(userId) as unknown as
        | { readonly password_hash?: unknown }
        | undefined
      const hash = row?.password_hash

      return typeof hash === 'string' && hash.length > 0 ? hash : undefined
    },
    async saveHash(userId: string, passwordHash: string): Promise<void> {
      updateCredentialHash.run(passwordHash, userId)
    },
  }

  const tokens: AuthTokenRepository = {
    async load(): Promise<AuthTokenCollection> {
      const rows = selectAuthTokens.all() as unknown as readonly AuthTokenRow[]
      return { tokens: rows.map(readAuthTokenRow) }
    },
    async create(token: AuthTokenRecord): Promise<void> {
      insertAuthToken.run(token.id, token.userId, token.createdAt, token.expiresAt)
    },
    async findById(id: string): Promise<AuthTokenRecord | undefined> {
      const row = selectAuthTokenById.get(id) as unknown as
        | AuthTokenRow
        | undefined
      return row === undefined ? undefined : readAuthTokenRow(row)
    },
    async delete(id: string): Promise<void> {
      deleteAuthToken.run(id)
    },
    async deleteExpired(before: string): Promise<void> {
      deleteExpiredAuthTokens.run(before)
    },
  }

  const users: UserRepository = {
    async load(): Promise<UserCollection> {
      const rows = selectUsers.all() as unknown as readonly UserRow[]
      return { users: rows.map(readUserRow) }
    },
    async create(user: User): Promise<void> {
      writeUserRow(upsertUser, user)
    },
    async save(user: User): Promise<void> {
      writeUserRow(upsertUser, user)
    },
    async findById(userId: string): Promise<User | undefined> {
      const row = selectUserById.get(userId) as unknown as UserRow | undefined
      return row === undefined ? undefined : readUserRow(row)
    },
    async list(): Promise<readonly User[]> {
      const rows = selectUsers.all() as unknown as readonly UserRow[]
      return rows.map(readUserRow)
    },
  }

  const userSettings: UserSettingsRepository = {
    async findByUserId(
      userId: string,
    ): Promise<UserSettingsSnapshot | undefined> {
      const row = selectUserSettings.get(userId) as unknown as
        | UserSettingsRow
        | undefined
      return row === undefined ? undefined : readUserSettingsRow(row)
    },
    async save(
      userId: string,
      snapshot: UserSettingsSnapshot,
    ): Promise<void> {
      upsertUserSettings.run(
        userId,
        JSON.stringify(snapshot.settings),
        snapshot.updated,
      )
    },
  }

  const games: GameRepository = {
    async load(): Promise<GameCollection> {
      const rows = selectGames.all() as unknown as readonly GameRow[]
      return { games: rows.map(readGameRow) }
    },
    async create(game: PentixGame): Promise<void> {
      writeGameRow(upsertGame, game)
    },
    async save(game: PentixGame): Promise<void> {
      writeGameRow(upsertGame, game)
    },
    async findById(gameId: string): Promise<PentixGame | undefined> {
      const row = selectGameById.get(gameId) as unknown as GameRow | undefined
      return row === undefined ? undefined : readGameRow(row)
    },
    async list(): Promise<readonly PentixGame[]> {
      const rows = selectGames.all() as unknown as readonly GameRow[]
      return rows.map(readGameRow)
    },
  }

  const sessions: GameSessionRepository = {
    async load(): Promise<GameSessionCollection> {
      const rows = selectSessions.all() as unknown as readonly GameSessionRow[]
      const logs: SessionActionLog[] = []
      const results: GameSessionResult[] = []
      for (const row of rows) {
        const stored = readStoredSession(row)
        if (stored.kind === 'log') {
          logs.push(stored.log)
        } else {
          results.push(stored.result)
        }
      }

      return { sessions: logs, results }
    },
    async create(log: SessionActionLog): Promise<void> {
      writeSessionLog(upsertSession, log)
    },
    async save(log: SessionActionLog): Promise<void> {
      writeSessionLog(upsertSession, log)
    },
    async saveResult(result: GameSessionResult): Promise<void> {
      writeSessionResult(upsertSession, result)
    },
    async delete(sessionId: string): Promise<void> {
      deleteSessionById.run(sessionId)
    },
  }

  const highScores: HighScoreRepository = {
    async load(): Promise<HighScoreCollection> {
      const rows = selectHighScores.all() as unknown as readonly HighScoreRow[]
      return { entries: rows.map(readHighScoreRow) }
    },
    async submit(entry: HighScoreEntry, tableLimit: number): Promise<void> {
      inTransaction(database, () => {
        writeHighScoreRow(upsertHighScore, entry)
        deleteHighScoreOverflow.run(entry.type, tableLimit)
      })
    },
    async replace(
      entries: readonly HighScoreEntry[],
      tableLimit: number,
    ): Promise<void> {
      inTransaction(database, () => {
        deleteAllHighScores.run()
        for (const entry of entries) {
          writeHighScoreRow(insertHighScore, entry)
        }
        for (const type of USER_TYPES_BY_TABLE) {
          deleteHighScoreOverflow.run(type, tableLimit)
        }
      })
    },
    async delete(sessionId: string): Promise<void> {
      deleteHighScoreById.run(sessionId)
    },
  }

  return {
    users,
    credentials,
    tokens,
    userSettings,
    games,
    sessions,
    highScores,
    pragmas(): SqliteStoragePragmas {
      const modeRow = database
        .prepare('PRAGMA journal_mode')
        .get() as unknown as { readonly journal_mode?: unknown } | undefined
      const levelRow = database
        .prepare('PRAGMA synchronous')
        .get() as unknown as { readonly synchronous?: unknown } | undefined

      return Object.freeze({
        journalMode: String(modeRow?.journal_mode),
        synchronous: Number(levelRow?.synchronous),
      })
    },
    close(): void {
      database.close()
    },
  }
}


