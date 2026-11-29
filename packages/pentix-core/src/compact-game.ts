/**
 * Compact wire and storage forms of a board and a piece sequence.
 *
 * A browser client, an API body, and a stored row all carry a board or a piece
 * sequence that a reader only replays. This module packs both into short
 * strings and unpacks them again. It uses no Node type, so the browser client
 * runs the same code as the server.
 */
import type { BoardCell, BoardSnapshot } from './board.js'
import { PIECES_BY_ID, PIECES_BY_KEY } from './catalog.js'

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const BASE64_LAST_INDEX = 63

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
 * Encodes one byte per value as standard base64 with `=` padding. The output
 * matches `Buffer.from(bytes).toString('base64')`, and it needs no `Buffer`.
 */
function encodeBase64(bytes: readonly number[]): string {
  let value = ''
  let index = 0
  while (index + 3 <= bytes.length) {
    const chunk =
      (bytes[index] << 16) | (bytes[index + 1] << 8) | bytes[index + 2]
    value +=
      BASE64_ALPHABET[(chunk >> 18) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 12) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 6) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[chunk & BASE64_LAST_INDEX]
    index += 3
  }

  const remaining = bytes.length - index
  if (remaining === 1) {
    const chunk = bytes[index] << 16
    value +=
      BASE64_ALPHABET[(chunk >> 18) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 12) & BASE64_LAST_INDEX] +
      '=='
  } else if (remaining === 2) {
    const chunk = (bytes[index] << 16) | (bytes[index + 1] << 8)
    value +=
      BASE64_ALPHABET[(chunk >> 18) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 12) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 6) & BASE64_LAST_INDEX] +
      '='
  }

  return value
}

/**
 * Decodes standard base64 with `=` padding into its bytes. A value with a
 * character outside the alphabet, a misplaced padding, or a length that does
 * not decode is rejected, and the message names the value.
 */
function decodeBase64(value: string, label: string): readonly number[] {
  if (value.length % 4 !== 0) {
    throw new Error(`${label} value "${value}" is not a padded base64 value.`)
  }

  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0
  const dataLength = value.length - padding
  if (dataLength % 4 === 1) {
    throw new Error(`${label} value "${value}" is not a padded base64 value.`)
  }

  const digits: number[] = []
  for (let index = 0; index < dataLength; index += 1) {
    const character = value[index]
    const digit = BASE64_ALPHABET.indexOf(character)
    if (digit < 0) {
      throw new Error(
        `${label} value "${value}" holds the character "${character}", which is not a base64 digit.`,
      )
    }

    digits.push(digit)
  }

  const bytes: number[] = []
  for (let index = 0; index < digits.length; index += 4) {
    const group = digits.slice(index, index + 4)
    const groupLength = group.length
    while (group.length < 4) {
      group.push(0)
    }

    const chunk =
      (group[0] << 18) | (group[1] << 12) | (group[2] << 6) | group[3]
    bytes.push((chunk >> 16) & 0xff)
    if (groupLength > 2) {
      bytes.push((chunk >> 8) & 0xff)
    }
    if (groupLength > 3) {
      bytes.push(chunk & 0xff)
    }
  }

  return bytes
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

      const piece =
        cell.pieceKey === undefined ? undefined : PIECES_BY_KEY[cell.pieceKey]
      if (piece === undefined) {
        throw new Error(
          `Board cell (${cell.row}, ${cell.column}) is occupied with no catalog piece key.`,
        )
      }

      bytes.push(piece.id + 1)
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

  const rows: (readonly BoardCell[])[] = []
  for (let row = 0; row < height; row += 1) {
    const cells: BoardCell[] = []
    for (let column = 0; column < width; column += 1) {
      const byte = bytes[row * width + column]
      if (byte === 0) {
        cells.push(
          Object.freeze({
            row,
            column,
            isOccupied: false,
            pieceKey: undefined,
          }),
        )
        continue
      }

      const piece = PIECES_BY_ID[byte - 1]
      if (piece === undefined) {
        throw new Error(
          `Piece id ${byte - 1} in the board cell value is not in the piece catalog.`,
        )
      }

      cells.push(
        Object.freeze({
          row,
          column,
          isOccupied: true,
          pieceKey: piece.key,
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
