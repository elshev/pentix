/**
 * Imports one finished browser session: replay its action log, store the session,
 * and submit its score.
 *
 * A body without `gameId` creates its own game, as the first import of a browser
 * game does. A body with `gameId` replays a stored game, so the session lands on
 * that game and follows the replacement rule of `replayed-sessions.ts`.
 *
 * A body with `engineId` names a demo engine, so its player is the AI user of that
 * engine and the request needs no token. Such a body may omit `gameId`; the AI
 * session then gets a game of its own.
 */
import {
  createNoopLogger,
  createPentixGame,
  ensurePentixGamePieceAtIndex,
  replayPentixGameSession,
  toGameSessionResult,
  type ILogger,
  type PentixGame,
  type SessionActionLog,
  type User,
} from '#pentix/core'
import type { HighScoreService } from './high-scores.js'
import { HttpError, HttpStatus, notFoundFor } from './http.js'
import {
  recordReplayedSession,
  type ReplayedSessionResult,
} from './replayed-sessions.js'
import type { PentixGameLifecycle } from './server.js'
import type { PentixStorage } from './storage/repositories.js'

/** One finished game as the browser sends it. */
export interface SessionImportRequest {
  readonly openingLevel: number
  readonly pieceIds: readonly number[]
  readonly pieces: readonly string[]
  /** The stored game that this session replays, when it replays one. */
  readonly gameId?: string
  /** The demo engine that played this session, when a rail board sent it. */
  readonly engineId?: string
  /** The column of the seeded demo mino, when a rail board sent it. */
  readonly seedColumn?: number
}

/** The stored result of one import. */
export interface SessionImportResult extends ReplayedSessionResult {
  readonly sessionId: string
  readonly score: number
  readonly clearedLines: number
  readonly blocks: number
}

