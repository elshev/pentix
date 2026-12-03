/** Pure, stateless game-session operations — move, rotate, tick, and drop. */
import {
  createBoard,
  createBoardSnapshot,
  type BoardSnapshot,
} from './board.js'
import {
  getPieceDefinition,
  type PieceKey,
} from './catalog.js'
import type { PentixGame, PieceIdSelector } from './game.js'
import {
  normalizeAngle,
  Piece,
  type Offset,
  type RotationAngle,
} from './piece.js'
import {
  MAX_GAME_LEVEL,
  advanceSpawn,
  allowedPieceIdsForBlockCount,
  createSpawnActivePiece,
  withSessionStatistics,
  type AdvancePentixGameSessionResult,
  type BoardPosition,
  type GameSessionActionCounts,
  type GameSessionStatistics,
  type PentixGameSession,
} from './session.js'
import {
  canPlace,
  checkPlacement,
  getActivePiece,
  getOccupiedCells,
  type PlacementError,
} from './placement.js'

export type MoveDirection = 'left' | 'right'
export type RotateDirection = 'clockwise' | 'counterclockwise'

const BLOCKS_PER_LEVEL = 30
const LINE_CLEAR_BASE = 10
const LINE_CLEAR_BONUS = 1000
const DROP_SCORE_DIVISOR = 10

function rotatedExtremes(offsets: readonly Offset[]): {
  minX: number
  maxX: number
  minY: number
} {
  let minX = 0
  let maxX = 0
  let minY = 0

  for (const offset of offsets) {
    if (offset.x < minX) {
      minX = offset.x
    }
    if (offset.x > maxX) {
      maxX = offset.x
    }
    if (offset.y < minY) {
      minY = offset.y
    }
  }

  return { minX, maxX, minY }
}

function withActivePiece(
  session: PentixGameSession,
  angle: RotationAngle,
  origin: BoardPosition,
): PentixGameSession {
  return Object.freeze({
    ...session,
    activePiece: Object.freeze({
      key: session.activePiece.key,
      angle,
      origin: Object.freeze({ ...origin }),
    }),
  })
}

type RecordedAction = keyof GameSessionActionCounts

function recordAction(
  statistics: GameSessionStatistics,
  action: RecordedAction,
): GameSessionStatistics {
  const actions: Record<RecordedAction, number> = { ...statistics.actions }
  actions[action] += 1
  return Object.freeze({
    ...statistics,
    actions: Object.freeze(actions),
  })
}

/** Counts one effective operation. Rejected operations must not call this. */
function withRecordedAction(
  session: PentixGameSession,
  action: RecordedAction,
): PentixGameSession {
  return withSessionStatistics(session, recordAction(session.statistics, action))
}

function recordLockedPiece(
  pieceCounts: Readonly<Record<PieceKey, number>>,
  pieceKey: PieceKey,
): Readonly<Record<PieceKey, number>> {
  const counts: Record<PieceKey, number> = { ...pieceCounts }
  counts[pieceKey] = (counts[pieceKey] ?? 0) + 1
  return Object.freeze(counts)
}

function isBoardEmpty(board: BoardSnapshot): boolean {
  return board.rows.every((row) => row.every((cell) => !cell.isOccupied))
}

function lockAndClear(
  session: PentixGameSession,
  cells: BoardPosition[],
  pieceKey: PieceKey,
): { board: BoardSnapshot; clearedRows: number[] } {
  const width = session.board.width
  const height = session.board.height
  const grid: (PieceKey | undefined)[][] = session.board.rows.map((row) =>
    row.map((cell) => (cell.isOccupied ? cell.pieceKey : undefined)),
  )

  for (const cell of cells) {
    grid[cell.row][cell.column] = pieceKey
  }

  const surviving: (PieceKey | undefined)[][] = []
  const clearedRows: number[] = []
  for (let row = 0; row < height; row++) {
    if (grid[row].every((key) => key !== undefined)) {
      clearedRows.push(row)
    } else {
      surviving.push(grid[row])
    }
  }

  const nextGrid = [
    ...Array.from({ length: clearedRows.length }, () =>
      Array(width).fill(undefined),
    ),
    ...surviving,
  ]

  const board = createBoard({ width, height })
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const key = nextGrid[row][column]
      if (key !== undefined) {
        board.setCell(row, column, key)
      }
    }
  }

  return { board: createBoardSnapshot(board), clearedRows }
}

function spawn(
  session: PentixGameSession,
  game: PentixGame,
  board: BoardSnapshot,
  statistics: GameSessionStatistics,
  selectPieceId?: PieceIdSelector,
  allowedPieceIds?: readonly number[],
): AdvancePentixGameSessionResult {
  const spawnKey = session.nextPieceKey
  const spawnActive = createSpawnActivePiece(spawnKey, board.width)
  const spawnPiece = new Piece(getPieceDefinition(spawnKey), 0)

  if (!canPlace(board, getOccupiedCells(spawnPiece, spawnActive.origin))) {
    return {
      game,
      session: Object.freeze({
        ...session,
        status: 'game-over',
        board,
        statistics,
        activePiece: spawnActive,
      }),
    }
  }

  const advance = advanceSpawn(game, session, selectPieceId, allowedPieceIds)

  return {
    game: advance.game,
    session: Object.freeze({
      ...session,
      board,
      statistics,
      activePiece: createSpawnActivePiece(
        advance.activePieceKey,
        board.width,
      ),
      nextPieceKey: advance.nextPieceKey,
      nextPieceIndex: advance.nextPieceIndex,
    }),
  }
}

