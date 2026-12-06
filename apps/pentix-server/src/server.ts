import { createAdaptorServer } from '@hono/node-server'
import type { Server } from 'node:http'

import {
  advancePentixGameSession,
  createNoopLogger,
  createPentixGame,
  createPentixGameSession,
  createUser,
  demoEngineRegistry,
  replayPentixGameSession,
  toGameSessionResult,
  utcInstantNow,
  type ILogger,
  type DemoEngine,
  type GameSessionResult,
  type PentixGame,
  type PentixGameSession,
  type PieceIdSelector,
  type SessionActionLog,
  type User,
} from '#pentix/core'
import { v7 as uuidv7 } from 'uuid'

import { createPentixApp } from './app.js'
import { AuthService } from './auth.js'
import { ClientLogService } from './client-logs.js'
import { DemoRunService } from './demo-runs.js'
import { HighScoreService } from './high-scores.js'
import { HttpError, HttpStatus, notFoundFor } from './http.js'
import { importFinishedSession } from './session-imports.js'
import { createInMemoryStorage } from './storage/memory.js'
import type { PentixStorage } from './storage/repositories.js'
import { UserSettingsService } from './user-settings.js'

export interface PentixServerContext {
  readonly createId?: () => string
  readonly selectPieceId?: PieceIdSelector
  /**
   * Persistence used by the lifecycle. Defaults to in-memory storage so tests
   * and non-durable runs stay deterministic.
   */
  readonly storage?: PentixStorage
  /** The engines a demo run competes. Defaults to every registered engine. */
  readonly demoEngines?: readonly DemoEngine[]
  /** The level demo sessions open at. Defaults to the demo's starting level. */
  readonly demoStartingLevel?: number
  /** Millisecond clock used to time demo `plan` calls. Defaults to `performance.now()`. */
  readonly demoPlanClock?: () => number
  /** Clock used to stamp a high-score achievement date. Defaults to the real clock. */
  readonly highScoreClock?: () => Date
  /** Clock used to stamp a token date and a login failure window. Defaults to the real clock. */
  readonly authClock?: () => Date
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
  /** The sink for browser log batches. Defaults to a logger that writes nothing. */
  readonly clientLogger?: ILogger
}

export interface PentixServerStartOptions {
  readonly host?: string
  readonly port?: number
  readonly context?: PentixServerContext
}

export interface PentixServerHandle {
  readonly server: Server
  readonly url: string
  close(): Promise<void>
}

/** One retained session of a game, with its optional log and retained user. */
export interface GameSessionRecord {
  readonly session: GameSessionResult
  readonly log?: SessionActionLog
  readonly user?: User
}

/** One stored session with its optional log and its game. */
export interface StoredSession {
  readonly session: GameSessionResult
  readonly log?: SessionActionLog
  readonly game: PentixGame
}

const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 3100

/** Everything one lifecycle reads and writes. */
export interface PentixGameLifecycleOptions {
  /** Makes one new identity for a user, a game, or a session. */
  readonly createId: () => string
  /** The piece selector of every game. Defaults to the catalog pick. */
  readonly selectPieceId?: PieceIdSelector
  /** Persistence. Defaults to in-memory storage. */
  readonly storage?: PentixStorage
  /** The engines that own an AI user. Defaults to every registered engine. */
  readonly demoEngines?: readonly DemoEngine[]
  /** The score tables. Defaults to a service over the storage rows. */
  readonly highScores?: HighScoreService
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

export class PentixGameLifecycle {
  private readonly games = new Map<string, PentixGame>()
  private readonly sessions = new Map<string, PentixGameSession>()
  private readonly sessionResults = new Map<string, GameSessionResult>()
  private readonly sessionLogs = new Map<string, SessionActionLog>()
  private readonly sessionIdsByGame = new Map<string, Set<string>>()
  private readonly users = new Map<string, User>()
  private readonly createId: () => string
  private readonly selectPieceId?: PieceIdSelector
  private readonly storage: PentixStorage
  private readonly demoEngines: readonly DemoEngine[]
  private readonly highScores: HighScoreService
  private readonly logger: ILogger

