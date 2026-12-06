/** Session snapshot types and factories for a Pentix game session. */
import {
  createBoard,
  createBoardSnapshot,
  type Board,
  type BoardSnapshot,
} from './board.js'
import {
  getPieceDefinitionById,
  PIECE_CATALOG,
  drawablePieceIdsForExtraLevel,
  type PieceKey,
} from './catalog.js'
import {
  ensurePentixGamePieceAtIndex,
  type PentixGame,
  type PieceIdSelector,
} from './game.js'
import type { RotationAngle } from './piece.js'
import { requireNonEmptyText } from './text.js'

export type GameSessionStatus = 'active' | 'game-over'

/** Actions applied to a session: any move, rotation, or hard drop. */
export interface GameSessionActionCounts {
  readonly moves: number
  readonly rotates: number
  readonly drops: number
}

export interface GameSessionStatistics {
  readonly score: number
  readonly level: number
  readonly clearedLines: number
  readonly blocks: number
  readonly actions: GameSessionActionCounts
  readonly pieceCounts: Readonly<Record<PieceKey, number>>
}

export interface BoardPosition {
  readonly row: number
  readonly column: number
}

export interface ActivePieceState {
  readonly key: PieceKey
  readonly angle: RotationAngle
  readonly origin: BoardPosition
}

export interface PentixGameSession {
  readonly id: string
  readonly userId: string
  readonly gameId: string
  readonly status: GameSessionStatus
  readonly board: BoardSnapshot
  readonly statistics: GameSessionStatistics
  readonly activePiece: ActivePieceState
  readonly nextPieceKey: PieceKey
  readonly nextPieceIndex: number
}

/** The durable result of one session, without its board or action log. */
export interface GameSessionResult {
  readonly id: string
  readonly userId: string
  readonly gameId: string
  readonly status: GameSessionStatus
  readonly statistics: GameSessionStatistics
  /** The opening level, when the source log carried one. */
  readonly level?: number
  /** The demo seed column, when the source log carried one. */
  readonly seedColumn?: number
}

/** The opening fields that a session result may carry. */
export interface GameSessionOpeningFields {
  readonly level?: number
  readonly seedColumn?: number
}

/** Reduces a played session and its opening fields to a durable result. */
export function toGameSessionResult(
  session: PentixGameSession,
  opening: GameSessionOpeningFields = {},
): GameSessionResult {
  return Object.freeze({
    id: session.id,
    userId: session.userId,
    gameId: session.gameId,
    status: session.status,
    statistics: session.statistics,
    ...(opening.level === undefined ? {} : { level: opening.level }),
    ...(opening.seedColumn === undefined
      ? {}
      : { seedColumn: opening.seedColumn }),
  })
}

export interface CreatePentixGameSessionOptions {
  readonly id: string
  readonly userId: string
  readonly game: PentixGame
}

export interface AdvancePentixGameSessionResult {
  readonly game: PentixGame
  readonly session: PentixGameSession
}

function createBoardFromSnapshot(snapshot: BoardSnapshot): Board {
  const board = createBoard({
    width: snapshot.width,
    height: snapshot.height,
  })

  for (const row of snapshot.rows) {
    for (const cell of row) {
      if (cell.isOccupied) {
        if (cell.pieceKey === undefined) {
          throw new Error('An occupied board cell must have a piece key.')
        }

        board.setCell(cell.row, cell.column, cell.pieceKey)
      }
    }
  }

  return board
}

/** Returns the piece key that `game` holds at `pieceIndex`. */
export function getGamePieceKey(
  game: PentixGame,
  pieceIndex: number,
): PieceKey {
  const pieceId = game.pieceIds[pieceIndex]
  if (pieceId === undefined) {
    throw new RangeError(
      `PentixGame ${game.id} does not have a piece at index ${pieceIndex}.`,
    )
  }

  return getPieceDefinitionById(pieceId).key
}

/**
 * The active piece at the spawn position: the row below the top and the middle
 * column. The session factory and the engine spawn both use this one factory.
 */
export function createSpawnActivePiece(
  key: PieceKey,
  width: number,
): ActivePieceState {
  return Object.freeze({
    key,
    angle: 0 as RotationAngle,
    origin: Object.freeze({
      row: 1,
      column: Math.floor(width / 2),
    }),
  })
}

/** The next spawn: the promoted piece, the extended game, and the next preview. */
export interface SpawnAdvance {
  readonly game: PentixGame
  readonly activePieceKey: PieceKey
  readonly nextPieceKey: PieceKey
  readonly nextPieceIndex: number
}

/**
 * Promotes the piece at `session.nextPieceIndex` and extends the game sequence,
 * so the preview after it exists. The session factory, the engine spawn, and
 * `advancePentixGameSession` share this one rule.
 */
