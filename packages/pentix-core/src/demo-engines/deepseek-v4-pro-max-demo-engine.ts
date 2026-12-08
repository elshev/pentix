/**
 * DeepSeek v4 Pro Max (12 min of thinking). It enumerates every orientation and
 * every target column and replays the caller of each candidate action string. It
 * scores a placement on the lock points, the drop points, the cleared rows, and
 * the empty board, then subtracts penalties for covered holes and for a high or
 * uneven stack. It returns the string with the best score. That string ends at
 * the hard drop, unless one trailing side step enters a pocket that a straight
 * drop cannot reach.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'deepseek-v4-pro-max'
export const name = 'DeepSeek v4 Pro Max'
export const provider = 'DeepSeek'
export const description =
  'DeepSeek v4 Pro Max (12 min of thinking): replays every orientation, target column, and trailing side step through a model of the caller, scores the lock points, the drop points, the cleared rows, and the empty board, and subtracts covered holes, stack height, and bumpiness before it returns the shortest winning log.'

// The planner enumerates every orientation and every target column.
// The planner replays each candidate action string through a model of the caller.
// The planner scores the lock points, the drop points, the cleared rows, and the empty board.
// The planner subtracts penalties for covered holes and for a high or uneven stack.
// The planner keeps the best score, then the shortest string, then the fewest kicks.
// The planner appends one side step only when a straight drop cannot reach the pocket.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const width = height > 0 ? board[0].length : 0
  if (width < 1 || height < 1 || piece.length < 1) {
    return ''
  }
  const orientationCount = piece.length
  const minos = piece[0].length

  function fits(orientation: number, row: number, column: number): boolean {
    for (const cell of piece[orientation]) {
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

  function canDrop(orientation: number, row: number, column: number): boolean {
    return fits(orientation, row + 1, column)
  }

  function applyAction(
    state: { orientation: number; row: number; column: number; kicks: number },
    action: string,
  ): void {
    if (action === 'L') {
      if (fits(state.orientation, state.row, state.column - 1)) {
        state.column -= 1
      }
    } else if (action === 'R') {
      if (fits(state.orientation, state.row, state.column + 1)) {
        state.column += 1
      }
    } else if (action === 'C' || action === 'A') {
      const next = action === 'C'
        ? (state.orientation + 1) % orientationCount
        : (state.orientation - 1 + orientationCount) % orientationCount
      if (fits(next, state.row, state.column)) {
        state.orientation = next
        return
      }
      const shifts = [-1, 1, -2, 2]
      for (const shift of shifts) {
        if (fits(next, state.row, state.column + shift)) {
          state.orientation = next
          state.column += shift
          state.kicks += 1
          return
        }
      }
      if (fits(next, state.row - 1, state.column)) {
        state.orientation = next
        state.row -= 1
        state.kicks += 1
      }
    } else if (action === 'H') {
      while (canDrop(state.orientation, state.row, state.column)) {
        state.row += 1
      }
    }
  }

  function simulate(
    actions: string,
  ): { orientation: number; row: number; column: number; dropRow: number; fell: boolean; kicks: number } {
    const state = { orientation: 0, row: position.row, column: position.column, kicks: 0 }
    let dropRow = -1
    let fell = false
    let i = 0
    while (i < actions.length) {
      const action = actions[i]
      const beforeRow = state.row
      applyAction(state, action)
      if (action === 'H') {
        dropRow = beforeRow
        fell = state.row > beforeRow
      }
      i += 1
      if (canDrop(state.orientation, state.row, state.column)) {
        state.row += 1
      } else {
        if (i < actions.length) {
          // The piece rests here, so one more action applies before the locking tick.
          const lastAction = actions[i]
          const beforeLastRow = state.row
          applyAction(state, lastAction)
          if (lastAction === 'H') {
            dropRow = beforeLastRow
            fell = state.row > beforeLastRow
          }
          i += 1
          if (canDrop(state.orientation, state.row, state.column)) {
            state.row += 1
          }
          while (canDrop(state.orientation, state.row, state.column)) {
            state.row += 1
          }
          return { orientation: state.orientation, row: state.row, column: state.column, dropRow, fell, kicks: state.kicks }
        }
        return { orientation: state.orientation, row: state.row, column: state.column, dropRow, fell, kicks: state.kicks }
      }
    }
    while (canDrop(state.orientation, state.row, state.column)) {
      state.row += 1
    }
    return { orientation: state.orientation, row: state.row, column: state.column, dropRow, fell, kicks: state.kicks }
  }

  function scorePlacement(
    placement: { orientation: number; row: number; column: number; dropRow: number; fell: boolean },
  ): number {
    const copy: number[][] = []
    for (let r = 0; r < height; r += 1) {
      copy.push(board[r].slice())
    }
    for (const cell of piece[placement.orientation]) {
      const r = placement.row + cell.row
      const c = placement.column + cell.column
      if (r < 0 || r >= height || c < 0 || c >= width) {
        return Number.NEGATIVE_INFINITY
      }
      copy[r][c] = 1
    }
    const cleared: number[] = []
    for (let r = 0; r < height; r += 1) {
      let full = true
      for (let c = 0; c < width; c += 1) {
        if (copy[r][c] === 0) {
          full = false
          break
        }
      }
      if (full) {
        cleared.push(r)
      }
    }
    let score = minos
    if (placement.fell) {
      score += Math.floor((minos * (height - placement.dropRow)) / 10)
    }
    for (let index = 0; index < cleared.length; index += 1) {
      score += (index + 1) * (10 + (height - cleared[index]))
    }
    const after: number[][] = []
    for (let r = 0; r < height; r += 1) {
      if (cleared.indexOf(r) < 0) {
        after.push(copy[r].slice())
      }
    }
    while (after.length < height) {
      after.unshift(Array<number>(width).fill(0))
    }
    let anyFilled = false
    for (let r = 0; r < height; r += 1) {
      for (let c = 0; c < width; c += 1) {
        if (after[r][c] === 1) {
          anyFilled = true
        }
      }
    }
    if (!anyFilled) {
      score += 1000
    }
    let holes = 0
    for (let c = 0; c < width; c += 1) {
      let covered = false
      for (let r = 0; r < height; r += 1) {
        if (after[r][c] === 1) {
          covered = true
        } else if (covered) {
          holes += 1
        }
      }
    }
    const altitudes: number[] = []
    let maxAltitude = 0
    for (let c = 0; c < width; c += 1) {
      let altitude = 0
      for (let r = 0; r < height; r += 1) {
        if (after[r][c] === 1) {
          altitude = height - r
          break
        }
      }
      altitudes.push(altitude)
      if (altitude > maxAltitude) {
        maxAltitude = altitude
      }
    }
    let bumpiness = 0
    for (let c = 1; c < width; c += 1) {
      bumpiness += Math.abs(altitudes[c] - altitudes[c - 1])
    }
    score -= holes * 12
    score -= maxAltitude
    score -= bumpiness * 0.5
    return score
  }

  let bestString = ''
  let bestScore = Number.NEGATIVE_INFINITY
  let bestLength = Number.POSITIVE_INFINITY
  let bestKicks = Number.POSITIVE_INFINITY
  let bestHasSideStep = true

  function consider(
    actions: string,
    outcome: { orientation: number; row: number; column: number; dropRow: number; fell: boolean; kicks: number },
    hasSideStep: boolean,
  ): void {
    const score = scorePlacement(outcome)
    if (score > bestScore) {
      bestScore = score
      bestLength = actions.length
      bestKicks = outcome.kicks
      bestHasSideStep = hasSideStep
      bestString = actions
      return
    }
    if (score < bestScore) {
      return
    }
    if (actions.length < bestLength) {
      bestLength = actions.length
      bestKicks = outcome.kicks
      bestHasSideStep = hasSideStep
      bestString = actions
      return
    }
    if (actions.length > bestLength) {
      return
    }
    if (outcome.kicks < bestKicks) {
      bestKicks = outcome.kicks
      bestHasSideStep = hasSideStep
      bestString = actions
      return
    }
    if (outcome.kicks > bestKicks) {
      return
    }
    if (!hasSideStep && bestHasSideStep) {
      bestHasSideStep = false
      bestString = actions
    }
  }

  const simple = ['', 'L', 'R', 'C', 'A']
  for (const actions of simple) {
    consider(actions, simulate(actions), false)
  }

  for (let orientation = 0; orientation < orientationCount; orientation += 1) {
    const forward = orientation
    const backward = orientationCount - orientation
    let rotations = ''
    if (forward <= backward) {
      rotations = 'C'.repeat(forward)
    } else {
      rotations = 'A'.repeat(backward)
    }
    const rotated = { orientation: 0, row: position.row, column: position.column, kicks: 0 }
    for (const action of rotations) {
      applyAction(rotated, action)
      if (canDrop(rotated.orientation, rotated.row, rotated.column)) {
        rotated.row += 1
      }
    }
    for (let column = 0; column < width; column += 1) {
      const delta = column - rotated.column
      const moves = delta > 0 ? 'R'.repeat(delta) : 'L'.repeat(-delta)
      const base = rotations + moves + 'H'
      consider(base, simulate(base), false)
      const left = base + 'L'
      const leftOutcome = simulate(left)
      const leftColumn = column - 1
      if (leftOutcome.column === leftColumn && leftOutcome.orientation === orientation) {
        let straight = position.row
        while (canDrop(orientation, straight, leftColumn)) {
          straight += 1
        }
        if (straight < leftOutcome.row) {
          // A side step counts only when a straight drop cannot reach the pocket.
          consider(left, leftOutcome, true)
        }
      }
      const right = base + 'R'
      const rightOutcome = simulate(right)
      const rightColumn = column + 1
      if (rightOutcome.column === rightColumn && rightOutcome.orientation === orientation) {
        let straight = position.row
        while (canDrop(orientation, straight, rightColumn)) {
          straight += 1
        }
        if (straight < rightOutcome.row) {
          consider(right, rightOutcome, true)
        }
      }
    }
  }

  return bestString
}

export const plan = adaptAuthoredPlan(authoredPlan)
