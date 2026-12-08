/**
 * Chat GPT 6 in Luna Extra High mode (10 min of thinking). It searches every
 * reachable action and fall state, then scores each lock by points and board
 * shape. The log ends at H for an ordinary drop. One last-tick move is added
 * only for a pocket that no straight drop can reach.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'chat-gpt-6-luna-extra-high'
export const name = 'Chat GPT 6 Luna Extra High'
export const provider = 'OpenAI'
export const description =
  'Chat GPT 6 in Luna Extra High mode (10 min of thinking): searches reachable action and fall states, then scores each lock by points and board shape. A last-tick move is used only for a pocket that no straight drop can reach.'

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

  type Cell = { row: number; column: number }
  type Node = {
    row: number
    column: number
    orientation: number
    actions: string
  }
  type Candidate = {
    row: number
    column: number
    orientation: number
    hardDropRow: number
    dropStartRow: number
    actions: string
    score: number
  }

  const shapes: Cell[][] = piece.map((orientation) =>
    orientation.map((cell) => ({ row: cell.row, column: cell.column })),
  )
  const minos = shapes[0].length
  if (minos === 0) {
    return ''
  }

  function fits(orientation: number, row: number, column: number): boolean {
    for (const cell of shapes[orientation]) {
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
    orientation: number,
    row: number,
    column: number,
  ): number | null {
    if (!fits(orientation, row, column)) {
      return null
    }
    let landing = row
    while (fits(orientation, landing + 1, column)) {
      landing += 1
    }
    return landing
  }

  function stateKey(row: number, column: number, orientation: number): string {
    return String(row) + ',' + String(column) + ',' + String(orientation)
  }

  function evaluate(candidate: Candidate): number {
    const settled = board.map((line) => line.slice())
    for (const cell of shapes[candidate.orientation]) {
      const row = candidate.row + cell.row
      const column = candidate.column + cell.column
      if (row < 0 || row >= height || column < 0 || column >= width) {
        return Number.NEGATIVE_INFINITY
      }
      settled[row][column] = 1
    }

    const clearedRows: number[] = []
    for (let row = 0; row < height; row += 1) {
      let full = true
      for (let column = 0; column < width; column += 1) {
        if (settled[row][column] !== 1) {
          full = false
          break
        }
      }
      if (full) {
        clearedRows.push(row)
      }
    }

    const clearedSet = new Set<number>(clearedRows)
    const afterClear: number[][] = []
    for (let i = 0; i < clearedRows.length; i += 1) {
      afterClear.push(new Array<number>(width).fill(0))
    }
    for (let row = 0; row < height; row += 1) {
      if (!clearedSet.has(row)) {
        afterClear.push(settled[row])
      }
    }

    let score = minos
    if (candidate.hardDropRow > candidate.dropStartRow) {
      score += Math.floor(
        (minos * (height - candidate.dropStartRow)) / 10,
      )
    }
    for (let i = 0; i < clearedRows.length; i += 1) {
      score += (i + 1) * (10 + (height - clearedRows[i]))
    }

    let occupied = false
    for (const line of afterClear) {
      for (const value of line) {
        if (value === 1) {
          occupied = true
          break
        }
      }
      if (occupied) {
        break
      }
    }
    if (!occupied && clearedRows.length > 0) {
      score += 1000
    }

    const columnHeights: number[] = new Array<number>(width).fill(0)
    let holes = 0
    let aggregateHeight = 0
    let maxHeight = 0
    for (let column = 0; column < width; column += 1) {
      let first = height
      for (let row = 0; row < height; row += 1) {
        if (afterClear[row][column] === 1) {
          first = row
          break
        }
      }
      if (first < height) {
        const columnHeight = height - first
        columnHeights[column] = columnHeight
        aggregateHeight += columnHeight
        maxHeight = Math.max(maxHeight, columnHeight)
        for (let row = first; row < height; row += 1) {
          if (afterClear[row][column] === 0) {
            holes += 1
          }
        }
      }
    }

    let bumpiness = 0
    for (let column = 0; column + 1 < width; column += 1) {
      bumpiness += Math.abs(columnHeights[column] - columnHeights[column + 1])
    }
    const danger = Math.max(0, maxHeight - Math.max(1, height - 4))
    score -= holes * 5 + aggregateHeight * 0.35 + bumpiness * 0.15
    score -= danger * danger * 2
    return score
  }

  function keepBetter(
    candidates: Map<string, Candidate>,
    candidate: Candidate,
  ): void {
    candidate.score = evaluate(candidate)
    const key = stateKey(
      candidate.row,
      candidate.column,
      candidate.orientation,
    )
    const old = candidates.get(key)
    if (
      old === undefined ||
      candidate.score > old.score ||
      (candidate.score === old.score &&
        candidate.actions.length < old.actions.length)
    ) {
      candidates.set(key, candidate)
    }
  }

  if (!fits(0, position.row, position.column)) {
    return ''
  }

  const ordinary = new Map<string, Candidate>()
  const pocket = new Map<string, Candidate>()
  const reachableDrops: Node[] = []
  const initial: Node = {
    row: position.row,
    column: position.column,
    orientation: 0,
    actions: '',
  }
  const queue: Node[] = [initial]
  const seen = new Set<string>([
    stateKey(initial.row, initial.column, initial.orientation),
  ])
  const maxActions =
    height +
    Math.abs(position.row) +
    width * 2 +
    piece.length * 2 +
    8

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const node = queue[cursor]
    reachableDrops.push(node)

    const dropRow = landingRow(node.orientation, node.row, node.column)
    if (dropRow !== null) {
      keepBetter(ordinary, {
        row: dropRow,
        column: node.column,
        orientation: node.orientation,
        hardDropRow: dropRow,
        dropStartRow: node.row,
        actions: node.actions + 'H',
        score: 0,
      })
    }

    if (node.actions.length >= maxActions) {
      continue
    }

    for (const action of ['C', 'A', 'L', 'R'] as const) {
      let row = node.row
      let column = node.column
      let orientation = node.orientation

      if (action === 'L' && fits(orientation, row, column - 1)) {
        column -= 1
      } else if (action === 'R' && fits(orientation, row, column + 1)) {
        column += 1
      } else if (action === 'C' || action === 'A') {
        const step = action === 'C' ? 1 : -1
        const target = (orientation + step + shapes.length) % shapes.length
        let rotated = false

        if (fits(target, row, column)) {
          orientation = target
          rotated = true
        } else {
          for (let distance = 1; distance <= width && !rotated; distance += 1) {
            if (fits(target, row, column - distance)) {
              column -= distance
              orientation = target
              rotated = true
            } else if (fits(target, row, column + distance)) {
              column += distance
              orientation = target
              rotated = true
            }
          }
          if (!rotated) {
            let reachesAboveTop = false
            for (const cell of shapes[target]) {
              if (row + cell.row < 0) {
                reachesAboveTop = true
                break
              }
            }
            if (reachesAboveTop) {
              for (let lift = 1; lift <= height && !rotated; lift += 1) {
                if (fits(target, row - lift, column)) {
                  row -= lift
                  orientation = target
                  rotated = true
                }
              }
            }
          }
        }
      }

      if (!fits(orientation, row, column)) {
        continue
      }
      if (!fits(orientation, row + 1, column)) {
        continue
      }
      row += 1

      const key = stateKey(row, column, orientation)
      if (!seen.has(key)) {
        seen.add(key)
        queue.push({
          row,
          column,
          orientation,
          actions: node.actions + action,
        })
      }
    }
  }

  for (const node of reachableDrops) {
    const dropRow = landingRow(node.orientation, node.row, node.column)
    if (dropRow === null) {
      continue
    }

    for (const direction of [-1, 1]) {
      const sideColumn = node.column + direction
      if (!fits(node.orientation, dropRow, sideColumn)) {
        continue
      }

      let finalRow = dropRow
      if (fits(node.orientation, dropRow + 1, sideColumn)) {
        const afterStep = landingRow(
          node.orientation,
          dropRow + 1,
          sideColumn,
        )
        if (afterStep === null) {
          continue
        }
        finalRow = afterStep
      }

      const key = stateKey(finalRow, sideColumn, node.orientation)
      if (ordinary.has(key)) {
        continue
      }

      keepBetter(pocket, {
        row: finalRow,
        column: sideColumn,
        orientation: node.orientation,
        hardDropRow: dropRow,
        dropStartRow: node.row,
        actions: node.actions + 'H' + (direction < 0 ? 'L' : 'R'),
        score: 0,
      })
    }
  }

  let best: Candidate | null = null
  for (const candidates of [ordinary, pocket]) {
    for (const candidate of candidates.values()) {
      if (
        best === null ||
        candidate.score > best.score ||
        (candidate.score === best.score &&
          candidate.actions.length < best.actions.length)
      ) {
        best = candidate
      }
    }
  }

  return best === null ? '' : best.actions
}

export const plan = adaptAuthoredPlan(authoredPlan)