  constructor(options: PentixGameLifecycleOptions) {
    const storage = options.storage ?? createInMemoryStorage()
    this.createId = options.createId
    this.selectPieceId = options.selectPieceId
    this.storage = storage
    this.demoEngines = options.demoEngines ?? demoEngineRegistry.list()
    this.highScores =
      options.highScores ?? new HighScoreService(storage.highScores)
    this.logger = options.logger ?? createNoopLogger()
  }

  /**
   * Hydrates the working set from the repositories. Must run once before the
   * lifecycle accepts requests. `createPentixServer` starts the lifecycle during
   * startup.
   */
  async load(): Promise<void> {
    const [users, games, sessionLogs] = await Promise.all([
      this.storage.users.load(),
      this.storage.games.load(),
      this.storage.sessions.load(),
    ])

    this.users.clear()
    for (const user of users.users) {
      this.users.set(user.id, user)
    }

    await this.seedDemoEngineUsers()

    this.games.clear()
    for (const game of games.games) {
      this.games.set(game.id, game)
    }

    this.sessions.clear()
    this.sessionResults.clear()
    this.sessionLogs.clear()
    this.sessionIdsByGame.clear()
    for (const result of sessionLogs.results) {
      const game = this.games.get(result.gameId)
      if (game === undefined) {
        throw new Error(
          `PentixGameSession ${result.id} references missing PentixGame ${result.gameId}.`,
        )
      }

      this.sessionResults.set(result.id, result)
      this.indexSession(result)
    }

    for (const log of sessionLogs.sessions) {
      const game = this.games.get(log.gameId)
      if (game === undefined) {
        throw new Error(
          `PentixGameSession ${log.sessionId} references missing PentixGame ${log.gameId}.`,
        )
      }

      const session = replayPentixGameSession(log, game)
      const result = toGameSessionResult(session, {
        ...(log.level === undefined ? {} : { level: log.level }),
        ...(log.seedColumn === undefined ? {} : { seedColumn: log.seedColumn }),
      })
      this.sessionLogs.set(log.sessionId, log)
      this.sessions.set(log.sessionId, session)
      this.sessionResults.set(result.id, result)
      this.indexSession(result)
    }

    // An upgraded store holds finished sessions but no score rows. Rebuild the
    // tables once from those sessions, using the UUIDv7 date of each session id.
    await this.highScores.backfill(
      this.sessionResults.values(),
      (userId) => this.users.get(userId),
    )

    this.logger.info('PentixServer working set loaded', {
      userCount: this.users.size,
      gameCount: this.games.size,
      sessionCount: this.sessionResults.size,
    })
  }

  /**
   * Retains one AI user per configured demo engine. A retained row with the same
   * engine binding is reused, so a restart creates nothing twice.
   */
  private async seedDemoEngineUsers(): Promise<void> {
    const byEngineId = new Map<string, User>()
    for (const user of this.users.values()) {
      if (user.engineId !== undefined) {
        byEngineId.set(user.engineId, user)
      }
    }

    for (const engine of this.demoEngines) {
      if (byEngineId.has(engine.id)) {
        continue
      }

      const user = createUser({
        id: this.createId(),
        name: engine.name,
        type: 'ai',
        engineId: engine.id,
      })
      await this.storage.users.create(user)
      this.users.set(user.id, user)
      byEngineId.set(engine.id, user)
    }
  }

  async createGame(name = ''): Promise<PentixGame> {
    const game = createPentixGame({
      id: this.createId(),
      name,
      selectPieceId: this.selectPieceId,
    })
    await this.storage.games.create(game)
    this.games.set(game.id, game)
    this.logger.info('Game created', { gameId: game.id })
    return game
  }

  getGame(gameId: string): PentixGame | undefined {
    return this.games.get(gameId)
  }

