import {
  compareUtcDates,
  USER_TYPES_BY_TABLE,
  type GameSessionResult,
  type PentixGame,
  type SessionActionLog,
  type User,
  type UserSettingsSnapshot,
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
import { orderHighScoreEntries } from './high-scores.js'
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

/**
 * Non-durable storage used by tests and by runs that opt out of persistence.
 * Each instance owns its own collections, so a new instance always loads
 * empty collections even when another instance retained entities.
 */
export function createInMemoryStorage(): PentixStorage {
  const users = new Map<string, User>()
  const games = new Map<string, PentixGame>()
  const sessions = new Map<string, StoredGameSession>()

  const userRepository: UserRepository = {
    async load(): Promise<UserCollection> {
      return { users: [...users.values()] }
    },
    async create(user: User): Promise<void> {
      users.set(user.id, user)
    },
    async save(user: User): Promise<void> {
      users.set(user.id, user)
    },
    async findById(userId: string): Promise<User | undefined> {
      return users.get(userId)
    },
    async list(): Promise<readonly User[]> {
      return [...users.values()]
    },
  }

  const gameRepository: GameRepository = {
    async load(): Promise<GameCollection> {
      return { games: [...games.values()] }
    },
    async create(game: PentixGame): Promise<void> {
      games.set(game.id, game)
    },
    async save(game: PentixGame): Promise<void> {
      games.set(game.id, game)
    },
    async findById(gameId: string): Promise<PentixGame | undefined> {
      return games.get(gameId)
    },
    async list(): Promise<readonly PentixGame[]> {
      return [...games.values()]
    },
  }

  const sessionRepository: GameSessionRepository = {
    async load(): Promise<GameSessionCollection> {
      const logs: SessionActionLog[] = []
      const results: GameSessionResult[] = []
      for (const stored of sessions.values()) {
        if (stored.kind === 'log') {
          logs.push(stored.log)
        } else {
          results.push(stored.result)
        }
      }

      return { sessions: logs, results }
    },
    async create(log: SessionActionLog): Promise<void> {
      sessions.set(log.sessionId, { kind: 'log', log })
    },
    async save(log: SessionActionLog): Promise<void> {
      sessions.set(log.sessionId, { kind: 'log', log })
    },
    async saveResult(result: GameSessionResult): Promise<void> {
      sessions.set(result.id, { kind: 'result', result })
    },
    async delete(sessionId: string): Promise<void> {
      sessions.delete(sessionId)
    },
  }

  const highScoreRows = new Map<string, HighScoreEntry>()

  const credentialHashes = new Map<string, string>()

  const credentialRepository: CredentialRepository = {
    async findHash(userId: string): Promise<string | undefined> {
      return credentialHashes.get(userId)
    },
    async saveHash(userId: string, passwordHash: string): Promise<void> {
      credentialHashes.set(userId, passwordHash)
    },
  }

  const tokenRows = new Map<string, AuthTokenRecord>()

  const userSettings = new Map<string, UserSettingsSnapshot>()

  const userSettingsRepository: UserSettingsRepository = {
    async findByUserId(
      userId: string,
    ): Promise<UserSettingsSnapshot | undefined> {
      return userSettings.get(userId)
    },
    async save(
      userId: string,
      snapshot: UserSettingsSnapshot,
    ): Promise<void> {
      userSettings.set(userId, snapshot)
    },
  }

  const tokenRepository: AuthTokenRepository = {
    async load(): Promise<AuthTokenCollection> {
      return { tokens: [...tokenRows.values()] }
    },
    async create(token: AuthTokenRecord): Promise<void> {
      tokenRows.set(token.id, token)
    },
    async findById(id: string): Promise<AuthTokenRecord | undefined> {
      return tokenRows.get(id)
    },
    async delete(id: string): Promise<void> {
      tokenRows.delete(id)
    },
    async deleteExpired(before: string): Promise<void> {
      for (const [id, token] of tokenRows) {
        if (compareUtcDates(token.expiresAt, before) <= 0) {
          tokenRows.delete(id)
        }
      }
    },
  }

  /** Drops the rows of each type beyond the limit. */
  function trimHighScores(tableLimit: number): void {
    for (const type of USER_TYPES_BY_TABLE) {
      const kept = orderHighScoreEntries(
        [...highScoreRows.values()].filter((entry) => entry.type === type),
        tableLimit,
      )
      const keptIds = new Set(kept.map((entry) => entry.sessionId))

      for (const [sessionId, entry] of highScoreRows) {
        if (entry.type === type && !keptIds.has(sessionId)) {
          highScoreRows.delete(sessionId)
        }
      }
    }
  }

  const highScoreRepository: HighScoreRepository = {
    async load(): Promise<HighScoreCollection> {
      const entries: HighScoreEntry[] = []
      for (const type of USER_TYPES_BY_TABLE) {
        entries.push(
          ...orderHighScoreEntries(
            [...highScoreRows.values()].filter((entry) => entry.type === type),
            Number.POSITIVE_INFINITY,
          ),
        )
      }

      return { entries }
    },
    async submit(entry: HighScoreEntry, tableLimit: number): Promise<void> {
      highScoreRows.set(entry.sessionId, entry)
      trimHighScores(tableLimit)
    },
    async replace(
      entries: readonly HighScoreEntry[],
      tableLimit: number,
    ): Promise<void> {
      highScoreRows.clear()
      for (const entry of entries) {
        highScoreRows.set(entry.sessionId, entry)
      }
      trimHighScores(tableLimit)
    },
    async delete(sessionId: string): Promise<void> {
      highScoreRows.delete(sessionId)
    },
  }

  return {
    users: userRepository,
    credentials: credentialRepository,
    tokens: tokenRepository,
    userSettings: userSettingsRepository,
    games: gameRepository,
    sessions: sessionRepository,
    highScores: highScoreRepository,
    close(): void {
      // In-memory storage owns no external resources.
    },
  }
}
