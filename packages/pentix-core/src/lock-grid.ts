/**
 * The placed board grid and its full rows, shared by the lock step and the demo
 * piece history. A grid cell is the piece key of a settled or placed mino, or
 * `undefined` for an empty cell.
 */
import type { BoardSnapshot } from './board.js'
import type { PieceKey } from './catalog.js'
import type { BoardPosition } from './session.js'

export type PieceKeyGrid = (PieceKey | undefined)[][]

/** Copies the settled board and places `pieceKey` at every cell. */
export function placedPieceGrid(
  board: BoardSnapshot,
  cells: readonly BoardPosition[],
  pieceKey: PieceKey,
): PieceKeyGrid {
  const grid = board.rows.map((row) =>
    row.map((cell) => (cell.isOccupied ? cell.pieceKey : undefined)),
  )
  for (const cell of cells) {
    grid[cell.row][cell.column] = pieceKey
  }
  return grid
}

/** The row indexes whose cells are all occupied, in ascending order. */
export function fullRowIndexes(
  grid: readonly (readonly (PieceKey | undefined)[])[],
): number[] {
  const rows: number[] = []
  for (let row = 0; row < grid.length; row += 1) {
    if (grid[row].every((key) => key !== undefined)) {
      rows.push(row)
    }
  }
  return rows
}
