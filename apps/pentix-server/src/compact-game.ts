/**
 * Compact wire and storage forms of a game.
 *
 * A detail response and a stored game row both repeat a board and a piece
 * sequence that a client or a loader only replays. The full snapshots stay in
 * the session and game routes, so this module packs them for the read-heavy
 * paths and unpacks them again.
 */
import {
  PIECES_BY_ID,
  type BoardCell,
  type BoardSnapshot,
} from '../../../packages/pentix-core/dist/index.js'

/**
 * Encodes a board as one row-major line. `1` is an occupied cell and `0` is a
 * free cell, so the line length is `width * height`.
 */
export function encodeBoardLine(board: BoardSnapshot): string {
  let line = ''
  for (const row of board.rows) {
    for (const cell of row) {
      line += cell.isOccupied ? '1' : '0'
    }
  }

  return line
}

/**
 * Decodes one row-major `0`/`1` line into a board snapshot. The line holds
 * occupancy only, so a decoded occupied cell carries no piece key.
 */
export function decodeBoardLine(
  width: number,
  height: number,
  line: string,
): BoardSnapshot {
  if (
    !Number.isInteger(width) ||
    width <= 0 ||
    !Number.isInteger(height) ||
    height <= 0
  ) {
    throw new Error(
      `Board size ${width}x${height} is not a pair of positive integers.`,
    )
  }

  if (line.length !== width * height) {
    throw new Error(
      `Board line holds ${line.length} characters instead of ${width * height}.`,
    )
  }

  const rows: (readonly BoardCell[])[] = []
  for (let row = 0; row < height; row += 1) {
    const cells: BoardCell[] = []
    for (let column = 0; column < width; column += 1) {
      const character = line[row * width + column]
      if (character !== '0' && character !== '1') {
        throw new Error(
          `Board line holds the character "${character}" at row ${row} column ${column}.`,
        )
      }

      cells.push(
        Object.freeze({
          row,
          column,
          isOccupied: character === '1',
          pieceKey: undefined,
        }),
      )
    }

    rows.push(Object.freeze(cells))
  }

  return Object.freeze({ width, height, rows: Object.freeze(rows) })
}

/**
 * Encodes a piece sequence as one byte per piece id, then base64. Every id
 * must fit one byte, which holds because the piece catalog stays below `255`.
 */
export function encodePieceIds(pieceIds: readonly number[]): string {
  return Buffer.from(pieceIds).toString('base64')
}

/**
 * Decodes one base64 value of piece bytes back into catalog piece ids. A value
 * that holds no byte or an id outside the catalog is rejected.
 */
export function decodePieceIds(value: string): readonly number[] {
  const bytes = Buffer.from(value, 'base64')
  if (bytes.length === 0) {
    throw new Error('Piece id value holds no piece id.')
  }

  const pieceIds: number[] = []
  for (const byte of bytes) {
    if (PIECES_BY_ID[byte] === undefined) {
      throw new Error(`Piece id ${byte} is not in the piece catalog.`)
    }

    pieceIds.push(byte)
  }

  return Object.freeze(pieceIds)
}
