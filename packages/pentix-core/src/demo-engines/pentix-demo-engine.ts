/**
 * The Pentix engine: a state graph finds every reachable final placement, and a
 * seven-branch pool table with one shared sub-branch list picks the best one.
 *
 * The graph models the demo rhythm Action then Tick. A state is the rotation
 * point and an orientation index. A non-drop action is followed by one gravity
 * tick, and a state joins the graph only when that tick moves the piece down.
 * Every state then yields a hard drop candidate and the candidates of one
 * last-tick action after the drop.
 */
import { DEMO_ACTION_CODES, demoCanPlaceAt } from '../demo-engine-toolkit.js'
import {
  rankPentixCandidates,
  scorePentixCandidate,
} from '../demo-engine-toolkit.js'
import type {
  PentixMetrics,
  PentixSubBranchId,
} from '../demo-engine-toolkit.js'
import type {
  DemoActionLog,
  DemoBoard,
  DemoPiece,
  DemoPieceCell,
  DemoPosition,
} from '../demo-engine-toolkit.js'

export const id = 'pentix'
export const name = 'Pentix'
export const provider = 'Pentix'
export const description =
  'Scores every reachable placement after the line clears and ranks the candidates by gap decrease, new gaps, cleared lines, shallow wells, piece density, piece position, hole stack, and cleared-row height.'

interface State {
  readonly row: number
  readonly column: number
  readonly orientation: number
  readonly path: string
}

interface Candidate {
  readonly cells: readonly DemoPieceCell[]
  readonly metrics: PentixMetrics
  readonly log: string
}

const LEFT = DEMO_ACTION_CODES.left
const RIGHT = DEMO_ACTION_CODES.right
const CLOCKWISE = DEMO_ACTION_CODES.clockwise
const ANTICLOCKWISE = DEMO_ACTION_CODES.anticlockwise
const HARD_DROP = DEMO_ACTION_CODES.hardDrop

function cellsAt(
  cells: readonly DemoPieceCell[],
  row: number,
  column: number,
): DemoPieceCell[] {
  return cells.map((cell) => ({
    row: row + cell.row,
    column: column + cell.column,
  }))
}

function cellsKey(cells: readonly DemoPieceCell[]): string {
  return cells
    .map((cell) => `${cell.row},${cell.column}`)
    .sort()
    .join(';')
}

function insideBoard(board: DemoBoard, cells: readonly DemoPieceCell[]): boolean {
  const height = board.length
  const width = board[0]?.length ?? 0
  return cells.every(
    (cell) =>
      cell.row >= 0 &&
      cell.row < height &&
      cell.column >= 0 &&
      cell.column < width,
  )
}

function settleRow(
  board: DemoBoard,
  cells: readonly DemoPieceCell[],
  row: number,
  column: number,
): number {
  let settled = row
  while (demoCanPlaceAt(board, cells, settled + 1, column)) {
    settled += 1
  }
  return settled
}

function nextState(
  board: DemoBoard,
  piece: DemoPiece,
  state: State,
  action: string,
): State | null {
  let column = state.column
  let orientation = state.orientation

  if (action === LEFT) {
    column -= 1
  } else if (action === RIGHT) {
    column += 1
  } else if (action === CLOCKWISE) {
    orientation = (orientation + 1) % piece.length
  } else if (action === ANTICLOCKWISE) {
    orientation = (orientation - 1 + piece.length) % piece.length
  }

  if (!demoCanPlaceAt(board, piece[orientation], state.row, column)) {
    return null
  }

  const tickRow = state.row + 1
  if (!demoCanPlaceAt(board, piece[orientation], tickRow, column)) {
    return null
  }

  return { row: tickRow, column, orientation, path: state.path + action }
}

function stateKey(state: State): string {
  return `${state.row},${state.column},${state.orientation}`
}

function candidateAt(
  board: DemoBoard,
  cells: readonly DemoPieceCell[],
  log: string,
): Candidate | null {
  if (
    !insideBoard(board, cells) ||
    cells.some((cell) => board[cell.row][cell.column] === 1)
  ) {
    return null
  }
  return {
    cells,
    metrics: scorePentixCandidate(board, cells),
    log,
  }
}

function orientationAfter(
  orientation: number,
  action: string,
  orientationCount: number,
): number {
  if (action === CLOCKWISE) {
    return (orientation + 1) % orientationCount
  }
  if (action === ANTICLOCKWISE) {
    return (orientation - 1 + orientationCount) % orientationCount
  }
  return orientation
}

function columnAfter(column: number, action: string): number {
  if (action === LEFT) {
    return column - 1
  }
  if (action === RIGHT) {
    return column + 1
  }
  return column
}

function logRank(log: string): number {
  const drop = log.indexOf(HARD_DROP)
  if (drop < 0) {
    return 2
  }
  return drop === log.length - 1 ? 0 : 1
}

