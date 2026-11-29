/**
 * Builds one high-score detail from lifecycle memory: the row, its replayed
 * session statistics, and the score statistics of the best finished sessions of
 * that game.
 *
 * The builder reads no repository. `PentixGameLifecycle.load` already replayed
 * every stored log, so the detail answers from the retained sessions and logs.
 * The stored game and the action logs belong to
 * `GET /v1/games/{gameId}/replays`.
 */
import type {
  GameSessionActionCounts,
  GameSessionStatistics,
  UserType,
} from '../../../packages/pentix-core/dist/index.js'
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
  const session = lifecycle.getReplayedSession(sessionId)
  if (
    row === undefined ||
    session === undefined ||
    lifecycle.getSessionLog(sessionId) === undefined ||
    lifecycle.getGame(session.gameId) === undefined
  ) {
    return undefined
  }

  const bestSessions = rankGameSessions(
    lifecycle,
    highScores,
    session.gameId,
    bestSessionCount,
  ).map((ranked) => toBestSession(ranked))

  return Object.freeze({
    sessionId: row.sessionId,
    name: row.name,
    score: row.score,
    achievedAt: row.achievedAt,
    type: row.type,
    gameId: session.gameId,
    statistics: toStatistics(session.statistics),
    bestSessions: Object.freeze(bestSessions),
  })
}
