/**
 * Builds one game high-score list from lifecycle memory: the best finished
 * sessions of the game of one row, with one row per user.
 *
 * The ranking reads the stored sessions, not the global high-score tables, so a
 * session that missed the global table still ranks in its own game. The cap
 * follows the user dedupe, so a user with several rows never shrinks the list
 * below the available distinct users.
 */
import {
  GAME_HIGH_SCORE_ROW_COUNT,
  type UserType,
} from '#pentix/core'
import {
  rankAllGameSessions,
  toBestSession,
} from './best-sessions.js'
import {
  toHighScoreView,
  type HighScoreListType,
  type HighScoreService,
  type HighScoreView,
} from './high-scores.js'
import type { PentixGameLifecycle } from './server.js'

/** One game high-score list as the endpoint returns it. */
export interface GameHighScoreList {
  readonly gameId: string
  readonly type: HighScoreListType
  readonly scores: readonly HighScoreView[]
}

function keepsType(type: HighScoreListType, rowType: UserType): boolean {
  return type === 'both' || type === rowType
}

/**
 * Returns the best finished sessions of one game, or `undefined` when the named
 * session, its log, or its game is absent. The named session must be finished,
 * because the caller expands one stored score row.
 */
export function buildGameHighScores(
  lifecycle: PentixGameLifecycle,
  highScores: HighScoreService,
  sessionId: string,
  type: HighScoreListType,
): GameHighScoreList | undefined {
  const stored = lifecycle.findFinishedSession(sessionId)
  if (stored === undefined) {
    return undefined
  }

  const seenUsers = new Set<string>()
  const scores: HighScoreView[] = []
  for (const ranked of rankAllGameSessions(
    lifecycle,
    highScores,
    stored.session.gameId,
  )) {
    const row = toBestSession(ranked)
    if (!keepsType(type, row.type) || seenUsers.has(row.userId)) {
      continue
    }

    seenUsers.add(row.userId)
    scores.push(toHighScoreView(row))
    if (scores.length === GAME_HIGH_SCORE_ROW_COUNT) {
      break
    }
  }

  return Object.freeze({
    gameId: stored.session.gameId,
    type,
    scores: Object.freeze(scores),
  })
}