function isBetterLog(existing: string, candidate: string): boolean {
  const existingRank = logRank(existing)
  const candidateRank = logRank(candidate)
  if (candidateRank !== existingRank) {
    return candidateRank < existingRank
  }
  return candidate.length < existing.length
}

function collectCandidates(
  board: DemoBoard,
  piece: DemoPiece,
  position: DemoPosition,
): Candidate[] {
  const start: State = {
    row: position.row,
    column: position.column,
    orientation: 0,
    path: '',
  }
  const queue: State[] = [start]
  const visited = new Set<string>([stateKey(start)])
  const candidates = new Map<string, Candidate>()

  const addCandidate = (candidate: Candidate | null): void => {
    if (candidate === null) {
      return
    }
    const key = cellsKey(candidate.cells)
    const existing = candidates.get(key)
    if (existing === undefined) {
      candidates.set(key, candidate)
      return
    }
    if (isBetterLog(existing.log, candidate.log)) {
      candidates.set(key, candidate)
    }
  }

  for (let index = 0; index < queue.length; index += 1) {
    const state = queue[index]
    const cells = piece[state.orientation]
    const dropRow = settleRow(board, cells, state.row, state.column)

    addCandidate(
      candidateAt(
        board,
        cellsAt(cells, dropRow, state.column),
        state.path + HARD_DROP,
      ),
    )

    if (dropRow > state.row) {
      for (const action of [LEFT, RIGHT, CLOCKWISE, ANTICLOCKWISE]) {
        const column = columnAfter(state.column, action)
        const orientation = orientationAfter(
          state.orientation,
          action,
          piece.length,
        )
        const dropped = piece[orientation]
        if (!demoCanPlaceAt(board, dropped, dropRow, column)) {
          continue
        }
        const settled = settleRow(board, dropped, dropRow, column)
        addCandidate(
          candidateAt(
            board,
            cellsAt(dropped, settled, column),
            state.path + HARD_DROP + action,
          ),
        )
      }
    }

    for (const action of [LEFT, RIGHT, CLOCKWISE, ANTICLOCKWISE]) {
      const column = columnAfter(state.column, action)
      const orientation = orientationAfter(
        state.orientation,
        action,
        piece.length,
      )
      const moved = piece[orientation]
      if (!demoCanPlaceAt(board, moved, state.row, column)) {
        continue
      }
      if (demoCanPlaceAt(board, moved, state.row + 1, column)) {
        continue
      }
      addCandidate(
        candidateAt(
          board,
          cellsAt(moved, state.row, column),
          state.path + action,
        ),
      )
    }

    for (const action of [LEFT, RIGHT, CLOCKWISE, ANTICLOCKWISE]) {
      const next = nextState(board, piece, state, action)
      if (next === null) {
        continue
      }
      const key = stateKey(next)
      if (!visited.has(key)) {
        visited.add(key)
        queue.push(next)
      }
    }
  }

  return [...candidates.values()]
}


interface SelectionBranch {
  readonly matches: (metrics: PentixMetrics, minoCount: number) => boolean
  readonly skipped: readonly PentixSubBranchId[]
}

const SELECTION_BRANCHES: readonly SelectionBranch[] = Object.freeze([
  {
    matches: (metrics) => metrics.newGapCount < 0,
    skipped: [],
  },
  {
    matches: (metrics, minoCount) =>
      metrics.clearedLineCount > 0 &&
      metrics.clearedLineCount >= minoCount - 2,
    skipped: [],
  },
  {
    matches: (metrics) =>
      metrics.clearedLineCount > 0 && metrics.newGapCount <= 0,
    skipped: [],
  },
  {
    matches: (metrics) =>
      metrics.clearedLineCount > 0 && metrics.newHoleCount <= 0,
    skipped: [],
  },
  {
    matches: (metrics) => metrics.newGapCount <= 0,
    skipped: ['newGap', 'clearedLines', 'clearedTop'],
  },
  {
    matches: (metrics) => metrics.newHoleCount <= 0,
    skipped: ['clearedLines', 'clearedTop'],
  },
])

export function plan(
  board: DemoBoard,
  piece: DemoPiece,
  position: DemoPosition,
): DemoActionLog {
  if (
    board.length === 0 ||
    (board[0]?.length ?? 0) === 0 ||
    piece.length === 0 ||
    piece[0].length === 0
  ) {
    return ''
  }

  const candidates = collectCandidates(board, piece, position)
  if (candidates.length === 0) {
    return ''
  }

  const minoCount = piece[0].length
  for (const branch of SELECTION_BRANCHES) {
    const pool = candidates.filter((candidate) =>
      branch.matches(candidate.metrics, minoCount),
    )
    if (pool.length === 0) {
      continue
    }
    const best = rankPentixCandidates(pool, branch.skipped)
    const chosen = best[Math.floor(Math.random() * best.length)]
    return chosen.log
  }

  const best = rankPentixCandidates(candidates, [])
  const chosen = best[Math.floor(Math.random() * best.length)]
  return chosen.log
}