  /** Returns the retained action log of one session, or `undefined`. */
  getSessionLog(sessionId: string): SessionActionLog | undefined {
    return this.sessionLogs.get(sessionId)
  }

  /** Returns the retained replayed session, or `undefined`. */
  getReplayedSession(sessionId: string): PentixGameSession | undefined {
    return this.sessions.get(sessionId)
  }

  /**
   * Returns one stored session with its optional log and its game. A session
   * that is absent, or that lost its result or its game, answers `undefined`.
   */
  findStoredSession(sessionId: string): StoredSession | undefined {
    const session = this.sessionResults.get(sessionId)
    const log = this.sessionLogs.get(sessionId)
    const game =
      session === undefined ? undefined : this.games.get(session.gameId)
    if (session === undefined || game === undefined) {
      return undefined
    }

    return Object.freeze({
      session,
      ...(log === undefined ? {} : { log }),
      game,
    })
  }

  /** Returns one finished stored session with its log and its game. */
  findFinishedSession(sessionId: string): StoredSession | undefined {
    const stored = this.findStoredSession(sessionId)

    return stored === undefined || stored.session.status !== 'game-over'
      ? undefined
      : stored
  }

  /**
   * Returns every retained session of one game with its log and retained user.
   * The read uses the in-memory index and touches no repository.
   */
  listGameSessions(gameId: string): readonly GameSessionRecord[] {
    const sessionIds = this.sessionIdsByGame.get(gameId)
    if (sessionIds === undefined) {
      return Object.freeze([])
    }

    const records: GameSessionRecord[] = []
    for (const sessionId of sessionIds) {
      const session = this.sessionResults.get(sessionId)
      if (session === undefined) {
        continue
      }

      const log = this.sessionLogs.get(sessionId)
      const user = this.users.get(session.userId)
      records.push(
        Object.freeze({
          session,
          ...(log === undefined ? {} : { log }),
          ...(user === undefined ? {} : { user }),
        }),
      )
    }

    return Object.freeze(records)
  }

  /** Adds one session id to its game's index. */
  private indexSession(session: { readonly id: string; readonly gameId: string }): void {
    const sessionIds =
      this.sessionIdsByGame.get(session.gameId) ?? new Set<string>()
    sessionIds.add(session.id)
    this.sessionIdsByGame.set(session.gameId, sessionIds)
  }

  /**
   * Retains a game that another service already stored, such as a stored game
   * that a replay extended. The caller owns the repository write.
   */
  retainGame(game: PentixGame): void {
    this.games.set(game.id, game)
  }

  /**
   * Retains a session that another service already stored, such as a finished
   * demo session. The caller owns the repository write, so this method touches
   * no storage.
   */
  retainSession(
    session: PentixGameSession,
    log: SessionActionLog,
    game: PentixGame,
  ): void {
    const result = toGameSessionResult(session, {
      ...(log.level === undefined ? {} : { level: log.level }),
      ...(log.seedColumn === undefined ? {} : { seedColumn: log.seedColumn }),
    })
    this.games.set(game.id, game)
    this.sessions.set(session.id, session)
    this.sessionResults.set(result.id, result)
    this.sessionLogs.set(log.sessionId, log)
    this.indexSession(result)
  }

  /** Retains one statistics-only AI session result. */
  retainResult(result: GameSessionResult, game: PentixGame): void {
    this.games.set(game.id, game)
    this.sessionResults.set(result.id, result)
    this.indexSession(result)
  }

  /**
   * Drops one retained session, its log, and its place in the game index. The
   * replacement rule calls it after it deleted the stored rows of that session.
   */
  forgetSession(sessionId: string): void {
    const session = this.sessionResults.get(sessionId)
    this.sessions.delete(sessionId)
    this.sessionResults.delete(sessionId)
    this.sessionLogs.delete(sessionId)
    if (session !== undefined) {
      this.sessionIdsByGame.get(session.gameId)?.delete(sessionId)
    }
  }

