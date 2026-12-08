/**
 * MiMo-V2.6-Pro in Max mode (2 hours of thinking, $0.45 cost). It enumerates every placement reachable by steering and one hard drop, scores the drop, lock, cleared rows, holes, and flat stack, and returns the shortest winning log.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'mimo-v2-6-pro-max'
export const name = 'MiMo-V2.6-Pro Max'
export const provider = 'Xiaomi'
export const description =
  'MiMo-V2.6-Pro in Max mode (2 hours of thinking, $0.45 cost): enumerates every placement reachable by steering and one hard drop, scores the drop, lock, cleared rows, holes, and flat stack, and returns the shortest winning log.'

// The plan enumerates every placement that steering moves and one hard drop can
// reach. It scores a placement with the points the caller awards for the hard
// drop, the lock and the cleared rows, and it adds a board value that rewards a
// low flat stack and punishes covered holes. It returns the shortest action
// string with the highest score. The string ends at the hard drop. It carries
// one side-step after the drop only when the placement lies in a pocket under
// an overhang that no straight drop reaches.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const width = height > 0 ? board[0].length : 0
  const orientationCount = piece.length
  const startRow = position.row
  const startColumn = position.column
  if (orientationCount < 1 || width < 1) {
    return ''
  }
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

  function fallTo(orientation: number, row: number, column: number): number {
    let r = row
    while (fits(orientation, r + 1, column)) {
      r += 1
    }
    return r
  }

  function turn(
    orientation: number,
    row: number,
    column: number,
    step: number,
  ): { orientation: number; row: number; column: number; kicked: boolean } {
    const next = (orientation + step + orientationCount) % orientationCount
    if (fits(next, row, column)) {
      return { orientation: next, row: row, column: column, kicked: false }
    }
    const middle = (width - 1) / 2
    for (let distance = 1; distance <= width; distance += 1) {
      const toward = column < middle ? column + distance : column - distance
      const away = column < middle ? column - distance : column + distance
      if (fits(next, row, toward)) {
        return { orientation: next, row: row, column: toward, kicked: true }
      }
      if (fits(next, row, away)) {
        return { orientation: next, row: row, column: away, kicked: true }
      }
    }
    for (let distance = 1; distance <= height + 2; distance += 1) {
      if (fits(next, row - distance, column)) {
        return { orientation: next, row: row - distance, column: column, kicked: true }
      }
    }
    return { orientation: orientation, row: row, column: column, kicked: true }
  }

  function evaluate(
    orientation: number,
    row: number,
    column: number,
    dropRow: number,
    kicks: number,
  ): number {
    const grid: number[][] = []
    for (let r = 0; r < height; r += 1) {
      grid.push(board[r].slice())
    }
    for (const cell of piece[orientation]) {
      const r = row + cell.row
      const c = column + cell.column
      if (r >= 0 && r < height && c >= 0 && c < width) {
        grid[r][c] = 1
      }
    }
    const cleared: number[] = []
    for (let r = 0; r < height; r += 1) {
      let full = true
      for (let c = 0; c < width; c += 1) {
        if (grid[r][c] !== 1) {
          full = false
        }
      }
      if (full) {
        cleared.push(r)
      }
    }
    let clearScore = 0
    for (let i = 0; i < cleared.length; i += 1) {
      clearScore += (i + 1) * (10 + height - cleared[i])
    }
    const after: number[][] = []
    for (let i = 0; i < cleared.length; i += 1) {
      const blank: number[] = []
      for (let c = 0; c < width; c += 1) {
        blank.push(0)
      }
      after.push(blank)
    }
    for (let r = 0; r < height; r += 1) {
      if (cleared.indexOf(r) < 0) {
        after.push(grid[r].slice())
      }
    }
    const heights: number[] = []
    let holes = 0
    let total = 0
    let tallest = 0
    let occupied = 0
    for (let c = 0; c < width; c += 1) {
      let top = -1
      for (let r = 0; r < height; r += 1) {
        if (after[r][c] === 1) {
          top = r
          break
        }
      }
      const columnHeight = top < 0 ? 0 : height - top
      heights.push(columnHeight)
      total += columnHeight
      if (columnHeight > tallest) {
        tallest = columnHeight
      }
      if (top >= 0) {
        for (let r = top + 1; r < height; r += 1) {
          if (after[r][c] === 0) {
            holes += 1
          }
        }
      }
      for (let r = 0; r < height; r += 1) {
        if (after[r][c] === 1) {
          occupied += 1
        }
      }
    }
    let bumpiness = 0
    for (let c = 0; c + 1 < width; c += 1) {
      const jump = heights[c] - heights[c + 1]
      bumpiness += jump < 0 ? -jump : jump
    }
    const danger = tallest > height * 0.5 ? tallest - height * 0.5 : 0
    const boardValue = -(40 * holes + 10 * total + 14 * bumpiness + 4 * danger * danger)
    const dropScore = Math.floor((minos * (height - dropRow)) / 10)
    return dropScore + minos + clearScore + boardValue - 4 * kicks + (occupied === 0 ? 1000 : 0)
  }

  type Claim = {
    orientation: number
    row: number
    column: number
    level: number
    path: string
    kicks: number
  }

  const byState: { [key: string]: Claim[] } = {}
  const all: Claim[] = []

  function stateKey(orientation: number, row: number, column: number): string {
    return orientation + ',' + row + ',' + column
  }

  function addClaim(claim: Claim): boolean {
    const key = stateKey(claim.orientation, claim.row, claim.column)
    const list = byState[key]
    if (list === undefined) {
      byState[key] = [claim]
      all.push(claim)
      return true
    }
    for (let i = 0; i < list.length; i += 1) {
      const other = list[i]
      if (other.level <= claim.level && other.kicks <= claim.kicks) {
        return false
      }
    }
    const kept: Claim[] = []
    for (let i = 0; i < list.length; i += 1) {
      const other = list[i]
      if (!(claim.level <= other.level && claim.kicks <= other.kicks)) {
        kept.push(other)
      }
    }
    kept.push(claim)
    byState[key] = kept
    all.push(claim)
    return true
  }

  type Candidate = {
    path: string
    score: number
    kicks: number
    orientation: number
    row: number
    column: number
    step: string
  }

  const candidates: Candidate[] = []

  const first: Claim = {
    orientation: 0,
    row: startRow,
    column: startColumn,
    level: 0,
    path: '',
    kicks: 0,
  }
  addClaim(first)
  let frontier: Claim[] = [first]
  const levelLimit = height + 8 + (startRow < 0 ? -startRow : 0)
  for (let level = 0; level < levelLimit && frontier.length > 0; level += 1) {
    const next: Claim[] = []
    for (const claim of frontier) {
      const options = ['L', 'R', 'C', 'A']
      for (const action of options) {
        let orientation = claim.orientation
        let row = claim.row
        let column = claim.column
        let kicks = claim.kicks
        if (action === 'L') {
          if (fits(orientation, row, column - 1)) {
            column = column - 1
          }
        } else if (action === 'R') {
          if (fits(orientation, row, column + 1)) {
            column = column + 1
          }
        } else {
          const turned = turn(orientation, row, column, action === 'C' ? 1 : -1)
          orientation = turned.orientation
          row = turned.row
          column = turned.column
          if (turned.kicked) {
            kicks = kicks + 1
          }
        }
        if (!fits(orientation, row + 1, column)) {
          // The piece lands here and the hard drop is the one more action at the
          // last position, so the plan ends with it.
          candidates.push({
            path: claim.path + action + 'H',
            score: evaluate(orientation, row, column, row, kicks),
            kicks: kicks,
            orientation: orientation,
            row: row,
            column: column,
            step: '',
          })
          continue
        }
        const successor: Claim = {
          orientation: orientation,
          row: row + 1,
          column: column,
          level: claim.level + 1,
          path: claim.path + action,
          kicks: kicks,
        }
        if (addClaim(successor)) {
          next.push(successor)
        }
      }
    }
    frontier = next
  }

  for (const claim of all) {
    const restRow = fallTo(claim.orientation, claim.row, claim.column)
    candidates.push({
      path: claim.path + 'H',
      score: evaluate(claim.orientation, restRow, claim.column, claim.row, claim.kicks),
      kicks: claim.kicks,
      orientation: claim.orientation,
      row: restRow,
      column: claim.column,
      step: '',
    })
    const steps = ['L', 'R']
    for (const step of steps) {
      const target = step === 'L' ? claim.column - 1 : claim.column + 1
      if (!fits(claim.orientation, restRow, target)) {
        continue
      }
      const stepRow = fallTo(claim.orientation, restRow, target)
      const straight = fallTo(claim.orientation, -height - 2, target)
      if (straight >= stepRow) {
        continue
      }
      candidates.push({
        path: claim.path + 'H' + step,
        score: evaluate(claim.orientation, stepRow, target, claim.row, claim.kicks),
        kicks: claim.kicks,
        orientation: claim.orientation,
        row: stepRow,
        column: target,
        step: step,
      })
    }
  }

  let hasBest = false
  let bestScore = 0
  let bestPath = ''
  let bestKicks = 0
  let bestLength = 0

  function consider(path: string, score: number, kicks: number): void {
    if (hasBest) {
      const gap = score - bestScore
      if (gap < -1e-9) {
        return
      }
      if (gap <= 1e-9) {
        if (kicks > bestKicks) {
          return
        }
        if (kicks === bestKicks) {
          if (path.length > bestLength) {
            return
          }
          if (path.length === bestLength && path >= bestPath) {
            return
          }
        }
      }
    }
    hasBest = true
    bestScore = score
    bestPath = path
    bestKicks = kicks
    bestLength = path.length
  }

  // A pocket that both neighbouring columns reach uses the neighbouring column
  // on the right of the pocket, so the plan drops there and steps left into the
  // pocket as the worked example does.
  for (const candidate of candidates) {
    if (candidate.step === 'R') {
      let shadowed = false
      for (const other of candidates) {
        if (
          other.step === 'L' &&
          other.orientation === candidate.orientation &&
          other.row === candidate.row &&
          other.column === candidate.column
        ) {
          shadowed = true
        }
      }
      if (shadowed) {
        continue
      }
    }
    consider(candidate.path, candidate.score, candidate.kicks)
  }

  return bestPath
}

export const plan = adaptAuthoredPlan(authoredPlan)