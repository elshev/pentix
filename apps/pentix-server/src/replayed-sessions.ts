/**
 * Records the stored result of one finished replay of a stored game.
 *
 * One user keeps one result per game. A replay that beats that result replaces
 * the older session log and its score row. A replay that scores equal or lower
 * stores nothing, so the store does not grow by one log for every replay.
 *
 * The new session lands before the older rows leave, because a failed write must
 * never delete a result that the store cannot rebuild.
 */
import {
  createNoopLogger,
  type GameSessionResult,
  type ILogger,
  type PentixGame,
  type PentixGameSession,
  type SessionActionLog,
  type User,
} from '#pentix/core'
import { rankAllGameSessions, type GameSessionSource } from './best-sessions.js'
import type { HighScoreService } from './high-scores.js'
import type { PentixStorage } from './storage/repositories.js'

/** One ranked result of a user for a game, as the rule reads it. */
export interface UserGameResult {
  readonly sessionId: string
  readonly score: number
}

/** The lifecycle work that the rule reads and writes. A narrow view keeps the
 * rule testable without a whole `PentixGameLifecycle`.
 */
export interface ReplayedSessionLifecycle extends GameSessionSource {
  /** Retains a human session that this rule stored. */
  retainSession(
    session: PentixGameSession,
    log: SessionActionLog,
    game: PentixGame,
  ): void
  /** Retains a statistics-only AI result that this rule stored. */
  retainResult(result: GameSessionResult, game: PentixGame): void
  /** Retains a stored game that this rule extended. */
  retainGame(game: PentixGame): void
  /** Drops a session that this rule deleted. */
  forgetSession(sessionId: string): void
}

/** Everything one replay record may touch. */
export interface ReplayedSessionDependencies {
  readonly storage: PentixStorage
  readonly highScores: HighScoreService
  readonly lifecycle: ReplayedSessionLifecycle
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

/** One finished replay as the rule accepts it. */
export interface ReplayedSessionRecord {
  readonly session: PentixGameSession
  readonly result: GameSessionResult
  readonly log: SessionActionLog
  readonly game: PentixGame
  readonly user: User
  /**
   * The stored game of `game.id` extended to the played sequence. The rule saves
   * it only when it stores the replay, so a replay that stores nothing leaves
   * every stored row as it was.
   */
  readonly extendedGame?: PentixGame
}

/** What the store did with one replay. */
export interface ReplayedSessionResult {
  /** True when the store holds the session of this replay. */
  readonly stored: boolean
  /** The session that this replay replaced, when it replaced one. */
  readonly replacedSessionId?: string
}

/**
 * Returns the best finished session of one user for one game, or `undefined`
 * when that user never finished that game. The ranking orders by score, then
 * date, then session id, so the first row of that user is its best result.
 */
export function bestFinishedSessionOfUser(
  lifecycle: GameSessionSource,
  highScores: HighScoreService,
  gameId: string,
  userId: string,
): UserGameResult | undefined {
  for (const ranked of rankAllGameSessions(lifecycle, highScores, gameId)) {
    if (ranked.record.session.userId === userId) {
      return Object.freeze({
        sessionId: ranked.record.session.id,
        score: ranked.record.session.statistics.score,
      })
    }
  }

  return undefined
}

/**
 * Stores one finished replay under its game and user. It stores nothing when the
 * user already holds an equal or better result for that game, and it replaces the
 * older result when the replay scores higher.
 */
export async function recordReplayedSession(
  dependencies: ReplayedSessionDependencies,
  record: ReplayedSessionRecord,
): Promise<ReplayedSessionResult> {
  const logger = dependencies.logger ?? createNoopLogger()
  const { session, result, log, game, user, extendedGame } = record
  const isAi = user.type === 'ai'
  const score = result.statistics.score
  const current = bestFinishedSessionOfUser(
    dependencies.lifecycle,
    dependencies.highScores,
    game.id,
    user.id,
  )

  if (current !== undefined && score <= current.score) {
    logger.info('Replayed session not stored', {
      sessionId: session.id,
      gameId: game.id,
      userId: user.id,
      score,
      currentScore: current.score,
    })

    return Object.freeze({ stored: false })
  }

  // The extended game lands only now, so a replay that stores nothing leaves the
  // stored sequence as it was.
  if (extendedGame !== undefined) {
    await dependencies.storage.games.save(extendedGame)
    dependencies.lifecycle.retainGame(extendedGame)
  }

  if (isAi) {
    await dependencies.storage.sessions.saveResult(result)
  } else {
    await dependencies.storage.sessions.create(log)
  }
  await dependencies.highScores.submit({
    sessionId: result.id,
    userId: user.id,
    name: user.name,
    type: user.type,
    score,
  })

  if (current !== undefined) {
    await dependencies.storage.sessions.delete(current.sessionId)
    await dependencies.highScores.remove(current.sessionId)
    dependencies.lifecycle.forgetSession(current.sessionId)
  }

  if (isAi) {
    dependencies.lifecycle.retainResult(result, game)
  } else {
    dependencies.lifecycle.retainSession(session, log, game)
  }
  logger.info('Replayed session stored', {
    sessionId: result.id,
    gameId: game.id,
    userId: user.id,
    score,
    replacedSessionId: current?.sessionId,
  })

  return Object.freeze({
    stored: true,
    ...(current === undefined ? {} : { replacedSessionId: current.sessionId }),
  })
}