/** Everything one import may touch. */
export interface SessionImportDependencies {
  readonly storage: PentixStorage
  readonly highScores: HighScoreService
  readonly lifecycle: PentixGameLifecycle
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
/** The one message of a body whose piece list does not match the stored game. */
const REPLAY_PIECE_MISMATCH = 'Replay piece ids do not match the stored game.'

/**
 * Extends one stored game to the body piece ids. The stored ids must be a prefix
 * of the body list, so a replay never changes the sequence that it names. A body
 * that holds the stored list answers the stored game unchanged.
 */
export function withReplayPieceIds(
  game: PentixGame,
  pieceIds: readonly number[],
): PentixGame {
  if (pieceIds.length < game.pieceIds.length) {
    throw new HttpError(HttpStatus.badRequest400, REPLAY_PIECE_MISMATCH)
  }

  for (let index = 0; index < game.pieceIds.length; index += 1) {
    if (pieceIds[index] !== game.pieceIds[index]) {
      throw new HttpError(HttpStatus.badRequest400, REPLAY_PIECE_MISMATCH)
    }
  }
  if (pieceIds.length === game.pieceIds.length) {
    return game
  }

  let extended = game
  for (let index = game.pieceIds.length; index < pieceIds.length; index += 1) {
    const nextId = pieceIds[index]
    extended = ensurePentixGamePieceAtIndex(extended, index, () => nextId)
  }

  return extended
}

/**
 * Returns the player of one import. A body without `engineId` takes the user of
 * its bearer token, which must be human. A body with `engineId` takes the AI user
 * of that engine, so it needs no token.
 */
function resolvePlayer(
  lifecycle: PentixGameLifecycle,
  request: SessionImportRequest,
  user: User | undefined,
): User {
  if (request.engineId === undefined) {
    if (user === undefined) {
      throw new HttpError(
        HttpStatus.unauthorized401,
        'Authentication is required.',
      )
    }
    if (user.type !== 'human') {
      throw new HttpError(
        HttpStatus.forbidden403,
        'An AI user cannot import a browser session.',
      )
    }

    return user
  }

  const engineUserId = lifecycle.getEngineUserId(request.engineId)
  const player =
    engineUserId === undefined ? undefined : lifecycle.getUser(engineUserId)
  if (player === undefined) {
    throw notFoundFor('Demo engine', request.engineId)
  }

  return player
}



/**
 * Imports one finished session and answers its stored values. A replay that
 * does not end the session is refused before any write, and the session log is
 * stored before the score row.
 */
export async function importFinishedSession(
  dependencies: SessionImportDependencies,
  request: SessionImportRequest,
  user: User | undefined,
): Promise<SessionImportResult> {
  if (request.pieces.length >= request.pieceIds.length) {
    throw new HttpError(
      HttpStatus.badRequest400,
      'pieceIds must hold one id more than the number of pieces.',
    )
  }
  if (
    request.engineId !== undefined &&
    request.seedColumn === undefined
  ) {
    throw new HttpError(
      HttpStatus.badRequest400,
      'A demo replay must name its seed column.',
    )
  }
  if (request.seedColumn !== undefined && request.engineId === undefined) {
    throw new HttpError(
      HttpStatus.badRequest400,
      'Seed column requires an engine id.',
    )
  }

  const player = resolvePlayer(dependencies.lifecycle, request, user)
  const storedGame =
    request.gameId === undefined
      ? undefined
      : dependencies.lifecycle.getGame(request.gameId)
  if (request.gameId !== undefined && storedGame === undefined) {
    throw notFoundFor('PentixGame', request.gameId)
  }

  const game =
    storedGame === undefined
      ? buildImportedGame(dependencies.createId(), request.pieceIds)
      : withReplayPieceIds(storedGame, request.pieceIds)
  if (
    request.seedColumn !== undefined &&
    request.seedColumn >= game.board.width
  ) {
    throw new HttpError(
      HttpStatus.badRequest400,
      `Seed column must be an integer from 0 to ${game.board.width - 1}.`,
    )
  }

  const sessionId = dependencies.createId()
  const log: SessionActionLog = Object.freeze({
    sessionId,
    userId: player.id,
    gameId: game.id,
    level: request.openingLevel,
    ...(request.seedColumn === undefined
      ? {}
      : { seedColumn: request.seedColumn }),
    pieces: Object.freeze(
      request.pieces.map((actions, index) =>
        Object.freeze({ pieceId: request.pieceIds[index], actions }),
      ),
    ),
  })
  const session = replayPentixGameSession(log, game)
  const result = toGameSessionResult(session, {
    level: request.openingLevel,
    ...(request.seedColumn === undefined
      ? {}
      : { seedColumn: request.seedColumn }),
  })

  if (session.status !== 'game-over') {
    throw new HttpError(
      HttpStatus.conflict409,
      'Imported session did not reach game over.',
    )
  }

  // A new game lands before its session. A stored game extends through the
  // replacement rule, so a replay that stores nothing changes no row.
  if (storedGame === undefined) {
    await dependencies.storage.games.create(game)
  }

  const recorded = await recordReplayedSession(
    {
      storage: dependencies.storage,
      highScores: dependencies.highScores,
      lifecycle: dependencies.lifecycle,
      ...(dependencies.logger === undefined
        ? {}
        : { logger: dependencies.logger }),
    },
    {
      session,
      result,
      log,
      game,
      user: player,
      ...(storedGame === undefined || game === storedGame
        ? {}
        : { extendedGame: game }),
    },
  )
  const logger = dependencies.logger ?? createNoopLogger()
  logger.info('Session finished', {
    sessionId,
    userId: player.id,
    gameId: game.id,
    score: session.statistics.score,
    stored: recorded.stored,
    ...(request.engineId === undefined ? {} : { engineId: request.engineId }),
  })

  return Object.freeze({
    sessionId,
    score: session.statistics.score,
    clearedLines: session.statistics.clearedLines,
    blocks: session.statistics.blocks,
    stored: recorded.stored,
    ...(recorded.replacedSessionId === undefined
      ? {}
      : { replacedSessionId: recorded.replacedSessionId }),
  })
}
