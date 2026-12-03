/** A Pentix game — board, available pieces, and a lazily extended piece sequence. */
import {
  createBoard,
  createBoardSnapshot,
  DEFAULT_BOARD_SIZE,
  type BoardSize,
  type BoardSnapshot,
} from './board.js'
import { PIECE_CATALOG, getPieceDefinitionById } from './catalog.js'
import { requireNonEmptyText } from './text.js'

export interface PentixGame {
  readonly id: string
  readonly name: string
  readonly board: BoardSnapshot
  readonly availablePieceIds: readonly number[]
  readonly pieceIds: readonly number[]
}

export type PieceIdSelector = () => number

export interface CreatePentixGameOptions {
  readonly id: string
  readonly name?: string
  readonly selectPieceId?: PieceIdSelector
}

interface BuildPentixGameOptions {
  readonly id: string
  readonly name?: string
  readonly boardSize: BoardSize
  readonly pieceIds: readonly number[]
  readonly selectPieceId?: PieceIdSelector
}

const PENTIX_PIECE_IDS = Object.freeze(
  PIECE_CATALOG.map((piece) => piece.id),
)

const TETROMINO_PIECE_IDS = Object.freeze(
  PIECE_CATALOG.filter((piece) => piece.offsets.length === 4).map(
    (piece) => piece.id,
  ),
)

const TETRIS_BOARD_SIZE: BoardSize = Object.freeze({ width: 10, height: 20 })

function assertPieceId(id: number): number {
  getPieceDefinitionById(id)
  return id
}

function normalizeAvailablePieceIds(
  pieceIds: readonly number[],
): readonly number[] {
  const availablePieceIds: number[] = []
  for (const pieceId of pieceIds) {
    const catalogPieceId = assertPieceId(pieceId)
    if (!availablePieceIds.includes(catalogPieceId)) {
      availablePieceIds.push(catalogPieceId)
    }
  }

  if (availablePieceIds.length < 2) {
    throw new Error('A PentixGame must have at least two available pieces.')
  }

  return Object.freeze(availablePieceIds)
}

function createPieceSelector(
  availablePieceIds: readonly number[],
  selectPieceId?: PieceIdSelector,
  allowedPieceIds?: readonly number[],
): PieceIdSelector {
  // An extra level narrows the draw without editing the game's own set, because
  // the game row of the storage keeps that set for the whole game.
  const drawablePieceIds =
    allowedPieceIds === undefined
      ? availablePieceIds
      : availablePieceIds.filter((pieceId) => allowedPieceIds.includes(pieceId))

  if (drawablePieceIds.length < 2) {
    throw new Error('A PentixGame must have at least two drawable pieces.')
  }

  if (selectPieceId === undefined) {
    return () => {
      const index = Math.floor(Math.random() * drawablePieceIds.length)
      return drawablePieceIds[index]
    }
  }

  return () => {
    const pieceId = assertPieceId(selectPieceId())
    if (!availablePieceIds.includes(pieceId)) {
      throw new Error(
        `PentixGame piece id ${pieceId} is not in its available piece set.`,
      )
    }

    // A caller that names a piece which the extra level forbids receives the
    // first piece that the level still offers, so the answer stays fixed.
    return drawablePieceIds.includes(pieceId) ? pieceId : drawablePieceIds[0]
  }
}

function createPentixGameWithPieces(
  build: BuildPentixGameOptions,
): PentixGame {
  const availablePieceIds = normalizeAvailablePieceIds(build.pieceIds)
  const nextPieceId = createPieceSelector(
    availablePieceIds,
    build.selectPieceId,
  )
  const board = createBoard(build.boardSize)

  return Object.freeze({
    id: requireNonEmptyText(build.id, 'PentixGame id'),
    name: build.name ?? '',
    board: createBoardSnapshot(board),
    availablePieceIds,
    pieceIds: Object.freeze([nextPieceId(), nextPieceId()]),
  })
}

export function createPentixGame(options: CreatePentixGameOptions): PentixGame {
  return createPentixGameWithPieces({
    id: options.id,
    name: options.name,
    boardSize: DEFAULT_BOARD_SIZE,
    pieceIds: PENTIX_PIECE_IDS,
    selectPieceId: options.selectPieceId,
  })
}

export function createTetrisGame(options: CreatePentixGameOptions): PentixGame {
  return createPentixGameWithPieces({
    id: options.id,
    name: options.name,
    boardSize: TETRIS_BOARD_SIZE,
    pieceIds: TETROMINO_PIECE_IDS,
    selectPieceId: options.selectPieceId,
  })
}

export function ensurePentixGamePieceAtIndex(
  game: PentixGame,
  pieceIndex: number,
  selectPieceId?: PieceIdSelector,
  allowedPieceIds?: readonly number[],
): PentixGame {
  if (!Number.isInteger(pieceIndex) || pieceIndex < 0) {
    throw new RangeError('PentixGame piece index must be a non-negative integer.')
  }

  if (pieceIndex < game.pieceIds.length) {
    return game
  }

  const nextPieceId = createPieceSelector(
    game.availablePieceIds,
    selectPieceId,
    allowedPieceIds,
  )
  const pieceIds = [...game.pieceIds]
  while (pieceIds.length <= pieceIndex) {
    pieceIds.push(nextPieceId())
  }

  return Object.freeze({
    ...game,
    pieceIds: Object.freeze(pieceIds),
  })
}

/**
 * Keeps the longer piece list: every session operation returns the game it used
 * or extended, and a caller that holds one game must keep drawing from one list.
 */
export function mergePentixGame(
  shared: PentixGame,
  next: PentixGame,
): PentixGame {
  return next.pieceIds.length > shared.pieceIds.length ? next : shared
}

