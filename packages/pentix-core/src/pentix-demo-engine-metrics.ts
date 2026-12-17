/**
 * The Pentix placement metrics and comparator chains, kept apart from the state
 * graph so a unit test can score one placement.
 *
 * This module sits behind the demo-engine toolkit and `pentix-core` public
 * index, so a test can score one placement without a second import subpath.
 */
import type { DemoBoard, DemoPieceCell } from './demo-engine-toolkit.js'

export interface PentixMetrics {
  readonly clearedLineCount: number
  readonly holeCount: number
  readonly newHoleCount: number
  readonly deepWellCellCount: number
  readonly gapCount: number
  readonly newGapCount: number
  readonly holeStackCount: number
  readonly pieceDensityCount: number
  readonly pieceTopRow: number
  readonly pieceBottomRow: number
  readonly clearedTopRow: number
}

function countHoles(board: DemoBoard): {
  holeCount: number
  holeStackCount: number
} {
  const height = board.length
  const width = board[0]?.length ?? 0
  let holeCount = 0
  let holeStackCount = 0

  for (let column = 0; column < width; column += 1) {
    let occupiedAbove = 0
    for (let row = 0; row < height; row += 1) {
      if (board[row][column] === 1) {
        occupiedAbove += 1
      } else if (occupiedAbove > 0) {
        holeCount += 1
        holeStackCount += occupiedAbove
      }
    }
  }

  return { holeCount, holeStackCount }
}

/** An empty cell with minos or walls on both sides and no mino above it. */
function isWellCell(board: DemoBoard, row: number, column: number): boolean {
  if (board[row][column] === 1) {
    return false
  }
  if (row > 0 && board[row - 1][column] === 1) {
    return false
  }
  const width = board[0]?.length ?? 0
  const leftOccupied = column === 0 || board[row][column - 1] === 1
  const rightOccupied = column === width - 1 || board[row][column + 1] === 1
  return leftOccupied && rightOccupied
}

function isDeepWellCell(
  board: DemoBoard,
  row: number,
  column: number,
): boolean {
  if (!isWellCell(board, row, column) || row < 2) {
    return false
  }
  return (
    isWellCell(board, row - 1, column) &&
    isWellCell(board, row - 2, column)
  )
}

function countDeepWellCells(board: DemoBoard): number {
  const height = board.length
  const width = board[0]?.length ?? 0
  let count = 0
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      if (isDeepWellCell(board, row, column)) {
        count += 1
      }
    }
  }
  return count
}

function countGaps(board: DemoBoard): {
  holeCount: number
  holeStackCount: number
  deepWellCellCount: number
  gapCount: number
} {
  const { holeCount, holeStackCount } = countHoles(board)
  const deepWellCellCount = countDeepWellCells(board)
  return {
    holeCount,
    holeStackCount,
    deepWellCellCount,
    gapCount: holeCount + deepWellCellCount,
  }
}

