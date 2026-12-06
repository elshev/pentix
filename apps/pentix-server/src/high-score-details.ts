/**
 * Builds one high-score detail from lifecycle memory: the row, its replayed
 * session statistics, and the score statistics of the best finished sessions of
 * that game.
 *
 * The builder reads no repository. `PentixGameLifecycle.load` already replayed
 * every stored human log and read every AI result, so the detail answers from the
 * retained session results. The stored game and the human action logs belong to
 * the game replay route.
 */
import type {
  GameSessionActionCounts,
  GameSessionStatistics,
  UserType,
} from '#pentix/core'
import {
  rankGameSessions,
  toBestSession,
  type BestSessionSummary,
} from './best-sessions.js'
import type { HighScoreService } from './high-scores.js'
import type { PentixGameLifecycle } from './server.js'

/** The session statistics of the expanded row, without the piece counts. */
export interface HighScoreDetailStatistics {
  readonly score: number
  readonly level: number
  readonly clearedLines: number
  readonly blocks: number
  readonly actions: GameSessionActionCounts
}

/** One row with its session statistics and the best sessions of its game. */
export interface HighScoreDetail {
  readonly sessionId: string
  readonly name: string
  readonly score: number
  readonly achievedAt: string
  readonly type: UserType
  readonly gameId: string
  readonly statistics: HighScoreDetailStatistics
  readonly bestSessions: readonly BestSessionSummary[]
}

function toStatistics(
  statistics: GameSessionStatistics,
): HighScoreDetailStatistics {
  return Object.freeze({
    score: statistics.score,
    level: statistics.level,
    clearedLines: statistics.clearedLines,
    blocks: statistics.blocks,
    actions: statistics.actions,
  })
}

/**
 * Returns the detail of one high-score row, or `undefined` when the row, its
 * stored log, or its stored game is absent.
 */
export function buildHighScoreDetail(
  lifecycle: PentixGameLifecycle,
  highScores: HighScoreService,
  sessionId: string,
  bestSessionCount: number,
): HighScoreDetail | undefined {
  const row = highScores.find(sessionId)
  const stored = lifecycle.findStoredSession(sessionId)
  if (row === undefined || stored === undefined) {
    return undefined
  }

  const bestSessions = rankGameSessions(
    lifecycle,
    highScores,
    stored.session.gameId,
    bestSessionCount,
  ).map((ranked) => toBestSession(ranked))

  return Object.freeze({
    sessionId: row.sessionId,
    name: row.name,
    score: row.score,
    achievedAt: row.achievedAt,
    type: row.type,
    gameId: stored.session.gameId,
    statistics: toStatistics(stored.session.statistics),
    bestSessions: Object.freeze(bestSessions),
  })
}