  async createUser(name: string): Promise<User> {
    const normalizedName = name.trim()
    for (const existingUser of this.users.values()) {
      if (existingUser.name.toLowerCase() === normalizedName.toLowerCase()) {
        throw new HttpError(HttpStatus.conflict409, `User with name "${normalizedName}" already exists.`)
      }
    }

    const user = createUser({
      id: this.createId(),
      name: normalizedName,
      type: 'human',
    })
    await this.storage.users.create(user)
    this.users.set(user.id, user)
    this.logger.info('User created', { userId: user.id })
    return user
  }

  /**
   * Returns the human user of one name, without a case difference, or
   * `undefined`. The authentication service owns the lookup that a login uses.
   */
  findHumanUserByName(name: string): User | undefined {
    const normalizedName = name.trim()
    for (const user of this.users.values()) {
      if (
        user.type === 'human' &&
        user.name.toLowerCase() === normalizedName.toLowerCase()
      ) {
        return user
      }
    }

    return undefined
  }

  getUser(userId: string): User | undefined {
    return this.users.get(userId)
  }

  /** Returns the AI user id bound to a demo engine, or `undefined`. */
  getEngineUserId(engineId: string): string | undefined {
    for (const user of this.users.values()) {
      if (user.engineId === engineId) {
        return user.id
      }
    }

    return undefined
  }

  listUsers(): User[] {
    return [...this.users.values()]
  }

  async createSession(userId: string, gameId?: string): Promise<PentixGameSession> {
    if (this.getUser(userId) === undefined) {
      throw notFoundFor('User', userId)
    }

    const game =
      gameId === undefined ? await this.createGame() : this.getGame(gameId)
    if (game === undefined) {
      throw notFoundFor('PentixGame', String(gameId))
    }

    const session = createPentixGameSession({
      id: this.createId(),
      userId,
      game,
    })
    const result = toGameSessionResult(session)
    const log = this.createEmptyLog(session)
    await this.storage.sessions.create(log)
    this.sessionLogs.set(session.id, log)
    this.sessionResults.set(result.id, result)
    this.sessions.set(session.id, session)
    this.indexSession(result)
    this.logger.info('Session started', {
      sessionId: session.id,
      userId,
      gameId: game.id,
    })
    return session
  }

  async advanceSession(sessionId: string): Promise<PentixGameSession> {
    const session = this.sessions.get(sessionId)
    if (session === undefined) {
      throw notFoundFor('PentixGameSession', sessionId)
    }

    const game = this.games.get(session.gameId)
    if (game === undefined) {
      throw notFoundFor('PentixGame', session.gameId)
    }

    const result = advancePentixGameSession(
      session,
      game,
      this.selectPieceId,
    )
    await this.storage.games.save(result.game)
    this.games.set(result.game.id, result.game)
    this.sessions.set(result.session.id, result.session)
    this.sessionResults.set(
      result.session.id,
      toGameSessionResult(result.session),
    )
    await this.recordFinished(session, result.session)
    return result.session
  }

  private createEmptyLog(session: PentixGameSession): SessionActionLog {
    return Object.freeze({
      sessionId: session.id,
      userId: session.userId,
      gameId: session.gameId,
      pieces: Object.freeze([]),
    })
  }

