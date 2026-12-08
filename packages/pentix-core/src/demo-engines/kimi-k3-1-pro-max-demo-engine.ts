/**
 * Kimi K3.1 in Pro Max mode (5 min of thinking). It tries every orientation with its shortest safe rotation sequence, searches tick-aware lateral paths, and scores drops by points and stack shape.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'kimi-k3-1-pro-max'
export const name = 'Kimi K3.1 Pro Max'
export const provider = 'Moonshot AI'
export const description =
  'Kimi K3.1 in Pro Max mode (5 min of thinking): tries every orientation with its shortest safe rotation sequence, searches tick-aware lateral paths, and scores drops by points and stack shape.'

// The planner tries each orientation with its shortest safe rotation sequence.
// It searches tick-aware lateral paths and scores drops by points and stack shape.
// It ends at a hard drop or one side-step into an unreachable pocket.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const width = height > 0 ? board[0].length : 0
  if (height === 0 || width === 0 || piece.length === 0 || piece[0].length === 0) {
    return ''
  }

  type State = { row: number; column: number; path: string }
  type Candidate = { path: string; value: number; immediate: number }
  const minos = piece[0].length
  let best: Candidate | null = null
  let bestPath = ''

  function canPlace(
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
      if (r >= 0 && board[r][c] === 1) {
        return false
      }
    }
    return true
  }

  function landingRow(
    cells: { row: number; column: number }[],
    row: number,
    column: number,
  ): number {
    let result = row
    while (canPlace(cells, result + 1, column)) {
      result += 1
    }
    return result
  }

  function straightLanding(
    cells: { row: number; column: number }[],
    row: number,
    column: number,
  ): number | null {
    if (!canPlace(cells, row, column)) {
      return null
    }
    return landingRow(cells, row, column)
  }

  function hasSettledAbove(
    cells: { row: number; column: number }[],
    row: number,
    column: number,
  ): boolean {
    for (const cell of cells) {
      const r = row + cell.row
      const c = column + cell.column
      for (let above = Math.min(height - 1, r - 1); above >= 0; above -= 1) {
        if (board[above][c] === 1) {
          return true
        }
      }
    }
    return false
  }

  function consider(
    cells: { row: number; column: number }[],
    path: string,
    dropStartRow: number,
    droppedRow: number,
    finalRow: number,
    finalColumn: number,
  ): void {
    let next = board.map((row) => row.slice())
    let aboveTop = 0
    for (const cell of cells) {
      const r = finalRow + cell.row
      const c = finalColumn + cell.column
      if (r < 0) {
        aboveTop += 1
      } else {
        next[r][c] = 1
      }
    }

    const cleared: number[] = []
    const remaining: number[][] = []
    let clearPoints = 0
    for (let r = 0; r < height; r += 1) {
      let full = true
      for (let c = 0; c < width; c += 1) {
        if (next[r][c] !== 1) {
          full = false
          break
        }
      }
      if (full) {
        cleared.push(r)
        clearPoints += cleared.length * (10 + height - r)
      } else {
        remaining.push(next[r])
      }
    }
    while (remaining.length < height) {
      remaining.unshift(new Array<number>(width).fill(0))
    }
    next = remaining

    let empty = cleared.length > 0
    if (empty) {
      for (const row of next) {
        for (const cell of row) {
          if (cell !== 0) {
            empty = false
            break
          }
        }
        if (!empty) {
          break
        }
      }
    }

    let dropPoints = 0
    if (droppedRow > dropStartRow) {
      dropPoints = Math.floor((minos * Math.max(0, height - dropStartRow)) / 10)
    }
    const immediate = minos + dropPoints + clearPoints + (empty ? 1000 : 0)

    const heights = new Array<number>(width).fill(0)
    let holes = 0
    for (let c = 0; c < width; c += 1) {
      let occupied = false
      for (let r = 0; r < height; r += 1) {
        if (next[r][c] === 1) {
          if (!occupied) {
            heights[c] = height - r
            occupied = true
          }
        } else if (occupied) {
          holes += 1
        }
      }
    }

    let heightSum = 0
    let maximumHeight = 0
    let bumpiness = 0
    for (let c = 0; c < width; c += 1) {
      heightSum += heights[c]
      maximumHeight = Math.max(maximumHeight, heights[c])
      if (c > 0) {
        bumpiness += Math.abs(heights[c] - heights[c - 1])
      }
    }

    let rowPotential = 0
    for (const row of next) {
      let filled = 0
      for (const cell of row) {
        filled += cell
      }
      rowPotential += (filled * filled) / width
    }

    const value =
      immediate +
      cleared.length * 3 -
      holes * 16 -
      heightSum * 0.22 -
      maximumHeight * 0.35 -
      bumpiness * 0.12 +
      rowPotential * 0.15 -
      aboveTop * 1000

    if (
      best === null ||
      value > best.value + 1e-9 ||
      (Math.abs(value - best.value) <= 1e-9 &&
        (immediate > best.immediate ||
          (immediate === best.immediate && path.length < best.path.length)))
    ) {
      best = { path, value, immediate }
      bestPath = path
    }
  }

  if (!canPlace(piece[0], position.row, position.column)) {
    return ''
  }

  for (let orientation = 0; orientation < piece.length; orientation += 1) {
    const cells = piece[orientation]
    const backward = piece.length - orientation
    const rotations =
      orientation <= backward ? 'C'.repeat(orientation) : 'A'.repeat(backward)
    let row = position.row
    const column = position.column
    let current = 0
    let reachable = true

    for (const action of rotations) {
      current =
        action === 'C'
          ? (current + 1) % piece.length
          : (current - 1 + piece.length) % piece.length
      if (!canPlace(piece[current], row, column)) {
        reachable = false
        break
      }
      if (!canPlace(piece[current], row + 1, column)) {
        reachable = false
        break
      }
      row += 1
    }
    if (!reachable) {
      continue
    }

    const orientedStartRow = row
    const queue: State[] = [{ row, column, path: rotations }]
    const visited = new Set<string>([`${row},${column}`])

    for (let head = 0; head < queue.length; head += 1) {
      const state = queue[head]
      const droppedRow = landingRow(cells, state.row, state.column)
      consider(
        cells,
        state.path + 'H',
        state.row,
        droppedRow,
        droppedRow,
        state.column,
      )

      for (const side of [-1, 1]) {
        const sideColumn = state.column + side
        if (!canPlace(cells, droppedRow, sideColumn)) {
          continue
        }
        const finalRow = landingRow(cells, droppedRow, sideColumn)
        const directRow = straightLanding(cells, orientedStartRow, sideColumn)
        if (
          (directRow === null || directRow < finalRow) &&
          hasSettledAbove(cells, finalRow, sideColumn)
        ) {
          consider(
            cells,
            state.path + 'H' + (side < 0 ? 'L' : 'R'),
            state.row,
            droppedRow,
            finalRow,
            sideColumn,
          )
        }
      }

      for (const side of [-1, 1]) {
        const nextColumn = state.column + side
        const action = side < 0 ? 'L' : 'R'
        const movedColumn = canPlace(cells, state.row, nextColumn)
          ? nextColumn
          : state.column
        const nextRow = state.row + 1
        if (!canPlace(cells, nextRow, movedColumn)) {
          continue
        }
        const key = `${nextRow},${movedColumn}`
        if (!visited.has(key)) {
          visited.add(key)
          queue.push({
            row: nextRow,
            column: movedColumn,
            path: state.path + action,
          })
        }
      }
    }
  }

  return bestPath
}

export const plan = adaptAuthoredPlan(authoredPlan)