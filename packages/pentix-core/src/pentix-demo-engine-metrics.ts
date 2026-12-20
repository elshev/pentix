/**
 * The Pentix placement metrics and the one ordered sub-branch list, kept apart
 * from the state graph so a unit test can score one placement.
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
  readonly shallowWellCount: number
  readonly gapCount: number
  readonly gapDecreaseCount: number
  readonly newGapCount: number
  readonly holeStackCount: number
  readonly pieceDensityCount: number
  readonly pieceTopRow: number
  readonly pieceBottomRow: number
  readonly clearedTopRow: number
}

interface GapCounts {
  readonly holeCount: number
  readonly holeStackCount: number
  readonly deepWellCellCount: number
  readonly shallowWellCount: number
  readonly gapCount: number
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

function countWells(board: DemoBoard): {
  deepWellCellCount: number
  shallowWellCount: number
} {
  const height = board.length
  const width = board[0]?.length ?? 0
  let deepWellCellCount = 0
  let shallowWellCount = 0

  for (let column = 0; column < width; column += 1) {
    let row = 0
    while (row < height) {
      if (!isWellCell(board, row, column)) {
        row += 1
        continue
      }
      const start = row
      while (row < height && isWellCell(board, row, column)) {
        row += 1
      }
      const length = row - start
      if (length === 2) {
        shallowWellCount += 1
      }
      if (length >= 3) {
        deepWellCellCount += length - 2
      }
    }
  }

  return { deepWellCellCount, shallowWellCount }
}

function countGaps(board: DemoBoard): GapCounts {
  const holes = countHoles(board)
  const wells = countWells(board)
  return {
    holeCount: holes.holeCount,
    holeStackCount: holes.holeStackCount,
    deepWellCellCount: wells.deepWellCellCount,
    shallowWellCount: wells.shallowWellCount,
    gapCount: holes.holeCount + wells.deepWellCellCount,
  }
}

function mapRowThroughClears(row: number, clearedRows: readonly number[]): number {
  let clearedAbove = 0
  for (const cleared of clearedRows) {
    if (cleared < row) {
      clearedAbove += 1
    }
  }
  return row + clearedRows.length - clearedAbove
}

/** Scores one final placement, after the line clears. */
export function scorePentixCandidate(
  board: DemoBoard,
  cells: readonly DemoPieceCell[],
): PentixMetrics {
  const height = board.length
  const width = board[0]?.length ?? 0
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
  const survivingRows = placed.filter((_, row) => !removed.has(row))
  const result: DemoBoard = [
    ...Array.from({ length: fullRows.length }, () => Array(width).fill(0)),
    ...survivingRows,
  ]

  let removedCellCount = 0
  const survivors: DemoPieceCell[] = []
  for (const cell of cells) {
    if (removed.has(cell.row)) {
      removedCellCount += 1
      continue
    }
    survivors.push({
      row: mapRowThroughClears(cell.row, fullRows),
      column: cell.column,
    })
  }

  const output = countGaps(result)
  const newGapCount = output.gapCount - input.gapCount
  const gapDecreaseCount = input.gapCount - output.gapCount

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
        neighbour.column >= width ||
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
    shallowWellCount: output.shallowWellCount,
    gapCount: output.gapCount,
    gapDecreaseCount,
    newGapCount,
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

export type PentixSubBranchId =
  | 'gapDecrease'
  | 'newHole'
  | 'newGap'
  | 'clearedLines'
  | 'shallowWell'
  | 'density'
  | 'lowestPiece'
  | 'holeStack'
  | 'clearedTop'
  | 'random'

export interface PentixSubBranch {
  readonly id: PentixSubBranchId
  readonly compare?: (left: PentixMetrics, right: PentixMetrics) => number
}

/** The one ordered sub-branch list that every selection branch ranks with. */
export const PENTIX_SUB_BRANCHES: readonly PentixSubBranch[] = Object.freeze([
  {
    id: 'gapDecrease',
    compare: (left, right) => right.gapDecreaseCount - left.gapDecreaseCount,
  },
  {
    id: 'newHole',
    compare: (left, right) => left.newHoleCount - right.newHoleCount,
  },
  {
    id: 'newGap',
    compare: (left, right) => left.newGapCount - right.newGapCount,
  },
  {
    id: 'clearedLines',
    compare: (left, right) => right.clearedLineCount - left.clearedLineCount,
  },
  {
    id: 'shallowWell',
    compare: (left, right) => left.shallowWellCount - right.shallowWellCount,
  },
  {
    id: 'density',
    compare: (left, right) => right.pieceDensityCount - left.pieceDensityCount,
  },
  {
    id: 'lowestPiece',
    compare: (left, right) =>
      right.pieceTopRow - left.pieceTopRow ||
      right.pieceBottomRow - left.pieceBottomRow,
  },
  {
    id: 'holeStack',
    compare: (left, right) => left.holeStackCount - right.holeStackCount,
  },
  {
    id: 'clearedTop',
    compare: (left, right) => left.clearedTopRow - right.clearedTopRow,
  },
  { id: 'random' },
])

/** Compares two metric sets by one named sub-branch. */
export function comparePentixSubBranch(
  id: PentixSubBranchId,
  left: PentixMetrics,
  right: PentixMetrics,
): number {
  const branch = PENTIX_SUB_BRANCHES.find((entry) => entry.id === id)
  if (branch === undefined) {
    throw new Error(`Unknown Pentix sub-branch: ${id}.`)
  }
  return branch.compare === undefined ? 0 : branch.compare(left, right)
}

/**
 * Keeps the leading group after each active sub-branch. The returned group is
 * the pool for the final random choice.
 */
export function rankPentixCandidates<T extends { readonly metrics: PentixMetrics }>(
  candidates: readonly T[],
  skipped: readonly PentixSubBranchId[],
): T[] {
  if (candidates.length === 0) {
    return []
  }

  const skippedSet = new Set(skipped)
  let pool = [...candidates]
  for (const branch of PENTIX_SUB_BRANCHES) {
    if (
      branch.compare === undefined ||
      skippedSet.has(branch.id) ||
      pool.length <= 1
    ) {
      continue
    }
    const best: T[] = []
    for (const candidate of pool) {
      if (best.length === 0) {
        best.push(candidate)
        continue
      }
      const order = branch.compare(candidate.metrics, best[0].metrics)
      if (order < 0) {
        best.length = 0
        best.push(candidate)
      } else if (order === 0) {
        best.push(candidate)
      }
    }
    pool = best
  }

  return pool
}


