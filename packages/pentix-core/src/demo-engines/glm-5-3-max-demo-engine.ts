/**
 * GLM-5.3 in Max mode. It tries every orientation and reachable drop column, replays each candidate against the falling rules, and scores cleared rows, drop and lock points, holes, stack height, roughness, and cells above the board.
 *
 * Authored from docs/demo-engine-task.md and wrapped by the shared adapter.
 * The planning body is kept as authored.
 */
import { adaptAuthoredPlan } from '../demo-engine-toolkit.js'

export const id = 'glm-5-3-max'
export const name = 'GLM-5.3 Max'
export const provider = 'Zhipu AI'
export const description =
  'GLM-5.3 in Max mode: tries every orientation and reachable drop column, replays each candidate against the falling rules, and scores cleared rows, drop and lock points, holes, stack height, roughness, and cells above the board.'

// The planner tries every orientation and every reachable drop column. It
// replays each candidate log against the falling rules, so a candidate stands
// only when every rotation and every shift fits while the piece still falls.
// The replay records the drop row of the rotation point for the fall points.
// Each landing is worth the documented points for the drop, the lock, and the
// cleared rows, minus a survival cost for covered holes, stack height, surface
// roughness, and cells left above the board. The planner also probes one side
// step after the drop and keeps it only when the step lands the piece under an
// overhang that no straight drop reaches. The winning log turns first, shifts
// second, and ends at the drop, so a placement that a straight drop reaches
// never carries a side step.
function authoredPlan(
  board: number[][],
  piece: { row: number; column: number }[][],
  position: { row: number; column: number },
): string {
  const height = board.length
  const width = height > 0 ? board[0].length : 0
  const orientationCount = piece.length
  const minos = orientationCount > 0 ? piece[0].length : 0
  if (height < 1 || width < 1 || orientationCount < 1 || minos < 1) {
    return ""
  }

  const holeCost = 50
  const stackCost = 0.7
  const roughCost = 1.6
  const tallCost = 6
  const spillCost = 200
  const emptyBonus = 1000
  const shortcutCost = 0.01

  const bottomOffset: number[] = []
  const leftOffset: number[] = []
  const rightOffset: number[] = []
  for (let orientation = 0; orientation < orientationCount; orientation += 1) {
    let bottom = 0
    let left = 0
    let right = 0
    for (const cell of piece[orientation]) {
      bottom = Math.max(bottom, cell.row)
      left = Math.min(left, cell.column)
      right = Math.max(right, cell.column)
    }
    bottomOffset.push(bottom)
    leftOffset.push(left)
    rightOffset.push(right)
  }

  const fits = (
    orientation: number,
    row: number,
    column: number,
  ): boolean => {
    for (const cell of piece[orientation]) {
      const cellRow = row + cell.row
      const cellColumn = column + cell.column
      if (cellColumn < 0 || cellColumn >= width || cellRow >= height) {
        return false
      }
      if (cellRow >= 0 && board[cellRow][cellColumn] !== 0) {
        return false
      }
    }
    return true
  }

  const fallRow = (
    orientation: number,
    row: number,
    column: number,
  ): number => {
    let landingRow = row
    while (fits(orientation, landingRow + 1, column)) {
      landingRow += 1
    }
    return landingRow
  }

  const straightRestRow = (orientation: number, column: number): number =>
    fallRow(orientation, -bottomOffset[orientation] - 1, column)

  interface PathResult {
    reached: boolean
    orientation: number
    row: number
    column: number
    dropRow: number
  }

  const replay = (
    spinDirection: number,
    spinSteps: number,
    shift: number,
    sideStep: number,
  ): PathResult => {
    let orientation = 0
    let row = position.row
    let column = position.column
    for (let step = 0; step < spinSteps; step += 1) {
      orientation =
        spinDirection > 0
          ? (orientation + 1) % orientationCount
          : (orientation - 1 + orientationCount) % orientationCount
      if (!fits(orientation, row, column)) {
        return { reached: false, orientation, row, column, dropRow: row }
      }
      // A rest before the drop would lock the piece before the drop runs, so
      // the candidate fails instead of betting on the final turn.
      if (!fits(orientation, row + 1, column)) {
        return { reached: false, orientation, row, column, dropRow: row }
      }
      row += 1
    }
    const stepDir = shift < 0 ? -1 : 1
    for (let step = 0; step < Math.abs(shift); step += 1) {
      if (!fits(orientation, row, column + stepDir)) {
        return { reached: false, orientation, row, column, dropRow: row }
      }
      column += stepDir
      if (!fits(orientation, row + 1, column)) {
        return { reached: false, orientation, row, column, dropRow: row }
      }
      row += 1
    }
    const dropRow = row
    row = fallRow(orientation, row, column)
    if (sideStep !== 0) {
      if (!fits(orientation, row, column + sideStep)) {
        return { reached: false, orientation, row, column, dropRow }
      }
      column += sideStep
      row = fallRow(orientation, row, column)
    }
    return { reached: true, orientation, row, column, dropRow }
  }

  const valueOf = (
    orientation: number,
    row: number,
    column: number,
    dropRow: number,
    actionCount: number,
  ): number => {
    const grid: number[][] = []
    for (let boardRow = 0; boardRow < height; boardRow += 1) {
      grid.push(board[boardRow].slice())
    }
    let spill = 0
    for (const cell of piece[orientation]) {
      const cellRow = row + cell.row
      const cellColumn = column + cell.column
      if (cellRow < 0) {
        spill += 1
        continue
      }
      if (cellRow >= height || cellColumn < 0 || cellColumn >= width) {
        return Number.NEGATIVE_INFINITY
      }
      grid[cellRow][cellColumn] = 1
    }
    const clearedRows: number[] = []
    const keptRows: number[][] = []
    for (let boardRow = 0; boardRow < height; boardRow += 1) {
      let rowIsFull = true
      for (let boardColumn = 0; boardColumn < width; boardColumn += 1) {
        if (grid[boardRow][boardColumn] === 0) {
          rowIsFull = false
          break
        }
      }
      if (rowIsFull) {
        clearedRows.push(boardRow)
      } else {
        keptRows.push(grid[boardRow])
      }
    }
    let clearPoints = 0
    for (let index = 0; index < clearedRows.length; index += 1) {
      clearPoints += (index + 1) * (10 + (height - clearedRows[index]))
    }
    while (keptRows.length < height) {
      keptRows.unshift(new Array<number>(width).fill(0))
    }
    let holes = 0
    let totalHeight = 0
    let roughness = 0
    let tallest = 0
    let previousHeight = -1
    for (let boardColumn = 0; boardColumn < width; boardColumn += 1) {
      let topRow = height
      for (let boardRow = 0; boardRow < height; boardRow += 1) {
        if (keptRows[boardRow][boardColumn] !== 0) {
          topRow = boardRow
          break
        }
      }
      const stackHeight = height - topRow
      totalHeight += stackHeight
      if (stackHeight > tallest) {
        tallest = stackHeight
      }
      if (previousHeight >= 0) {
        roughness += Math.abs(stackHeight - previousHeight)
      }
      previousHeight = stackHeight
      for (let belowRow = topRow + 1; belowRow < height; belowRow += 1) {
        if (keptRows[belowRow][boardColumn] === 0) {
          holes += 1
        }
      }
    }
    const dropPoints = Math.floor((minos * (height - dropRow)) / 10)
    const value =
      dropPoints +
      minos +
      clearPoints +
      (tallest === 0 ? emptyBonus : 0) -
      holeCost * holes -
      stackCost * totalHeight -
      roughCost * roughness -
      tallCost * Math.max(0, tallest - Math.max(1, height - 8)) -
      spillCost * spill -
      shortcutCost * actionCount
    return value
  }

  let bestLog = "H"
  let bestValue = Number.NEGATIVE_INFINITY
  const consider = (log: string, candidate: PathResult): void => {
    const value = valueOf(
      candidate.orientation,
      candidate.row,
      candidate.column,
      candidate.dropRow,
      log.length,
    )
    if (value > bestValue) {
      bestValue = value
      bestLog = log
    }
  }

  for (let orientation = 0; orientation < orientationCount; orientation += 1) {
    const forwardIsShorter = orientation * 2 <= orientationCount
    const spinSteps = forwardIsShorter
      ? orientation
      : orientationCount - orientation
    const spinDirection = forwardIsShorter ? 1 : -1
    const spinLog = (spinDirection > 0 ? "C" : "A").repeat(spinSteps)
    const firstColumn = -leftOffset[orientation]
    const lastColumn = width - 1 - rightOffset[orientation]
    for (let column = firstColumn; column <= lastColumn; column += 1) {
      const shift = column - position.column
      const shiftLog = shift < 0 ? "L".repeat(-shift) : "R".repeat(shift)
      const straight = replay(spinDirection, spinSteps, shift, 0)
      if (!straight.reached) {
        continue
      }
      consider(spinLog + shiftLog + "H", straight)
      for (const side of [-1, 1]) {
        const sideColumn = column + side
        if (sideColumn < firstColumn || sideColumn > lastColumn) {
          continue
        }
        if (!fits(orientation, straight.row, sideColumn)) {
          continue
        }
        const restRow = fallRow(orientation, straight.row, sideColumn)
        // The side step joins the log only when its rest row sinks below the
        // rest row of a straight drop, which marks a pocket under an overhang.
        if (restRow <= straightRestRow(orientation, sideColumn)) {
          continue
        }
        const pocket = replay(spinDirection, spinSteps, shift, side)
        if (pocket.reached) {
          consider(spinLog + shiftLog + "H" + (side < 0 ? "L" : "R"), pocket)
        }
      }
    }
  }
  return bestLog
}

export const plan = adaptAuthoredPlan(authoredPlan)