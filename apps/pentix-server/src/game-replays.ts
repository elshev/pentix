/**
 * Builds the replay body of one stored game from lifecycle memory: the game in
 * compact form and the best finished sessions with their action logs.
 *
 * A client replays a returned action list against the returned game, and a
 * human client starts a new session on the same `gameId`. The builder reads no
 * repository and changes nothing.
 */
import {
  encodeBoardLine,
  encodePieceIds,
  type PentixGame,
} from '#pentix/core'
import {
  rankAllGameSessions,
  toReplaySession,
  type ReplayableGameSession,
  type ReplaySession,
} from './best-sessions.js'
import type { HighScoreService } from './high-scores.js'
import type { PentixGameLifecycle } from './server.js'

/** The stored game as one compact replay input. */
export interface GameReplayGameView {
  readonly id: string
  readonly name: string
  readonly width: number
  readonly height: number
  /** One row-major line of `0` and `1`, `width * height` characters long. */
  readonly board: string
  /** One byte per piece id, base64 encoded. */
  readonly pieceIds: string
}

/** One stored game with the best finished sessions of that game. */
export interface GameReplay {
  readonly game: GameReplayGameView
  readonly bestSessions: readonly ReplaySession[]
}

function toGameView(game: PentixGame): GameReplayGameView {
  return Object.freeze({
    id: game.id,
    name: game.name,
    width: game.board.width,
    height: game.board.height,
    board: encodeBoardLine(game.board),
    pieceIds: encodePieceIds(game.pieceIds),
  })
}

/**
 * Returns the replay of one stored game, or `undefined` when the lifecycle
 * holds no game with that id.
 */
export function buildGameReplay(
  lifecycle: PentixGameLifecycle,
  highScores: HighScoreService,
  gameId: string,
  bestSessionCount: number,
): GameReplay | undefined {
  const game = lifecycle.getGame(gameId)
  if (game === undefined) {
    return undefined
  }

  const bestSessions = rankAllGameSessions(lifecycle, highScores, gameId)
    .flatMap((ranked) => {
      const log = ranked.record.log
      if (log === undefined) {
        return []
      }

      const replayable: ReplayableGameSession = {
        ...ranked,
        record: { ...ranked.record, log },
      }
      return [toReplaySession(replayable)]
    })
    .slice(0, bestSessionCount)

  return Object.freeze({
    game: toGameView(game),
    bestSessions: Object.freeze(bestSessions),
  })
}
