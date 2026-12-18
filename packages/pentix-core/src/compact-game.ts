/**
 * Compact wire and storage forms of a board and a piece sequence.
 *
 * A browser client, an API body, and a stored row all carry a board or a piece
 * sequence that a reader only replays. This module packs both into short
 * strings and unpacks them again. It uses no Node type, so the browser client
 * runs the same code as the server.
 */
import { decodeBase64, encodeBase64 } from './base64.js'
import type { BoardCell, BoardSnapshot } from './board.js'
import { PIECES_BY_ID, PIECES_BY_KEY, type PieceKey } from './catalog.js'

function assertBoardSize(width: number, height: number): void {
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
}

/**
 * Freezes one cell per board position into a board snapshot.
 */
function createSnapshot(
  width: number,
  height: number,
  cellAt: (row: number, column: number) => BoardCell,
): BoardSnapshot {
  const rows: (readonly BoardCell[])[] = []
  for (let row = 0; row < height; row += 1) {
    const cells: BoardCell[] = []
    for (let column = 0; column < width; column += 1) {
      cells.push(cellAt(row, column))
    }

    rows.push(Object.freeze(cells))
  }

  return Object.freeze({ width, height, rows: Object.freeze(rows) })
}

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
  assertBoardSize(width, height)

  if (line.length !== width * height) {
    throw new Error(
      `Board line holds ${line.length} characters instead of ${width * height}.`,
    )
  }

  return createSnapshot(width, height, (row, column) => {
    const character = line[row * width + column]
    if (character !== '0' && character !== '1') {
      throw new Error(
        `Board line holds the character "${character}" at row ${row} column ${column}.`,
      )
    }

    return Object.freeze({
      row,
      column,
      isOccupied: character === '1',
      pieceKey: undefined,
    })
  })
}

/**
 * The cell value byte of one occupied cell: `pieceId + 1`. It answers
 * `undefined` when the piece key is not in the catalog.
 */
export function pieceCellByte(pieceKey: PieceKey): number | undefined {
  const piece = PIECES_BY_KEY[pieceKey]
  return piece === undefined ? undefined : piece.id + 1
}

/**
 * Encodes a board as base64 with one byte per cell. Byte `0` is a free cell and
 * byte `pieceId + 1` is a settled cell of that catalog piece, so a reader keeps
 * the piece colour of every settled cell.
 */
export function encodeBoardCells(board: BoardSnapshot): string {
  const bytes: number[] = []
  for (const row of board.rows) {
    for (const cell of row) {
      if (!cell.isOccupied) {
        bytes.push(0)
        continue
      }

      const byte =
        cell.pieceKey === undefined ? undefined : pieceCellByte(cell.pieceKey)
      if (byte === undefined) {
        throw new Error(
          `Board cell (${cell.row}, ${cell.column}) is occupied with no catalog piece key.`,
        )
      }

      bytes.push(byte)
    }
  }

  return encodeBase64(bytes)
}

/**
 * Decodes one base64 cell value into a board snapshot of `width * height`
 * cells. A decoded settled cell carries the key of its catalog piece.
 */
export function decodeBoardCells(
  width: number,
  height: number,
  value: string,
): BoardSnapshot {
  assertBoardSize(width, height)

  const bytes = decodeBase64(value, 'Board cell')
  if (bytes.length !== width * height) {
    throw new Error(
      `Board cell value holds ${bytes.length} bytes instead of ${width * height}.`,
    )
  }

  return createSnapshot(width, height, (row, column) => {
    const byte = bytes[row * width + column]
    if (byte === 0) {
      return Object.freeze({
        row,
        column,
        isOccupied: false,
        pieceKey: undefined,
      })
    }

    const piece = PIECES_BY_ID[byte - 1]
    if (piece === undefined) {
      throw new Error(
        `Piece id ${byte - 1} in the board cell value is not in the piece catalog.`,
      )
    }

    return Object.freeze({
      row,
      column,
      isOccupied: true,
      pieceKey: piece.key,
    })
  })
}

/**
 * Encodes a piece sequence as one byte per piece id, then base64. Every id
 * must fit one byte, which holds because the piece catalog stays below `255`.
 */
export function encodePieceIds(pieceIds: readonly number[]): string {
  return encodeBase64(pieceIds)
}

/**
 * Decodes one base64 value of piece bytes back into catalog piece ids. A value
 * that holds no byte or an id outside the catalog is rejected.
 */
export function decodePieceIds(value: string): readonly number[] {
  const bytes = decodeBase64(value, 'Piece id')
  if (bytes.length === 0) {
    throw new Error(`Piece id value "${value}" holds no piece id.`)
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
