/**
 * Builds the replay target of one stored high-score row: the compact game of the
 * stored session and that session's opening level.
 *
 * The body carries no action log. A log of a long session is the largest value
 * the server holds, and a start read stays small. The client plays its own game
 * on `game.pieceIds`, so the sequence is the one value a start needs.
 */
import { MIN_GAME_LEVEL, MAX_GAME_LEVEL } from '#pentix/core'
import { toCompactGame } from './api/compact-views.js'
import type { CompactPentixGame } from './api/schemas.js'
import type { PentixGameLifecycle } from './server.js'

/** One stored row reduced to the game of a replay and its opening level. */
export interface ReplayTarget {
  readonly sessionId: string
  /** The compact game body, with the whole piece sequence in `pieceIds`. */
  readonly game: CompactPentixGame
  /** The opening level of the stored log, when the log carries a legal one. */
  readonly level?: number
}

/**
 * Returns the level that the client may open, clamped to the selector range. A
 * stored log can hold a level outside it, because the import body accepts `1` to
 * `10`, and the client must never open a level that its selector cannot show.
 */
function openableLevel(level: number): number | undefined {
  if (!Number.isFinite(level)) {
    return undefined
  }

  return Math.min(MAX_GAME_LEVEL, Math.max(MIN_GAME_LEVEL, Math.trunc(level)))
}

/**
 * Returns the replay target of one stored session, or `undefined` when the
 * lifecycle holds no session, log, or game for that id. The builder reads
 * lifecycle memory only, so a read touches no repository and changes no row. The
 * session status is not consulted, because a high-score row names a finished
 * session only.
 */
export function buildReplayTarget(
  lifecycle: PentixGameLifecycle,
  sessionId: string,
): ReplayTarget | undefined {
  const stored = lifecycle.findStoredSession(sessionId)
  if (stored === undefined) {
    return undefined
  }

  const { session, game } = stored
  const level =
    session.level === undefined ? undefined : openableLevel(session.level)

  return Object.freeze({
    sessionId,
    game: Object.freeze(toCompactGame(game)),
    ...(level === undefined ? {} : { level }),
  })
}