  /**
   * Submits one score when a session changes to `game-over`. The session log is
   * already stored, and a missing user leaves the tables alone.
   */
  private async recordFinished(
    before: PentixGameSession,
    after: PentixGameSession,
  ): Promise<void> {
    if (before.status === 'game-over' || after.status !== 'game-over') {
      return
    }

    const user = this.users.get(after.userId)
    if (user === undefined) {
      return
    }

    await this.highScores.submit({
      sessionId: after.id,
      userId: user.id,
      name: user.name,
      type: user.type,
      score: after.statistics.score,
    })
    this.logger.info('Session finished', {
      sessionId: after.id,
      userId: user.id,
      score: after.statistics.score,
    })
  }
}

function formatHostForUrl(host: string): string {
  if (host.startsWith('[') && host.endsWith(']')) {
    return host
  }

  return host.includes(':') ? `[${host}]` : host
}

export async function createPentixServer(
  context: PentixServerContext = {},
): Promise<Server> {
  const createId = context.createId ?? uuidv7
  const storage = context.storage ?? createInMemoryStorage()
  const engines = context.demoEngines ?? demoEngineRegistry.list()
  const logger = context.logger ?? createNoopLogger()
  const clientLogger = context.clientLogger ?? createNoopLogger()
  const highScores = new HighScoreService(
    storage.highScores,
    context.highScoreClock,
    logger,
  )
  await highScores.load()
  const lifecycle = new PentixGameLifecycle({
    createId,
    selectPieceId: context.selectPieceId,
    storage,
    demoEngines: engines,
    highScores,
    logger,
  })
  await lifecycle.load()
  const auth = new AuthService({
    users: lifecycle,
    credentials: storage.credentials,
    tokens: storage.tokens,
    clock: context.authClock ?? utcInstantNow,
    logger,
  })
  await auth.sweepExpiredTokens()
  const userSettings = new UserSettingsService({
    repository: storage.userSettings,
    logger,
  })
  const demoRuns = new DemoRunService(createId, {
    selectPieceId: context.selectPieceId,
    engines,
    startingLevel: context.demoStartingLevel,
    clock: context.demoPlanClock,
    storage,
    highScores,
    logger,
    resolveEngineUserId(engineId: string): string {
      const userId = lifecycle.getEngineUserId(engineId)
      if (userId === undefined) {
        throw new Error(`No AI user is bound to demo engine '${engineId}'.`)
      }

      return userId
    },
    resolveEngineUserName(engineId: string): string {
      const userId = lifecycle.getEngineUserId(engineId)
      const user = userId === undefined ? undefined : lifecycle.getUser(userId)
      return user?.name ?? engineId
    },
    retainSession(result, game) {
      lifecycle.retainResult(result, game)
    },
  })
  const app = createPentixApp(
    {
      lifecycle,
      demoRuns,
      highScores,
      clientLogs: new ClientLogService(clientLogger),
      sessionImports: (request, user) =>
        importFinishedSession(
          {
            storage,
            highScores,
            lifecycle,
            createId,
            logger,
          },
          request,
          user,
        ),
      auth,
      userSettings,
    },
    logger,
  )

  return createAdaptorServer({ fetch: app.fetch }) as Server
}

export async function startPentixServer(
  options: PentixServerStartOptions = {},
): Promise<PentixServerHandle> {
  const host = options.host ?? process.env.PENTIX_SERVER_HOST ?? DEFAULT_HOST
  const configuredPort =
    options.port ?? Number(process.env.PENTIX_SERVER_PORT ?? DEFAULT_PORT)
  const server = await createPentixServer(options.context)

  await new Promise<void>((resolve, reject) => {
    const handleError = (error: Error) => {
      server.off('listening', handleListening)
      reject(error)
    }

    const handleListening = () => {
      server.off('error', handleError)
      resolve()
    }

    server.once('error', handleError)
    server.once('listening', handleListening)
    server.listen(configuredPort, host)
  })

  const address = server.address()
  const port =
    typeof address === 'object' && address !== null
      ? address.port
      : configuredPort
  const normalizedHost =
    typeof address === 'object' &&
    address !== null &&
    address.address !== '::' &&
    address.address !== ''
      ? address.address
      : host

  return {
    server,
    url: `http://${formatHostForUrl(normalizedHost)}:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error)
            return
          }

          resolve()
        })
      }),
  }
}

export { DemoRunService }
export type {
  DemoRunEngineStanding,
  DemoRunGameResult,
  DemoRunGameStanding,
  DemoRunServiceOptions,
  DemoRunSnapshot,
  DemoRunStatus,
} from './demo-runs.js'