/** Scores one final placement, after the line clears. */
export function scorePentixCandidate(
  board: DemoBoard,
  cells: readonly DemoPieceCell[],
): PentixMetrics {
  const height = board.length
  const input = countGaps(board)
  const placed = board.map((row) => [...row])
  for (const cell of cells) {
    placed[cell.row][cell.column] = 1
  }

  const fullRows: number[] = []
  for (let row = 0; row < height; row += 1) {
    if (placed[row].every((cell) => cell === 1)) {
      fullRows.push(row)
    }
  }
  const removed = new Set(fullRows)
  const result = placed.filter((_, row) => !removed.has(row))

  let removedCellCount = 0
  const survivors: DemoPieceCell[] = []
  for (const cell of cells) {
    if (removed.has(cell.row)) {
      removedCellCount += 1
      continue
    }
    const shifts = fullRows.filter((row) => row < cell.row).length
    survivors.push({ row: cell.row - shifts, column: cell.column })
  }

  const output = countGaps(result)

  let contacts = 0
  for (const cell of survivors) {
    const neighbours = [
      { row: cell.row - 1, column: cell.column },
      { row: cell.row + 1, column: cell.column },
      { row: cell.row, column: cell.column - 1 },
      { row: cell.row, column: cell.column + 1 },
    ]
    for (const neighbour of neighbours) {
      if (
        neighbour.row < 0 ||
        neighbour.row >= result.length ||
        neighbour.column < 0 ||
        neighbour.column >= result[0].length ||
        result[neighbour.row][neighbour.column] === 1
      ) {
        contacts += 1
      }
    }
  }

  return {
    clearedLineCount: fullRows.length,
    holeCount: output.holeCount,
    newHoleCount: output.holeCount - input.holeCount,
    deepWellCellCount: output.deepWellCellCount,
    gapCount: output.gapCount,
    newGapCount: output.gapCount - input.gapCount,
    holeStackCount: output.holeStackCount,
    pieceDensityCount: 4 * removedCellCount + contacts,
    pieceTopRow:
      survivors.length === 0
        ? -1
        : Math.min(...survivors.map((cell) => cell.row)),
    pieceBottomRow:
      survivors.length === 0
        ? -1
        : Math.max(...survivors.map((cell) => cell.row)),
    clearedTopRow:
      fullRows.length === 0 ? height : Math.min(...fullRows),
  }
}

/** Branch 1: the gap count decreased. */
export function comparePentixGapDecrease(
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  return (
    left.gapCount - right.gapCount ||
    right.clearedLineCount - left.clearedLineCount ||
    right.pieceDensityCount - left.pieceDensityCount ||
    right.pieceTopRow - left.pieceTopRow ||
    right.pieceBottomRow - left.pieceBottomRow ||
    left.holeStackCount - right.holeStackCount ||
    left.clearedTopRow - right.clearedTopRow
  )
}

/** Branch 2 and 4: line clears with a gap count comparator. */
export function comparePentixClear(
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  return (
    right.clearedLineCount - left.clearedLineCount ||
    left.gapCount - right.gapCount ||
    right.pieceDensityCount - left.pieceDensityCount ||
    right.pieceTopRow - left.pieceTopRow ||
    right.pieceBottomRow - left.pieceBottomRow ||
    left.holeStackCount - right.holeStackCount ||
    left.clearedTopRow - right.clearedTopRow
  )
}

/** Branch 3: line clears with an unchanged gap count. */
export function comparePentixClearNoGap(
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  return (
    right.clearedLineCount - left.clearedLineCount ||
    right.pieceDensityCount - left.pieceDensityCount ||
    right.pieceTopRow - left.pieceTopRow ||
    right.pieceBottomRow - left.pieceBottomRow ||
    left.holeStackCount - right.holeStackCount ||
    left.clearedTopRow - right.clearedTopRow
  )
}

/** Branch 5: gap count is not increased and no line clears. */
export function comparePentixHoleFirst(
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  return (
    left.holeCount - right.holeCount ||
    right.pieceTopRow - left.pieceTopRow ||
    right.pieceBottomRow - left.pieceBottomRow ||
    right.pieceDensityCount - left.pieceDensityCount ||
    left.holeStackCount - right.holeStackCount
  )
}

/** Branch 6: hole count is not increased and gap count increased. */
export function comparePentixGapFirst(
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  return (
    left.gapCount - right.gapCount ||
    right.pieceDensityCount - left.pieceDensityCount ||
    right.pieceTopRow - left.pieceTopRow ||
    right.pieceBottomRow - left.pieceBottomRow ||
    left.holeStackCount - right.holeStackCount
  )
}

/** Branch 7: the hole count increased. */
export function comparePentixLast(
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  return (
    left.holeCount - right.holeCount ||
    left.gapCount - right.gapCount ||
    right.pieceDensityCount - left.pieceDensityCount ||
    right.pieceTopRow - left.pieceTopRow ||
    right.pieceBottomRow - left.pieceBottomRow ||
    left.holeStackCount - right.holeStackCount
  )
}

