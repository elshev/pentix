/**
 * Qwen 4 in Max XHigh mode (15 min of thinking, $1 cost). It enumerates every orientation and drop column, replays each candidate with the caller's tick rules, and scores the drop, lock, cleared rows, holes, deep holes, height, and bumpiness.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'qwen-4-max-xhigh'
export const name = 'Qwen 4 Max XHigh'
export const provider = 'Alibaba'
export const description =
  'Qwen 4 in Max XHigh mode (15 min of thinking, $1 cost): enumerates every orientation and drop column, replays each candidate with the caller\'s tick rules, and scores the drop, lock, cleared rows, holes, deep holes, height, and bumpiness.'

// The plan enumerates every orientation and every drop column. It replays each
// candidate action string with the tick rules of the caller, and it scores the
// drop, the lock, and the cleared rows. A board quality term penalizes holes,
// deep holes, height, and a bumpy surface, so the plan keeps the stack low and
// flat and the game alive. The plan rotates first, steers with the fewest moves,
// and ends at the hard drop. It appends one side-step only when a pocket under
// an overhang scores better than every straight drop.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const width = height > 0 ? board[0].length : 0
  if (height === 0 || width === 0 || piece.length === 0) {
    return ''
  }
  const minos = piece[0].length
  const orientations = piece.length

  function fits(
    grid: number[][],
    cells: { row: number; column: number }[],
    row: number,
    column: number,
  ): boolean {
    for (const cell of cells) {
      const r = row + cell.row
      const c = column + cell.column
      if (c < 0 || c >= width || r >= height) {
        return false
      }
      if (r >= 0 && grid[r][c] === 1) {
        return false
      }
    }
    return true
  }

  // The landing row is the lowest row that a straight drop reaches from the top.
  function landingRow(
    cells: { row: number; column: number }[],
    column: number,
  ): number | null {
    let top = 0
    for (const cell of cells) {
      if (cell.row < top) {
        top = cell.row
      }
    }
    let row = -top
    if (!fits(board, cells, row, column)) {
      return null
    }
    while (fits(board, cells, row + 1, column)) {
      row += 1
    }
    return row
  }

  function boardQuality(grid: number[][]): number {
    const heights: number[] = []
    let holes = 0
    let holeDepth = 0
    let aggregate = 0
    let maxHeight = 0
    for (let c = 0; c < width; c += 1) {
      let columnHeight = 0
      let seen = false
      let covered = 0
      for (let r = 0; r < height; r += 1) {
        if (grid[r][c] === 1) {
          if (!seen) {
            columnHeight = height - r
            seen = true
          }
          covered += 1
        } else if (seen) {
          holes += 1
          holeDepth += covered
        }
      }
      heights.push(columnHeight)
      aggregate += columnHeight
      if (columnHeight > maxHeight) {
        maxHeight = columnHeight
      }
    }
    let bumpiness = 0
    for (let c = 0; c + 1 < width; c += 1) {
      bumpiness += Math.abs(heights[c] - heights[c + 1])
    }
    let quality =
      -0.5 * aggregate - 20 * holes - 5 * holeDepth - 5 * bumpiness - 3 * maxHeight
    if (maxHeight > height - 4) {
      quality -= 20 * (maxHeight - (height - 4))
    }
    return quality
  }

  // The replay applies one action and one tick per turn. It returns the caller
  // points plus the board quality of the settled result.
  function replay(actions: string): number {
    const grid = board.map((row) => row.slice())
    let row = position.row
    let column = position.column
    let orientation = 0
    let locked = false
    let toppedOut = false
    let grounded = false
    let score = 0

    function lock(): void {
      const cells = piece[orientation]
      for (const cell of cells) {
        const r = row + cell.row
        const c = column + cell.column
        if (r < 0) {
          toppedOut = true
          continue
        }
        grid[r][c] = 1
      }
      score += minos
      let clearedIndex = 0
      const kept: number[][] = []
      for (let r = 0; r < height; r += 1) {
        let full = true
        for (let c = 0; c < width; c += 1) {
          if (grid[r][c] !== 1) {
            full = false
            break
          }
        }
        if (full) {
          clearedIndex += 1
          score += clearedIndex * (10 + (height - r))
        } else {
          kept.push(grid[r])
        }
      }
      if (clearedIndex > 0) {
        while (kept.length < height) {
          kept.unshift(new Array<number>(width).fill(0))
        }
        for (let r = 0; r < height; r += 1) {
          grid[r] = kept[r]
        }
        let empty = true
        for (let r = 0; r < height && empty; r += 1) {
          for (let c = 0; c < width; c += 1) {
            if (grid[r][c] === 1) {
              empty = false
              break
            }
          }
        }
        if (empty) {
          score += 1000
        }
      }
      locked = true
    }

    // A tick moves the piece down, or it locks the piece when the piece was
    // already grounded. The first grounded tick leaves one last action.
    function tick(): void {
      if (fits(grid, piece[orientation], row + 1, column)) {
        row += 1
        grounded = false
      } else if (grounded) {
        lock()
      } else {
        grounded = true
      }
    }

    for (let i = 0; i < actions.length && !locked; i += 1) {
      const action = actions[i]
      if (action === 'L' || action === 'R') {
        const delta = action === 'L' ? -1 : 1
        if (fits(grid, piece[orientation], row, column + delta)) {
          column += delta
        }
      } else if (action === 'C' || action === 'A') {
        const next =
          action === 'C'
            ? (orientation + 1) % orientations
            : (orientation + orientations - 1) % orientations
        if (fits(grid, piece[next], row, column)) {
          orientation = next
        }
      } else if (action === 'H') {
        const dropRow = row
        while (fits(grid, piece[orientation], row + 1, column)) {
          row += 1
        }
        if (row > dropRow) {
          score += Math.floor((minos * (height - dropRow)) / 10)
        }
      }
      tick()
    }
    while (!locked) {
      tick()
    }
    if (toppedOut) {
      score -= 10000
    }
    return score + boardQuality(grid)
  }

  // The rotation path turns the piece at the spawn column before it steers.
  // It returns null when a turn would overlap or lock the piece.
  function rotationPath(k: number): string | null {
    if (k === 0) {
      return ''
    }
    const clockwise = k <= orientations - k
    const steps = clockwise ? k : orientations - k
    const letter = clockwise ? 'C' : 'A'
    let row = position.row
    let orientation = 0
    for (let i = 0; i < steps; i += 1) {
      orientation = clockwise
        ? (orientation + 1) % orientations
        : (orientation + orientations - 1) % orientations
      if (!fits(board, piece[orientation], row, position.column)) {
        return null
      }
      if (fits(board, piece[orientation], row + 1, position.column)) {
        row += 1
      } else {
        return null
      }
    }
    return letter.repeat(steps)
  }

  let bestActions = ''
  let bestScore = Number.NEGATIVE_INFINITY

  function consider(actions: string): void {
    const score = replay(actions)
    if (
      score > bestScore ||
      (score === bestScore && actions.length < bestActions.length)
    ) {
      bestScore = score
      bestActions = actions
    }
  }

  for (let k = 0; k < orientations; k += 1) {
    const rotation = rotationPath(k)
    if (rotation === null) {
      continue
    }
    const cells = piece[k]
    for (let column = 0; column < width; column += 1) {
      const delta = column - position.column
      const lateral = delta < 0 ? 'L'.repeat(-delta) : 'R'.repeat(delta)
      const base = rotation + lateral + 'H'
      consider(base)
      const land = landingRow(cells, column)
      if (land === null) {
        continue
      }
      // A side-step enters a pocket that a straight drop cannot reach.
      for (const step of [-1, 1]) {
        const target = column + step
        if (target < 0 || target >= width) {
          continue
        }
        if (!fits(board, cells, land, target)) {
          continue
        }
        let row = land
        while (fits(board, cells, row + 1, target)) {
          row += 1
        }
        if (landingRow(cells, target) === row) {
          continue
        }
        consider(base + (step < 0 ? 'L' : 'R'))
      }
    }
  }
  return bestActions
}

export const plan = adaptAuthoredPlan(authoredPlan)