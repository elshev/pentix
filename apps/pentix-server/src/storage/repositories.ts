import type {
  GameSessionResult,
  PentixGame,
  SessionActionLog,
  User,
  UserSettingsSnapshot,
} from '#pentix/core'
import type {
  AuthTokenCollection,
  AuthTokenRecord,
  GameCollection,
  GameSessionCollection,
  HighScoreCollection,
  HighScoreEntry,
  UserCollection,
} from './entities.js'

/**
 * Persistence contract for `User` entities. Implementations may be relational
 * (SQLite now, PostgreSQL later) or in-memory. Callers never depend on which
 * one is in use.
 */
export interface UserRepository {
  /** Returns every retained user, or an empty collection when nothing is stored. */
  load(): Promise<UserCollection>
  /** Persists a newly created user. */
  create(user: User): Promise<void>
  /** Persists changes to an existing user, inserting it when absent. */
  save(user: User): Promise<void>
  findById(userId: string): Promise<User | undefined>
  list(): Promise<readonly User[]>
}

/**
 * Persistence contract for `PentixGame` entities. A game's piece sequence is
 * stored as a single ordered field alongside the rest of the game.
 */
export interface GameRepository {
  /** Returns every retained game, or an empty collection when nothing is stored. */
  load(): Promise<GameCollection>
  /** Persists a newly created game. */
  create(game: PentixGame): Promise<void>
  /** Persists changes to an existing game, inserting it when absent. */
  save(game: PentixGame): Promise<void>
  findById(gameId: string): Promise<PentixGame | undefined>
  list(): Promise<readonly PentixGame[]>
}

/**
 * Persistence contract for `PentixGameSession` entities, stored as their
 * replayable action logs (piece ID + ordered actions) rather than full state.
 */
export interface GameSessionRepository {
  /** Returns every retained session log, or an empty collection when nothing is stored. */
  load(): Promise<GameSessionCollection>
  /** Persists a newly created session log. */
  create(log: SessionActionLog): Promise<void>
  /** Persists changes to an existing session log, inserting it when absent. */
  save(log: SessionActionLog): Promise<void>
  /**
   * Persists one statistics-only AI session result, inserting it when absent.
   * The row holds no action strings.
   */
  saveResult(result: GameSessionResult): Promise<void>
  /**
   * Deletes the one session result of that id. An absent id answers without an
   * error, because a caller never needs to know whether the row was there.
   */
  delete(sessionId: string): Promise<void>
}

/**
 * Persistence contract for high-score rows. A row is a finished session
 * reduced to its user, name, type, score, and achievement date. Both
 * implementations keep at most `tableLimit` rows of each user type.
 */
export interface HighScoreRepository {
  /** Returns every retained high-score row, or an empty collection when nothing is stored. */
  load(): Promise<HighScoreCollection>
  /** Persists one row and drops the rows of its type beyond `tableLimit`. */
  submit(entry: HighScoreEntry, tableLimit: number): Promise<void>
  /** Replaces every row with the supplied rows and applies `tableLimit` per type. */
  replace(entries: readonly HighScoreEntry[], tableLimit: number): Promise<void>
  /**
   * Deletes the one row of that session id. An absent id answers without an
   * error, so the replacement rule needs no read before the delete.
   */
  delete(sessionId: string): Promise<void>
}

/**
 * Persistence contract for the settings document of one user. The row is keyed
 * by the user id, so a user holds at most one document.
 */
export interface UserSettingsRepository {
  /** Returns the stored snapshot of one user, or `undefined` when it holds none. */
  findByUserId(userId: string): Promise<UserSettingsSnapshot | undefined>
  /** Replaces the stored snapshot of one user, inserting the row when absent. */
  save(userId: string, snapshot: UserSettingsSnapshot): Promise<void>
}

/**
 * Persistence contract for the password credential of one user. The value lives
 * in the `password_hash` column of the `users` row, so a user save never wipes
 * it and a credential write never touches the profile fields.
 */
export interface CredentialRepository {
  /** Returns the stored hash of one user, or `undefined` when it holds none. */
  findHash(userId: string): Promise<string | undefined>
  /** Writes the hash of one user. */
  saveHash(userId: string, passwordHash: string): Promise<void>
}

/**
 * Persistence contract for authentication sessions. A row is the SHA-256 hash
 * of one bearer token with its user and its expiry, so the store never holds a
 * value that a caller can present.
 */
export interface AuthTokenRepository {
  /** Returns every retained token row, or an empty collection when nothing is stored. */
  load(): Promise<AuthTokenCollection>
  /** Persists one issued token row. */
  create(token: AuthTokenRecord): Promise<void>
  /** Returns the row of one token hash, or `undefined`. */
  findById(id: string): Promise<AuthTokenRecord | undefined>
  /** Deletes the row of one token hash. */
  delete(id: string): Promise<void>
  /** Deletes every row whose `expiresAt` is at or before the supplied UTC date. */
  deleteExpired(before: string): Promise<void>
}

/**
 * The repository set injected into `PentixServerContext` and consumed by the
 * lifecycle. Users, credentials, authentication sessions, games, sessions, and
 * high scores are stored separately.
 */
export interface PentixStorage {
  readonly users: UserRepository
  readonly credentials: CredentialRepository
  readonly tokens: AuthTokenRepository
  readonly userSettings: UserSettingsRepository
  readonly games: GameRepository
  readonly sessions: GameSessionRepository
  readonly highScores: HighScoreRepository
  /** Releases any store handle. In-memory storage has nothing to release. */
  close(): void
}
