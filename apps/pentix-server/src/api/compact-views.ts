/**
 * Maps a game and a session to the compact bodies that the `/v1` routes return.
 *
 * A body carries one `cells` string instead of one object per cell, so a live
 * board keeps its size, its occupancy, and the piece key of every settled cell
 * in a short value.
 */
import {
  encodeBoardCells,
  encodePieceIds,
  encodeTimestamp,
  millisFromUtcDate,
  type PentixGame,
  type PentixGameSession,
  type UserType,
} from '../../../../packages/pentix-core/dist/index.js'
import type { HighScoreView } from '../high-scores.js'
import type {
  CompactPentixGame,
  CompactPentixGameSession,
} from './schemas.js'

/** One compact high-score entry: session id, name, score, date, and type. */
export type CompactHighScoreEntry = [string, string, number, string, UserType]

/** Returns one list entry as its five positions, in a fixed order. */
export function toCompactHighScore(view: HighScoreView): CompactHighScoreEntry {
  const milliseconds = millisFromUtcDate(view.achievedAt)
  if (milliseconds === undefined) {
    throw new Error(
      `High score ${view.sessionId} holds a date outside the UTC date form.`,
    )
  }

  return [
    view.sessionId,
    view.name,
    view.score,
    encodeTimestamp(milliseconds),
    view.type,
  ]
}

/** Returns the compact body of one game. */
export function toCompactGame(game: PentixGame): CompactPentixGame {
  return {
    id: game.id,
    name: game.name,
    width: game.board.width,
    height: game.board.height,
    cells: encodeBoardCells(game.board),
    availablePieceIds: encodePieceIds(game.availablePieceIds),
    pieceIds: encodePieceIds(game.pieceIds),
  }
}

/** Returns the compact body of one session. */
export function toCompactSession(
  session: PentixGameSession,
): CompactPentixGameSession {
  return {
    id: session.id,
    userId: session.userId,
    gameId: session.gameId,
    status: session.status,
    width: session.board.width,
    height: session.board.height,
    cells: encodeBoardCells(session.board),
    statistics: session.statistics,
    activePiece: session.activePiece,
    nextPieceKey: session.nextPieceKey,
    nextPieceIndex: session.nextPieceIndex,
  }
}
