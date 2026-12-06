import type {
  GameSessionResult,
  PentixGame,
  SessionActionLog,
  User,
  UserType,
} from '#pentix/core'

/**
 * Snapshot of every user retained by a `UserRepository`.
 */
export interface UserCollection {
  readonly users: readonly User[]
}

/**
 * Snapshot of every game retained by a `GameRepository`. A game keeps its
 * piece sequence as a single ordered field (`PentixGame.pieceIds`).
 */
export interface GameCollection {
  readonly games: readonly PentixGame[]
}

/** One human session, stored as its replayable action log. */
export interface StoredSessionLog {
  readonly kind: 'log'
  readonly log: SessionActionLog
}

/** One AI session, stored as its statistics without an action log. */
export interface StoredSessionResult {
  readonly kind: 'result'
  readonly result: GameSessionResult
}

/** One durable session: a human log or a statistics-only AI result. */
export type StoredGameSession = StoredSessionLog | StoredSessionResult

/**
 * Snapshot of every session retained by a `GameSessionRepository`. A human
 * session is in `sessions` as its action log, and an AI session is in `results`
 * as its statistics only.
 */
export interface GameSessionCollection {
  readonly sessions: readonly SessionActionLog[]
  readonly results: readonly GameSessionResult[]
}

/**
 * One high-score row: a finished session reduced to the values that a
 * high-score table shows. The name is a snapshot of the user name at
 * submission, and `achievedAt` is an ISO 8601 UTC date string.
 */
export interface HighScoreEntry {
  readonly sessionId: string
  readonly userId: string
  readonly name: string
  readonly type: UserType
  readonly score: number
  readonly achievedAt: string
}

/** Snapshot of every high-score row retained by a repository. */
export interface HighScoreCollection {
  readonly entries: readonly HighScoreEntry[]
}

/**
 * One authentication session: the SHA-256 hash of a bearer token, its user,
 * and the two UTC date strings of its life. The plaintext token is never
 * stored, so a copy of the data file holds no usable value.
 */
export interface AuthTokenRecord {
  /** The lowercase hex SHA-256 of the token, which is also its primary key. */
  readonly id: string
  readonly userId: string
  readonly createdAt: string
  readonly expiresAt: string
}

/** Snapshot of every authentication session retained by a repository. */
export interface AuthTokenCollection {
  readonly tokens: readonly AuthTokenRecord[]
}

