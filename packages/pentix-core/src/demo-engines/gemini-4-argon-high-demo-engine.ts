/**
 * Gemini 4 Argon in High mode (20 min of thinking, $2 cost). It enumerates every reachable orientation, target column, and pocket entry, then scores cleared rows, drop height, holes, surface transitions, and stack height.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'gemini-4-argon-high'
export const name = 'Gemini 4 Argon High'
export const provider = 'Google'
export const description =
  'Gemini 4 Argon in High mode (20 min of thinking, $2 cost): enumerates every reachable orientation, target column, and pocket entry, then scores cleared rows, drop height, holes, surface transitions, and stack height.'

// This function enumerates every reachable orientation, target column, and valid pocket entry for the active piece.
// It scores each placement by cleared row points, drop height, hole penalties, surface transitions, and stack height.
// The action string ends at H for straight drops or appends one lateral move to enter a pocket under an overhang.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const firstRow = board[0]
  const width = firstRow ? firstRow.length : 0
  const initialCells = piece[0]
  if (height === 0 || width === 0 || !initialCells) {
    return ''
  }

  function isOccupied(
    grid: number[][],
    row: number,
    column: number,
  ): boolean {
    const gridRow = grid[row]
    return gridRow !== undefined && gridRow[column] === 1
  }

  function canPlace(
    row: number,
    column: number,
    cells: { row: number; column: number }[],
  ): boolean {
    for (const cell of cells) {
      const r = row + cell.row
      const c = column + cell.column
      if (c < 0 || c >= width || r >= height) {
        return false
      }
      if (r >= 0 && isOccupied(board, r, c)) {
        return false
      }
    }
    return true
  }

  if (!canPlace(position.row, position.column, initialCells)) {
    return ''
  }

  function hasOverhang(
    row: number,
    column: number,
    cells: { row: number; column: number }[],
  ): boolean {
    for (const cell of cells) {
      const r = row + cell.row
      const c = column + cell.column
      for (let above = 0; above < r; above += 1) {
        if (isOccupied(board, above, c)) {
          return true
        }
      }
    }
    return false
  }

  interface Candidate {
    actions: string
    finalRow: number
    finalCol: number
    orient: number
    dropRow: number
    droppedRows: number
    cells: { row: number; column: number }[]
  }

  const straightCandidates: Candidate[] = []
  const pocketCandidates: Candidate[] = []
  const straightKeys = new Set<string>()
  const orientationCount = piece.length

  for (let orient = 0; orient < orientationCount; orient += 1) {
    const cells = piece[orient]
    if (!cells) {
      continue
    }
    let rotActions = ''
    if (orient === 1) {
      rotActions = 'C'
    } else if (orient === orientationCount - 1 && orientationCount > 2) {
      rotActions = 'A'
    } else if (orient > 0) {
      rotActions = 'C'.repeat(orient)
    }

    let rowAfterRot = position.row
    const colAfterRot = position.column
    let curOrient = 0
    let rotValid = true
    let rotLocked = false

    for (let i = 0; i < rotActions.length; i += 1) {
      const ch = rotActions[i]
      const nextOrient =
        ch === 'C'
          ? (curOrient + 1) % orientationCount
          : (curOrient + orientationCount - 1) % orientationCount
      const nextCells = piece[nextOrient]
      if (!nextCells || !canPlace(rowAfterRot, colAfterRot, nextCells)) {
        rotValid = false
        break
      }
      curOrient = nextOrient
      if (!canPlace(rowAfterRot + 1, colAfterRot, nextCells)) {
        rotLocked = true
        break
      }
      rowAfterRot += 1
    }

    if (!rotValid || rotLocked) {
      continue
    }

    for (let dropCol = 0; dropCol < width; dropCol += 1) {
      const delta = dropCol - colAfterRot
      const step = delta < 0 ? -1 : 1
      const steps = Math.abs(delta)
      const latChar = delta < 0 ? 'L' : 'R'
      let row = rowAfterRot
      let col = colAfterRot
      let latValid = true
      let latLocked = false

      for (let s = 0; s < steps; s += 1) {
        const nextCol = col + step
        if (!canPlace(row, nextCol, cells)) {
          latValid = false
          break
        }
        col = nextCol
        if (!canPlace(row + 1, col, cells)) {
          latLocked = true
          break
        }
        row += 1
      }

      if (!latValid || latLocked) {
        continue
      }

      const baseActions = rotActions + latChar.repeat(steps)
      const dropRow = row
      let landRow = dropRow
      while (canPlace(landRow + 1, dropCol, cells)) {
        landRow += 1
      }

      const key = `${orient}:${landRow}:${dropCol}`
      straightKeys.add(key)
      straightCandidates.push({
        actions: baseActions + 'H',
        finalRow: landRow,
        finalCol: dropCol,
        orient,
        dropRow,
        droppedRows: landRow - dropRow,
        cells,
      })

      for (const sideDir of [-1, 1]) {
        const sideCol = dropCol + sideDir
        if (canPlace(landRow, sideCol, cells)) {
          let finalRow = landRow
          while (canPlace(finalRow + 1, sideCol, cells)) {
            finalRow += 1
          }
          if (hasOverhang(finalRow, sideCol, cells)) {
            pocketCandidates.push({
              actions: baseActions + 'H' + (sideDir === -1 ? 'L' : 'R'),
              finalRow,
              finalCol: sideCol,
              orient,
              dropRow,
              droppedRows: landRow - dropRow,
              cells,
            })
          }
        }
      }
    }
  }

  const allCandidates: Candidate[] = [...straightCandidates]
  for (const cand of pocketCandidates) {
    const key = `${cand.orient}:${cand.finalRow}:${cand.finalCol}`
    if (!straightKeys.has(key)) {
      allCandidates.push(cand)
    }
  }

  const firstCandidate = allCandidates[0]
  if (!firstCandidate) {
    return 'H'
  }

  function evaluate(cand: Candidate): number {
    const cells = cand.cells
    const minos = cells.length
    const grid = board.map((r) => r.slice())
    let aboveBoardCells = 0
    let sumMinosRow = 0

    for (const cell of cells) {
      const r = cand.finalRow + cell.row
      const c = cand.finalCol + cell.column
      sumMinosRow += r
      if (r < 0) {
        aboveBoardCells += 1
      } else if (r < height && c >= 0 && c < width) {
        const gridRow = grid[r]
        if (gridRow) {
          gridRow[c] = 1
        }
      }
    }

    let clearedCount = 0
    let clearScore = 0
    const remainingRows: number[][] = []
    for (let r = 0; r < height; r += 1) {
      const gridRow = grid[r]
      if (!gridRow) {
        continue
      }
      let full = true
      for (let c = 0; c < width; c += 1) {
        if (gridRow[c] === 0) {
          full = false
          break
        }
      }
      if (full) {
        clearedCount += 1
        clearScore += clearedCount * (10 + (height - r))
      } else {
        remainingRows.push(gridRow)
      }
    }

    while (remainingRows.length < height) {
      remainingRows.unshift(new Array<number>(width).fill(0))
    }

    let totalOccupied = 0
    const topRow = new Array<number>(width).fill(height)
    const colHeights = new Array<number>(width).fill(0)
    let colTransitions = 0

    for (let c = 0; c < width; c += 1) {
      let prev = 0
      for (let r = 0; r < height; r += 1) {
        const val = isOccupied(remainingRows, r, c) ? 1 : 0
        if (val !== prev) {
          colTransitions += 1
          prev = val
        }
        if (val === 1) {
          totalOccupied += 1
          if ((topRow[c] ?? height) === height) {
            topRow[c] = r
            colHeights[c] = height - r
          }
        }
      }
      if (prev === 0) {
        colTransitions += 1
      }
    }

    let openHoles = 0
    let sealedHoles = 0
    let coveredDepth = 0
    const rowHasHole = new Array<boolean>(height).fill(false)

    for (let c = 0; c < width; c += 1) {
      let occupiedAbove = 0
      const startRow = topRow[c] ?? height
      for (let r = startRow; r < height; r += 1) {
        if (isOccupied(remainingRows, r, c)) {
          occupiedAbove += 1
        } else {
          rowHasHole[r] = true
          coveredDepth += Math.min(occupiedAbove, 6)
          const leftTop = c > 0 ? (topRow[c - 1] ?? height) : 0
          const rightTop = c + 1 < width ? (topRow[c + 1] ?? height) : 0
          if (leftTop > r || rightTop > r) {
            openHoles += 1
          } else {
            sealedHoles += 1
          }
        }
      }
    }

    let rowsWithHoles = 0
    for (let r = 0; r < height; r += 1) {
      if (rowHasHole[r]) {
        rowsWithHoles += 1
      }
    }

    let rowTransitions = 0
    for (let r = 0; r < height; r += 1) {
      let prev = 1
      for (let c = 0; c < width; c += 1) {
        const val = isOccupied(remainingRows, r, c) ? 1 : 0
        if (val !== prev) {
          rowTransitions += 1
          prev = val
        }
      }
      if (prev === 0) {
        rowTransitions += 1
      }
    }

    let bumpiness = 0
    let cliffs = 0
    let maxHeight = 0
    let aggregateHeight = 0
    for (let c = 0; c < width; c += 1) {
      const h = colHeights[c] ?? 0
      aggregateHeight += h
      if (h > maxHeight) {
        maxHeight = h
      }
      if (c + 1 < width) {
        const nextH = colHeights[c + 1] ?? 0
        const diff = Math.abs(h - nextH)
        bumpiness += diff
        if (diff >= 3) {
          cliffs += diff - 2
        }
      }
    }

    let wellSums = 0
    for (let c = 0; c < width; c += 1) {
      const limit = topRow[c] ?? height
      for (let r = 0; r < limit; r += 1) {
        const leftWall = c === 0 || isOccupied(remainingRows, r, c - 1)
        const rightWall =
          c === width - 1 || isOccupied(remainingRows, r, c + 1)
        if (leftWall && rightWall) {
          wellSums += limit - r
        }
      }
    }

    const emptyBonus = totalOccupied === 0 && clearedCount > 0 ? 1000 : 0
    const dropScore =
      cand.droppedRows > 0
        ? (minos * Math.max(0, height - cand.dropRow)) / 10
        : 0
    const avgRow = sumMinosRow / minos

    return (
      clearScore * 14 +
      emptyBonus +
      dropScore * 5 +
      avgRow * 4.5 -
      cand.actions.length * 0.01 -
      aboveBoardCells * 5000 -
      openHoles * 65 -
      sealedHoles * 130 -
      rowsWithHoles * 45 -
      coveredDepth * 16 -
      colTransitions * 28 -
      rowTransitions * 24 -
      bumpiness * 9 -
      cliffs * 14 -
      wellSums * 14 -
      aggregateHeight * 2.5 -
      maxHeight * 9
    )
  }

  let bestAction = firstCandidate.actions
  let bestScore = Number.NEGATIVE_INFINITY

  for (const cand of allCandidates) {
    const score = evaluate(cand)
    if (score > bestScore) {
      bestScore = score
      bestAction = cand.actions
    }
  }

  return bestAction
}

export const plan = adaptAuthoredPlan(authoredPlan)