/**
 * Imports one finished browser session: replay its action log, store the game
 * and the session, and submit its score. The player comes from the bearer token
 * of the request, so the body carries no name and a guest writes nothing.
 */
import {
  createNoopLogger,
  createPentixGame,
  ensurePentixGamePieceAtIndex,
  replayPentixGameSession,
  type ILogger,
  type PentixGame,
  type PentixGameSession,
  type SessionActionLog,
  type User,
} from '../../../packages/pentix-core/dist/index.js'
import type { HighScoreService } from './high-scores.js'
import { HttpError, HttpStatus } from './http.js'
import type { PentixStorage } from './storage/repositories.js'

/** One finished game as the browser sends it. */
export interface SessionImportRequest {
  readonly openingLevel: number
  readonly pieceIds: readonly number[]
  readonly pieces: readonly string[]
}

/** The stored result of one import. */
export interface SessionImportResult {
  readonly sessionId: string
  readonly score: number
  readonly clearedLines: number
  readonly blocks: number
}

/** The lifecycle work that an import needs. */
export interface SessionImportLifecycle {
  retainSession(
    session: PentixGameSession,
    log: SessionActionLog,
    game: PentixGame,
  ): void
}

/** Everything one import may touch. */
export interface SessionImportDependencies {
  readonly storage: PentixStorage
  readonly highScores: HighScoreService
  readonly lifecycle: SessionImportLifecycle
  readonly createId: () => string
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

/**
 * Builds the game of one import from its piece ids. The selector replays the
 * ids in order, and the game is extended to hold every one of them.
 */
export function buildImportedGame(
  id: string,
  pieceIds: readonly number[],
): PentixGame {
  let cursor = 0
  const selectPieceId = () => {
    const pieceId = pieceIds[Math.min(cursor, pieceIds.length - 1)]
    cursor += 1
    return pieceId
  }
  const game = createPentixGame({ id, selectPieceId })

  return ensurePentixGamePieceAtIndex(
    game,
    pieceIds.length - 1,
    selectPieceId,
  )
}

/**
 * Imports one finished session and answers its stored values. A replay that
 * does not end the session is refused before any write, and the session log is
 * stored before the score row.
 */
export async function importFinishedSession(
  dependencies: SessionImportDependencies,
  request: SessionImportRequest,
  user: User,
): Promise<SessionImportResult> {
  if (request.pieces.length >= request.pieceIds.length) {
    throw new HttpError(
      HttpStatus.badRequest400,
      'pieceIds must hold one id more than the number of pieces.',
    )
  }

  const game = buildImportedGame(dependencies.createId(), request.pieceIds)
  const sessionId = dependencies.createId()
  const log: SessionActionLog = Object.freeze({
    sessionId,
    userId: user.id,
    gameId: game.id,
    level: request.openingLevel,
    pieces: Object.freeze(
      request.pieces.map((actions, index) =>
        Object.freeze({ pieceId: request.pieceIds[index], actions }),
      ),
    ),
  })
  const session = replayPentixGameSession(log, game)

  if (session.status !== 'game-over') {
    throw new HttpError(
      HttpStatus.conflict409,
      'Imported session did not reach game over.',
    )
  }

  await dependencies.storage.games.create(game)
  await dependencies.storage.sessions.create(log)
  await dependencies.highScores.submit({
    sessionId,
    userId: user.id,
    name: user.name,
    type: user.type,
    score: session.statistics.score,
  })
  dependencies.lifecycle.retainSession(session, log, game)
  const logger = dependencies.logger ?? createNoopLogger()
  logger.info('Session finished', {
    sessionId,
    userId: user.id,
    score: session.statistics.score,
  })

  return Object.freeze({
    sessionId,
    score: session.statistics.score,
    clearedLines: session.statistics.clearedLines,
    blocks: session.statistics.blocks,
  })
}
