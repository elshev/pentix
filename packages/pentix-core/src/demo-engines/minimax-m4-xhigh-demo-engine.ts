/**
 * MiniMax M4 in XHigh mode (3-4 hours of thinking, $2 cost). It enumerates every placement reachable with rotations, lateral moves, a hard drop, and at most one side-step, scores points minus holes, height, and rough columns, and keeps the shortest winning log.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'minimax-m4-xhigh'
export const name = 'MiniMax M4 XHigh'
export const provider = 'MiniMax'
export const description =
  'MiniMax M4 in XHigh mode (3-4 hours of thinking, $2 cost): enumerates every placement reachable with rotations, lateral moves, a hard drop, and at most one side-step, scores points minus holes, height, and rough columns, and keeps the shortest winning log.'

// The plan enumerates every placement that the piece reaches with rotations,
// lateral moves, a hard drop, and at most one side-step after the drop. It
// walks the states of the piece in the order of the actions, so it keeps the
// shortest log for each placement. It scores a placement with the rule for the
// drop and the cleared rows, and it subtracts a penalty for holes, stack
// height, and rough columns so the game runs long. It keeps the log with the
// highest value. It ends the log at the hard drop when a straight drop reaches
// the placement, and it adds one side-step only for a placement under a
// settled cell that no straight drop reaches.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const width = height > 0 ? board[0].length : 0
  const count = piece.length
  const minos = piece[0].length
  const holeWeight = -8.512
  const heightWeight = -0.111
  const tallestWeight = -0.661
  const bumpWeight = -0.8
  const rowTurnWeight = -1.25
  const columnTurnWeight = -1.406
  const wellWeight = -0.4
  const filledWeight = 0.332
  const deepHoleWeight = -0.2
  const holeRowWeight = 0.12
  const gap1Weight = -0.159
  const gap2Weight = 0.2
  const dangerWeight = 0.2
  const clearWeight = 0.384
  const dropWeight = 0.8
  const kick = 3

  type Place = {
    row: number
    column: number
    index: number
    dropRow: number
    log: string
  }

  type State = {
    row: number
    column: number
    index: number
    log: string
  }

  // Checks that the piece fits at the given row and column.
  function fits(row: number, column: number, index: number): boolean {
    const cells = piece[index]
    for (let i = 0; i < cells.length; i += 1) {
      const r = row + cells[i].row
      const c = column + cells[i].column
      if (c < 0 || c >= width || r >= height) {
        return false
      }
      if (r >= 0 && board[r][c] === 1) {
        return false
      }
    }
    return true
  }

  // Returns a key that names the cells of a placement.
  function keyOf(row: number, column: number, index: number): string {
    const cells = piece[index]
    const parts: string[] = []
    for (let i = 0; i < cells.length; i += 1) {
      parts.push(row + cells[i].row + ',' + (column + cells[i].column))
    }
    parts.sort()
    return parts.join(' ')
  }

  // Checks that a settled cell sits above the placement.
  function covered(row: number, column: number, index: number): boolean {
    const cells = piece[index]
    for (let i = 0; i < cells.length; i += 1) {
      const c = column + cells[i].column
      const r = row + cells[i].row
      if (c < 0 || c >= width) {
        continue
      }
      for (let k = 0; k < r && k < height; k += 1) {
        if (board[k][c] === 1) {
          return true
        }
      }
    }
    return false
  }

  // Marks every placement that a log without a side-step reaches.
  function reachWithoutStep(): Set<string> {
    const keys = new Set<string>()
    const seen = new Set<string>()
    const queue: number[][] = [[position.row, position.column, 0]]
    seen.add(position.row + ',' + position.column + ',0')
    while (queue.length > 0) {
      const state = queue.shift() as number[]
      const row = state[0]
      const column = state[1]
      const index = state[2]
      let lowest = row
      while (fits(lowest + 1, column, index)) {
        lowest += 1
      }
      keys.add(keyOf(lowest, column, index))
      for (let action = 0; action < 4; action += 1) {
        const next: number[][] = []
        if (action === 0) {
          const nextColumn = fits(row, column - 1, index)
            ? column - 1
            : column
          next.push([row, nextColumn, index])
        } else if (action === 1) {
          const nextColumn = fits(row, column + 1, index)
            ? column + 1
            : column
          next.push([row, nextColumn, index])
        } else {
          const nextIndex =
            action === 2 ? (index + 1) % count : (index + count - 1) % count
          if (fits(row, column, nextIndex)) {
            next.push([row, column, nextIndex])
          } else {
            // The game shifts the piece when the rotation does not fit.
            let shifted = false
            for (let lift = 0; lift <= kick; lift += 1) {
              for (let shift = -kick; shift <= kick; shift += 1) {
                if (fits(row - lift, column + shift, nextIndex)) {
                  next.push([row - lift, column + shift, nextIndex])
                  shifted = true
                }
              }
            }
            if (!shifted) {
              next.push([row, column, index])
            }
          }
        }
        for (const item of next) {
          if (item[0] < position.row - kick) {
            continue
          }
          if (fits(item[0] + 1, item[1], item[2])) {
            const stateKey = item[0] + 1 + ',' + item[1] + ',' + item[2]
            if (!seen.has(stateKey)) {
              seen.add(stateKey)
              queue.push([item[0] + 1, item[1], item[2]])
            }
          }
        }
      }
    }
    return keys
  }

  // Returns the value of a placement.
  function evaluate(
    row: number,
    column: number,
    index: number,
    dropRow: number,
  ): number {
    const grid: number[][] = []
    for (let r = 0; r < height; r += 1) {
      grid.push(board[r].slice())
    }
    const cells = piece[index]
    for (let i = 0; i < cells.length; i += 1) {
      const r = row + cells[i].row
      const c = column + cells[i].column
      if (r >= 0 && r < height && c >= 0 && c < width) {
        grid[r][c] = 1
      }
    }

    let value = 0
    if (dropRow >= 0) {
      value += dropWeight * Math.floor((minos * (height - dropRow)) / 10)
    }

    // Counts the cleared rows from the top one down.
    let cleared = 0
    const rest: number[][] = []
    for (let r = 0; r < height; r += 1) {
      let full = true
      for (let c = 0; c < width; c += 1) {
        if (grid[r][c] !== 1) {
          full = false
          break
        }
      }
      if (full) {
        cleared += 1
        value += clearWeight * cleared * (10 + (height - r))
      } else {
        rest.push(grid[r])
      }
    }
    while (rest.length < height) {
      rest.unshift(new Array<number>(width).fill(0))
    }

    // Measures the board that the placement leaves.
    const heights: number[] = new Array<number>(width).fill(0)
    let holes = 0
    let deepHoles = 0
    let total = 0
    let tallest = 0
    let bump = 0
    let rowTurns = 0
    let columnTurns = 0
    let wells = 0
    let filled = 0
    let gap1 = 0
    let gap2 = 0
    for (let c = 0; c < width; c += 1) {
      let top = height
      for (let r = 0; r < height; r += 1) {
        if (rest[r][c] === 1) {
          top = r
          break
        }
      }
      const columnHeight = height - top
      heights[c] = columnHeight
      total += columnHeight
      if (columnHeight > tallest) {
        tallest = columnHeight
      }
      let cover = 0
      for (let r = 0; r < height; r += 1) {
        if (rest[r][c] === 1) {
          cover += 1
          filled += 1
        } else if (cover > 0) {
          holes += 1
          deepHoles += cover
        }
      }
    }
    for (let c = 0; c + 1 < width; c += 1) {
      bump += Math.abs(heights[c] - heights[c + 1])
    }
    for (let r = 0; r < height; r += 1) {
      let previous = 1
      let gaps = 0
      for (let c = 0; c < width; c += 1) {
        if (rest[r][c] !== previous) {
          rowTurns += 1
          previous = rest[r][c]
        }
        if (rest[r][c] === 0) {
          gaps += 1
        }
      }
      if (previous !== 1) {
        rowTurns += 1
      }
      if (gaps === 1) {
        gap1 += 1
      } else if (gaps === 2) {
        gap2 += 1
      }
    }
    for (let c = 0; c < width; c += 1) {
      let previous = 0
      for (let r = 0; r < height; r += 1) {
        if (rest[r][c] !== previous) {
          columnTurns += 1
          previous = rest[r][c]
        }
      }
      if (previous !== 1) {
        columnTurns += 1
      }
    }
    for (let c = 0; c < width; c += 1) {
      let depth = 0
      for (let r = 0; r < height; r += 1) {
        const left = c === 0 ? 1 : rest[r][c - 1]
        const right = c === width - 1 ? 1 : rest[r][c + 1]
        if (rest[r][c] === 0 && left === 1 && right === 1) {
          depth += 1
          wells += depth
        } else {
          depth = 0
        }
      }
    }
    let holeRows = 0
    for (let r = 0; r < height; r += 1) {
      let hasHole = false
      for (let c = 0; c < width; c += 1) {
        if (rest[r][c] === 0) {
          for (let k = 0; k < r; k += 1) {
            if (rest[k][c] === 1) {
              hasHole = true
              break
            }
          }
        }
        if (hasHole) {
          break
        }
      }
      if (hasHole) {
        holeRows += 1
      }
    }

    if (cleared > 0) {
      let empty = true
      for (let r = 0; r < height && empty; r += 1) {
        for (let c = 0; c < width; c += 1) {
          if (rest[r][c] === 1) {
            empty = false
            break
          }
        }
      }
      if (empty) {
        value += 1000
      }
    }

    value += holeWeight * holes
    value += heightWeight * total
    value += tallestWeight * tallest
    value += bumpWeight * bump
    value += rowTurnWeight * rowTurns
    value += columnTurnWeight * columnTurns
    value += wellWeight * wells
    value += filledWeight * filled
    value += deepHoleWeight * deepHoles
    value += holeRowWeight * holeRows
    value += gap1Weight * gap1
    value += gap2Weight * gap2
    value += dangerWeight * Math.max(0, tallest - (height - 8))
    return value
  }

  // Walks the states of the piece and collects the placements.
  const straight = new Map<string, Place>()
  const walked = new Map<string, Place>()
  const stepped = new Map<string, Place>()
  const seen = new Set<string>()
  const queue: State[] = [
    { row: position.row, column: position.column, index: 0, log: '' },
  ]
  seen.add(position.row + ',' + position.column + ',0')

  function record(target: Map<string, Place>, place: Place): void {
    const key = keyOf(place.row, place.column, place.index)
    const known = target.get(key)
    if (known === undefined) {
      target.set(key, place)
      return
    }
    if (known.dropRow < 0) {
      target.set(key, place)
      return
    }
    if (place.dropRow >= 0 && place.dropRow < known.dropRow) {
      target.set(key, place)
    }
  }

  while (queue.length > 0) {
    const state = queue.shift() as State
    const row = state.row
    const column = state.column
    const index = state.index

    let lowest = row
    while (fits(lowest + 1, column, index)) {
      lowest += 1
    }
    record(straight, {
      row: lowest,
      column,
      index,
      dropRow: row,
      log: state.log + 'H',
    })

    for (const step of ['L', 'R']) {
      const stepColumn = step === 'L' ? column - 1 : column + 1
      if (!fits(lowest, stepColumn, index)) {
        continue
      }
      let stepRow = lowest
      while (fits(stepRow + 1, stepColumn, index)) {
        stepRow += 1
      }
      record(stepped, {
        row: stepRow,
        column: stepColumn,
        index,
        dropRow: row,
        log: state.log + 'H' + step,
      })
    }

    for (let action = 0; action < 4; action += 1) {
      let nextColumn = column
      let nextIndex = index
      let character = 'L'
      if (action === 0) {
        if (fits(row, column - 1, index)) {
          nextColumn = column - 1
        }
      } else if (action === 1) {
        character = 'R'
        if (fits(row, column + 1, index)) {
          nextColumn = column + 1
        }
      } else {
        character = action === 2 ? 'C' : 'A'
        nextIndex =
          action === 2 ? (index + 1) % count : (index + count - 1) % count
        if (!fits(row, column, nextIndex)) {
          continue
        }
      }
      if (!fits(row + 1, nextColumn, nextIndex)) {
        record(walked, {
          row,
          column: nextColumn,
          index: nextIndex,
          dropRow: -1,
          log: state.log + character,
        })
        continue
      }
      const stateKey = row + 1 + ',' + nextColumn + ',' + nextIndex
      if (seen.has(stateKey)) {
        continue
      }
      seen.add(stateKey)
      queue.push({
        row: row + 1,
        column: nextColumn,
        index: nextIndex,
        log: state.log + character,
      })
    }
  }

  // Keeps the log with the highest value.
  const reach = reachWithoutStep()
  let best = 'H'
  let bestValue = Number.NEGATIVE_INFINITY
  for (const place of straight.values()) {
    const value = evaluate(place.row, place.column, place.index, place.dropRow)
    if (value > bestValue) {
      bestValue = value
      best = place.log
    }
  }
  for (const [key, place] of stepped) {
    if (reach.has(key)) {
      continue
    }
    if (!covered(place.row, place.column, place.index)) {
      continue
    }
    const value = evaluate(place.row, place.column, place.index, place.dropRow)
    if (value > bestValue) {
      bestValue = value
      best = place.log
    }
  }
  for (const [key, place] of walked) {
    if (reach.has(key)) {
      continue
    }
    const value = evaluate(place.row, place.column, place.index, place.dropRow)
    if (value > bestValue) {
      bestValue = value
      best = place.log
    }
  }
  return best
}

export const plan = adaptAuthoredPlan(authoredPlan)