/**
 * Ranks the finished sessions of one game for the high-score detail and the
 * game replay.
 *
 * Both reads answer from lifecycle memory and order by score, then date, then
 * session id. One ranking keeps the two bodies in step, and one mapper per body
 * decides how much of a session that body carries.
 */
import type { SessionActionLog, UserType } from '#pentix/core'
import {
  achievedAtFromSessionId,
  type HighScoreService,
} from './high-scores.js'
import type { GameSessionRecord } from './server.js'
import { compareRankedRows } from './ranking.js'

/** The best-session count a score read uses when it names none. */
export const DEFAULT_BEST_SESSION_COUNT = 9

/** The most best sessions one score read returns. */
export const MAX_BEST_SESSION_COUNT = 32

/** One best session, reduced to the score statistics of a detail body. */
export interface BestSessionSummary {
  readonly sessionId: string
  readonly userId: string
  readonly name: string
  readonly type: UserType
  readonly score: number
  readonly clearedLines: number
  readonly blocks: number
  readonly achievedAt: string
}

/** One best session with every value a replay needs. */
export interface ReplaySession extends BestSessionSummary {
  readonly engineId?: string
  readonly level?: number
  readonly seedColumn?: number
  /** Per-piece action strings, aligned with the game piece sequence. */
  readonly actions: readonly string[]
}

/** One ranked session with the date that orders it. */
export interface RankedGameSession {
  readonly record: GameSessionRecord
  readonly achievedAt: string
}

/** One ranked session that still holds its replayable action log. */
export interface ReplayableGameSession extends RankedGameSession {
  readonly record: GameSessionRecord & { readonly log: SessionActionLog }
}

/** The lifecycle read that the rankings need. */
export interface GameSessionSource {
  listGameSessions(gameId: string): readonly GameSessionRecord[]
}

function compareRankedSessions(
  a: RankedGameSession,
  b: RankedGameSession,
): number {
  return compareRankedRows(
    {
      score: a.record.session.statistics.score,
      achievedAt: a.achievedAt,
      rowId: a.record.session.id,
    },
    {
      score: b.record.session.statistics.score,
      achievedAt: b.achievedAt,
      rowId: b.record.session.id,
    },
  )
}

/** One stored session with its log and its game. */

/**
 * Returns the per-piece action strings of one log, aligned with the game piece
 * sequence. An AI log drops every `T` code, because demo playback adds the tick
 * after each action and after the log ends.
 */
function toActions(
  log: SessionActionLog,
  type: UserType,
): readonly string[] {
  return Object.freeze(
    log.pieces.map((piece) =>
      type === 'ai' ? piece.actions.replaceAll('T', '') : piece.actions,
    ),
  )
}

/**
 * Returns every finished session of one game in table order. A date comes from
 * the high-score row when one exists, and from the UUIDv7 timestamp of the
 * session id otherwise. A session with neither date is skipped.
 */
export function rankAllGameSessions(
  lifecycle: GameSessionSource,
  highScores: HighScoreService,
  gameId: string,
): readonly RankedGameSession[] {
  const ranked: RankedGameSession[] = []
  for (const record of lifecycle.listGameSessions(gameId)) {
    if (record.session.status !== 'game-over') {
      continue
    }

    const achievedAt =
      highScores.find(record.session.id)?.achievedAt ??
      achievedAtFromSessionId(record.session.id)
    if (achievedAt === undefined) {
      continue
    }

    ranked.push({ record, achievedAt })
  }

  ranked.sort(compareRankedSessions)
  return Object.freeze(ranked)
}

/**
 * Returns the finished sessions of one game in table order, capped at `count`.
 * A date comes from the high-score row when one exists, and from the UUIDv7
 * timestamp of the session id otherwise. A session with neither date is
 * skipped.
 */
export function rankGameSessions(
  lifecycle: GameSessionSource,
  highScores: HighScoreService,
  gameId: string,
  bestSessionCount: number,
): readonly RankedGameSession[] {
  return Object.freeze(
    rankAllGameSessions(lifecycle, highScores, gameId).slice(0, bestSessionCount),
  )
}

/** Reduces one ranked session to the score statistics of a detail body. */
export function toBestSession(ranked: RankedGameSession): BestSessionSummary {
  const { session, user } = ranked.record
  return Object.freeze({
    sessionId: session.id,
    userId: session.userId,
    name: user?.name ?? session.userId,
    type: user?.type ?? 'human',
    score: session.statistics.score,
    clearedLines: session.statistics.clearedLines,
    blocks: session.statistics.blocks,
    achievedAt: ranked.achievedAt,
  })
}

/** Expands one ranked session to the values of a replay body. */
export function toReplaySession(ranked: ReplayableGameSession): ReplaySession {
  const { log, user } = ranked.record
  const type: UserType = user?.type ?? 'human'
  return Object.freeze({
    ...toBestSession(ranked),
    ...(user?.engineId === undefined ? {} : { engineId: user.engineId }),
    ...(log.level === undefined ? {} : { level: log.level }),
    ...(log.seedColumn === undefined ? {} : { seedColumn: log.seedColumn }),
    actions: toActions(log, type),
  })
}
