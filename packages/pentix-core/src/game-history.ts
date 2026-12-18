/**
 * Compact piece history of the main attract demo.
 *
 * One entry records one locked piece: its catalog id, angle step, rotation
 * point, and the cleared lines with their mino colours. The document carries a
 * format version so a later reader can reject an unknown shape. The entries
 * hold enough data for a later Forward and Back step over the paused demo
 * board.
 */
import { decodeBase64, encodeBase64 } from './base64.js'
import {
  getPieceDefinition,
  PIECES_BY_ID,
  PIECES_BY_KEY,
} from './catalog.js'
import { pieceCellByte } from './compact-game.js'
import { fullRowIndexes, placedPieceGrid, type PieceKeyGrid } from './lock-grid.js'
import { Piece } from './piece.js'
import type { BoardPosition, PentixGameSession } from './session.js'

/** One cleared row: its index before the clear and its base64 cell bytes. */
export type CompactClearedLine = readonly [row: number, cells: string]

/**
 * One locked piece. Items `0` to `3` are the piece id, the angle step, and the
 * rotation point row and column. Item `4` is absent when the lock cleared no
 * line, otherwise it lists one `[row, cells]` pair per cleared row.
 */
export type CompactPieceHistoryEntry = readonly [
  pieceId: number,
  angleStep: number,
  row: number,
  column: number,
  cleared?: readonly CompactClearedLine[],
]

/** The version of the stored history document. */
export const PIECE_HISTORY_VERSION = 1

/** The stored JSON shape: a format version and the entry list. */
export interface PieceHistoryDocument {
  readonly v: typeof PIECE_HISTORY_VERSION
  readonly e: readonly CompactPieceHistoryEntry[]
}

function activeCells(session: PentixGameSession): BoardPosition[] {
  const piece = new Piece(
    getPieceDefinition(session.activePiece.key),
    session.activePiece.angle,
  )
  const { origin } = session.activePiece
  return piece.occupiedOffsets.map((offset) => ({
    row: origin.row + offset.y,
    column: origin.column + offset.x,
  }))
}

function encodeClearedLine(
  grid: PieceKeyGrid,
  row: number,
): CompactClearedLine {
  const bytes = grid[row].map((key) => {
    if (key === undefined) {
      return 0
    }
    const byte = pieceCellByte(key)
    if (byte === undefined) {
      throw new Error(`Piece key "${key}" is not in the piece catalog.`)
    }
    return byte
  })
  return Object.freeze([row, encodeBase64(bytes)] as const)
}

/**
 * Captures the entry of one lock. It answers `undefined` when `statistics.blocks`
 * did not grow by one, so a move, a rotation, a blocked action, and a tick that
 * does not lock add no entry. The cleared rows come from the placed grid, so
 * their cell bytes include the placed piece minos.
 */
export function capturePieceLock(
  sessionBefore: PentixGameSession,
  sessionAfter: PentixGameSession,
): CompactPieceHistoryEntry | undefined {
  if (sessionAfter.statistics.blocks !== sessionBefore.statistics.blocks + 1) {
    return undefined
  }

  const { activePiece } = sessionBefore
  const grid = placedPieceGrid(
    sessionBefore.board,
    activeCells(sessionBefore),
    activePiece.key,
  )

  const clearedLines = fullRowIndexes(grid).map((row) =>
    encodeClearedLine(grid, row),
  )

  const pieceId = PIECES_BY_KEY[activePiece.key].id
  const angleStep = activePiece.angle / 90
  const { row, column } = activePiece.origin

  return clearedLines.length === 0
    ? Object.freeze([pieceId, angleStep, row, column] as const)
    : Object.freeze([
        pieceId,
        angleStep,
        row,
        column,
        Object.freeze(clearedLines),
      ] as const)
}

/** Encodes the history as one versioned JSON document. */
export function encodePieceHistory(
  entries: readonly CompactPieceHistoryEntry[],
): string {
  const document: PieceHistoryDocument = {
    v: PIECE_HISTORY_VERSION,
    e: entries,
  }
  return JSON.stringify(document)
}

function readInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error(`${label} must be an integer.`)
  }
  return value
}

function readClearedLine(
  value: unknown,
  entryIndex: number,
  lineIndex: number,
): CompactClearedLine {
  const label = `Piece history entry ${entryIndex} cleared line ${lineIndex}`
  if (!Array.isArray(value) || value.length !== 2) {
    throw new Error(`${label} must hold a row and a cell value.`)
  }
  const row = readInteger(value[0], `${label} row`)
  if (row < 0) {
    throw new Error(`${label} row must not be negative.`)
  }
  const cells = value[1]
  if (typeof cells !== 'string') {
    throw new Error(`${label} cell value must be a string.`)
  }
  decodeBase64(cells, `${label} cell value`)
  return Object.freeze([row, cells] as const)
}

function readEntry(
  value: unknown,
  entryIndex: number,
): CompactPieceHistoryEntry {
  if (!Array.isArray(value) || (value.length !== 4 && value.length !== 5)) {
    throw new Error(`Piece history entry ${entryIndex} must hold 4 or 5 items.`)
  }
  const label = `Piece history entry ${entryIndex}`
  const pieceId = readInteger(value[0], `${label} pieceId`)
  if (PIECES_BY_ID[pieceId] === undefined) {
    throw new Error(`${label} pieceId ${pieceId} is not in the piece catalog.`)
  }
  const angleStep = readInteger(value[1], `${label} angleStep`)
  if (angleStep < 0 || angleStep > 3) {
    throw new Error(`${label} angleStep must be 0 to 3.`)
  }
  const row = readInteger(value[2], `${label} row`)
  const column = readInteger(value[3], `${label} column`)
  if (row < 0 || column < 0) {
    throw new Error(`${label} row and column must not be negative.`)
  }
  if (value.length === 4) {
    return Object.freeze([pieceId, angleStep, row, column] as const)
  }
  const cleared = value[4]
  if (!Array.isArray(cleared) || cleared.length === 0) {
    throw new Error(`${label} cleared lines must be a non-empty array.`)
  }
  const lines = cleared.map((line, lineIndex) =>
    readClearedLine(line, entryIndex, lineIndex),
  )
  return Object.freeze([
    pieceId,
    angleStep,
    row,
    column,
    Object.freeze(lines),
  ] as const)
}

/**
 * Reads one parsed history document. A version other than
 * `PIECE_HISTORY_VERSION` is rejected, so a later format change can migrate the
 * stored text instead of guessing its shape.
 */
export function decodePieceHistory(
  value: unknown,
): readonly CompactPieceHistoryEntry[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Piece history document must be an object.')
  }
  const document = value as { readonly v?: unknown; readonly e?: unknown }
  if (document.v !== PIECE_HISTORY_VERSION) {
    throw new Error(
      `Unsupported piece history version ${String(document.v)}.`,
    )
  }
  if (!Array.isArray(document.e)) {
    throw new Error('Piece history entries must be an array.')
  }
  return Object.freeze(
    document.e.map((entry, index) => readEntry(entry, index)),
  )
}