export function advanceSpawn(
  game: PentixGame,
  session: PentixGameSession,
  selectPieceId?: PieceIdSelector,
  allowedPieceIds?: readonly number[],
): SpawnAdvance {
  const activePieceKey = getGamePieceKey(game, session.nextPieceIndex)
  const nextPieceIndex = session.nextPieceIndex + 1
  const nextGame = ensurePentixGamePieceAtIndex(
    game,
    nextPieceIndex,
    selectPieceId,
    allowedPieceIds,
  )

  return {
    game: nextGame,
    activePieceKey,
    nextPieceKey: getGamePieceKey(nextGame, nextPieceIndex),
    nextPieceIndex,
  }
}

/** Returns `session` with `statistics`, frozen, and every other field kept. */
export function withSessionStatistics(
  session: PentixGameSession,
  statistics: GameSessionStatistics,
): PentixGameSession {
  return Object.freeze({
    ...session,
    statistics: Object.freeze({ ...statistics }),
  })
}

/** The lowest level a session can open at. */
export const MIN_GAME_LEVEL = 0

/** The highest level a session can reach. */
export const MAX_GAME_LEVEL = 9

/** The locked-piece counts that start each extra level, in order. */
export const EXTRA_LEVEL_BLOCK_COUNTS = Object.freeze([500, 1000, 1500])

/** The highest extra level a session can reach. */
export const MAX_EXTRA_LEVEL = 3

/**
 * The extra level of a locked-piece count: one step for each threshold the count
 * reaches, and no step above `MAX_EXTRA_LEVEL`. The extra level follows from the
 * count alone, so a session stores no copy of it.
 */
export function extraLevelForBlockCount(blockCount: number): number {
  let extraLevel = 0
  for (const threshold of EXTRA_LEVEL_BLOCK_COUNTS) {
    if (blockCount < threshold || extraLevel === MAX_EXTRA_LEVEL) {
      break
    }
    extraLevel += 1
  }

  return extraLevel
}

/**
 * The piece ids that a session still draws at `blockCount` locked pieces: every
 * catalog piece above the extra level. The engine reads this rule at each draw.
 */
export function allowedPieceIdsForBlockCount(
  blockCount: number,
): readonly number[] {
  return drawablePieceIdsForExtraLevel(extraLevelForBlockCount(blockCount))
}

/**
 * The level text of the client: `9` at extra level `0`, and `9.1`, `9.2`, or
 * `9.3` above it.
 */
export function formatLevelLabel(level: number, extraLevel: number): string {
  return extraLevel === 0 ? `${level}` : `${level}.${extraLevel}`
}

/** Returns `session` at the opening `level`, with every other statistic kept. */
export function withSessionLevel(
  session: PentixGameSession,
  level: number,
): PentixGameSession {
  return withSessionStatistics(session, {
    ...session.statistics,
    level,
  })
}

function createInitialPieceCounts(): Readonly<Record<PieceKey, number>> {
  const counts = {} as Record<PieceKey, number>
  for (const piece of PIECE_CATALOG) {
    counts[piece.key] = 0
  }
  return Object.freeze(counts)
}

function createOpeningStatistics(): GameSessionStatistics {
  return Object.freeze({
    score: 0,
    level: 1,
    clearedLines: 0,
    blocks: 0,
    actions: Object.freeze({ moves: 0, rotates: 0, drops: 0 }),
    pieceCounts: createInitialPieceCounts(),
  })
}

export function createPentixGameSession(
  options: CreatePentixGameSessionOptions,
): PentixGameSession {
  const id = requireNonEmptyText(options.id, 'PentixGameSession id')
  const board = createBoardFromSnapshot(options.game.board)
  const activePieceKey = getGamePieceKey(options.game, 0)
  const nextPieceKey = getGamePieceKey(options.game, 1)

  return Object.freeze({
    id,
    userId: requireNonEmptyText(options.userId, 'PentixGameSession userId'),
    gameId: options.game.id,
    status: 'active' as const,
    board: createBoardSnapshot(board),
    statistics: createOpeningStatistics(),
    activePiece: createSpawnActivePiece(activePieceKey, board.width),
    nextPieceKey,
    nextPieceIndex: 1,
  })
}

export function advancePentixGameSession(
  session: PentixGameSession,
  game: PentixGame,
  selectPieceId?: PieceIdSelector,
): AdvancePentixGameSessionResult {
  if (session.gameId !== game.id) {
    throw new Error(
      `PentixGameSession ${session.id} does not belong to PentixGame ${game.id}.`,
    )
  }

  const allowedPieceIds = allowedPieceIdsForBlockCount(
    session.statistics.blocks,
  )
  const advance = advanceSpawn(game, session, selectPieceId, allowedPieceIds)

  return Object.freeze({
    game: advance.game,
    session: Object.freeze({
      ...session,
      activePiece: createSpawnActivePiece(
        advance.activePieceKey,
        session.board.width,
      ),
      nextPieceKey: advance.nextPieceKey,
      nextPieceIndex: advance.nextPieceIndex,
    }),
  })
}
