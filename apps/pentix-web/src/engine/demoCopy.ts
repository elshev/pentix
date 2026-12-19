/** Clipboard texts for the selected demo replay piece. */
import {
  createDemoEngineInput,
  getPieceDefinition,
  type BoardPosition,
  type DemoEngineInput,
  type PieceKey,
} from '#pentix/core'

import type { DemoReplay, DemoReplayView } from './demoReplay.ts'
import { getActiveCells } from './projection.ts'

const DEMO_RULE_PATH = 'docs/pentix-demo-engine-rule.md'

/** The selected piece block of one replay cursor. */
export interface SelectedDemoPiece {
  readonly startOffset: number
  readonly nextStartOffset?: number
}

/** The final placement of one locked piece. */
export interface DemoFinalPosition {
  readonly pieceId: number
  readonly pieceKey: PieceKey
  readonly angleStep: number
  readonly row: number
  readonly column: number
  readonly cells: readonly BoardPosition[]
}

function clampCursor(replay: DemoReplay, cursor: number): number {
  if (!Number.isFinite(cursor)) {
    return 0
  }
  return Math.min(Math.max(Math.trunc(cursor), 0), replay.actions.length)
}

/**
 * Answers the piece block at `cursor`: the greatest piece start not above the
 * cursor, and the following piece start when the piece has locked.
 */
export function selectedDemoPiece(
  replay: DemoReplay,
  cursor: number,
): SelectedDemoPiece {
  const step = clampCursor(replay, cursor)
  let index = 0
  for (let candidate = 0; candidate < replay.pieceStarts.length; candidate += 1) {
    if (replay.pieceStarts[candidate] <= step) {
      index = candidate
    }
  }
  const startOffset = replay.pieceStarts[index] ?? 0
  const nextStartOffset = replay.pieceStarts[index + 1]
  return nextStartOffset === undefined
    ? { startOffset }
    : { startOffset, nextStartOffset }
}

/** The `plan()` input at the selected piece start. */
export function demoPlanInput(
  replay: DemoReplay,
  view: DemoReplayView,
  cursor: number,
): DemoEngineInput {
  const { startOffset } = selectedDemoPiece(replay, cursor)
  return createDemoEngineInput(view.sessionAt(startOffset))
}

/**
 * The final placement of the selected piece, or `undefined` when the piece has
 * not locked yet. The state one step before the next piece start holds the
 * piece at its final resting placement.
 */
export function demoFinalPosition(
  replay: DemoReplay,
  view: DemoReplayView,
  cursor: number,
): DemoFinalPosition | undefined {
  const { nextStartOffset } = selectedDemoPiece(replay, cursor)
  if (nextStartOffset === undefined) {
    return undefined
  }

  const finalSession = view.sessionAt(nextStartOffset - 1)
  const { activePiece } = finalSession
  const piece = getPieceDefinition(activePiece.key)
  return Object.freeze({
    pieceId: piece.id,
    pieceKey: activePiece.key,
    angleStep: activePiece.angle / 90,
    row: activePiece.origin.row,
    column: activePiece.origin.column,
    cells: Object.freeze(getActiveCells(finalSession)),
  })
}

function formatRowList(rows: readonly unknown[]): string {
  const lines = rows.map((row) => `    ${JSON.stringify(row)}`).join(',\n')
  return `[\n${lines}\n  ]`
}

function startingObjectLines(input: DemoEngineInput): string[] {
  return [
    `  "piece": ${formatRowList(input.piece)},`,
    `  "position": ${JSON.stringify(input.position)}`,
  ]
}

/** Valid JSON with the three `plan()` inputs and one line per board row. */
export function buildCopyStateText(
  replay: DemoReplay,
  view: DemoReplayView,
  cursor: number,
): string {
  const input = demoPlanInput(replay, view, cursor)
  return [
    '{',
    `  "board": ${formatRowList(input.board)},`,
    ...startingObjectLines(input),
    '}',
  ].join('\n')
}

/** The task text for one locked piece, or `undefined` without a final position. */
export function buildAiTaskText(
  replay: DemoReplay,
  view: DemoReplayView,
  cursor: number,
): string | undefined {
  const finalPosition = demoFinalPosition(replay, view, cursor)
  if (finalPosition === undefined) {
    return undefined
  }

  const input = demoPlanInput(replay, view, cursor)
  const startingJson = ['{', ...startingObjectLines(input), '}'].join('\n')

  return [
    '1. Current board state:',
    '```',
    formatRowList(input.board),
    '```',
    '',
    '2. Starting piece position:',
    '```',
    startingJson,
    '```',
    '',
    '3. Final piece position:',
    '```',
    JSON.stringify(finalPosition, null, 2),
    '```',
    '',
    'Tasks:',
    `1. Define if the final piece position is the best according to \`${DEMO_RULE_PATH}\`. Don't look at the code in this step.`,
    '2. If not the best, investigate why and provide the fix.',
    '3. If you think the algorithm can be improved, provide the reasons.',
  ].join('\n')
}