function settle(
  session: PentixGameSession,
  game: PentixGame,
  selectPieceId?: PieceIdSelector,
): AdvancePentixGameSessionResult {
  const piece = getActivePiece(session)
  const cells = getOccupiedCells(piece, session.activePiece.origin)
  const level = session.statistics.level

  let score = session.statistics.score + piece.points * level

  const { board, clearedRows } = lockAndClear(session, cells, piece.key)

  let clearedLines = session.statistics.clearedLines
  let lineIndex = 0
  for (const row of clearedRows) {
    lineIndex += 1
    score +=
      lineIndex * (LINE_CLEAR_BASE + (session.board.height - row)) * level
    clearedLines += 1
  }

  if (
    clearedRows.includes(session.board.height - 1) &&
    isBoardEmpty(board)
  ) {
    score += LINE_CLEAR_BONUS
  }

  const blocks = session.statistics.blocks + 1
  let nextLevel = level
  if (blocks % BLOCKS_PER_LEVEL === 0 && nextLevel < MAX_GAME_LEVEL) {
    nextLevel += 1
  }

  const statistics = Object.freeze({
    score,
    level: nextLevel,
    clearedLines,
    blocks,
    actions: session.statistics.actions,
    pieceCounts: recordLockedPiece(session.statistics.pieceCounts, piece.key),
  })

  // The extra level follows the new locked-piece count, so the spawn after it
  // draws from a narrower piece set.
  const allowedPieceIds = allowedPieceIdsForBlockCount(blocks)

  return spawn(
    session,
    game,
    board,
    statistics,
    selectPieceId,
    allowedPieceIds,
  )
}

/**
 * Encapsulates the active-piece operations of a {@link PentixGameSession}.
 * The methods are stateless and pure: they never mutate their arguments.
 */
export class GameSessionEngine {
  move(
    session: PentixGameSession,
    direction: MoveDirection,
  ): PentixGameSession {
    if (session.status !== 'active') {
      return session
    }

    const piece = getActivePiece(session)
    const delta = direction === 'left' ? -1 : 1
    const origin = {
      row: session.activePiece.origin.row,
      column: session.activePiece.origin.column + delta,
    }

    if (!canPlace(session.board, getOccupiedCells(piece, origin))) {
      return session
    }

    return withRecordedAction(
      withActivePiece(session, session.activePiece.angle, origin),
      'moves',
    )
  }

  rotate(
    session: PentixGameSession,
    direction: RotateDirection,
  ): PentixGameSession {
    if (session.status !== 'active') {
      return session
    }

    const piece = getActivePiece(session)
    const step = direction === 'clockwise' ? -90 : 90
    const nextAngle = normalizeAngle(
      session.activePiece.angle + step,
      piece.rotationMode,
    )
    if (nextAngle === session.activePiece.angle) {
      return session
    }

    const nextPiece = piece.withAngle(nextAngle)
    const origin = session.activePiece.origin
    if (canPlace(session.board, getOccupiedCells(nextPiece, origin))) {
      return withRecordedAction(
        withActivePiece(session, nextAngle, origin),
        'rotates',
      )
    }

    const { minX, maxX, minY } = rotatedExtremes(nextPiece.occupiedOffsets)
    const width = session.board.width
    const kick: Partial<Record<PlacementError, BoardPosition>> = {
      right: { row: origin.row, column: width - maxX - 1 },
      left: { row: origin.row, column: -minX },
      top: { row: -minY, column: origin.column },
    }
    const error = checkPlacement(
      session.board,
      getOccupiedCells(nextPiece, origin),
    )
    const kickOrigin = kick[error]
    if (
      kickOrigin !== undefined &&
      canPlace(session.board, getOccupiedCells(nextPiece, kickOrigin))
    ) {
      return withRecordedAction(
        withActivePiece(session, nextAngle, kickOrigin),
        'rotates',
      )
    }

    return session
  }

  tick(
    session: PentixGameSession,
    game: PentixGame,
    selectPieceId?: PieceIdSelector,
  ): AdvancePentixGameSessionResult {
    if (session.status !== 'active') {
      return { game, session }
    }

    const piece = getActivePiece(session)
    const down = {
      row: session.activePiece.origin.row + 1,
      column: session.activePiece.origin.column,
    }

    if (canPlace(session.board, getOccupiedCells(piece, down))) {
      return {
        game,
        session: withActivePiece(session, session.activePiece.angle, down),
      }
    }

    return settle(session, game, selectPieceId)
  }

  drop(
    session: PentixGameSession,
    game: PentixGame,
    selectPieceId?: PieceIdSelector,
  ): AdvancePentixGameSessionResult {
    if (session.status !== 'active') {
      return { game, session }
    }

    const piece = getActivePiece(session)
    // The landing row is the lowest row the piece can fall to. A hard drop with
    // no space below settles the piece immediately and awards no fall-distance
    // score.
    const column = session.activePiece.origin.column
    let row = session.activePiece.origin.row
    while (
      canPlace(session.board, getOccupiedCells(piece, { row: row + 1, column }))
    ) {
      row += 1
    }

    if (row === session.activePiece.origin.row) {
      const result = settle(session, game, selectPieceId)
      return {
        game: result.game,
        session: withRecordedAction(result.session, 'drops'),
      }
    }

    const dropScore = Math.floor(
      (piece.points *
        (session.board.height - session.activePiece.origin.row) *
        session.statistics.level) /
        DROP_SCORE_DIVISOR,
    )

    const moved = withActivePiece(session, session.activePiece.angle, {
      row,
      column,
    })
    const scored = withSessionStatistics(moved, {
      ...moved.statistics,
      score: moved.statistics.score + dropScore,
    })

    return { game, session: withRecordedAction(scored, 'drops') }
  }
}

export const gameSessionEngine = new GameSessionEngine()
