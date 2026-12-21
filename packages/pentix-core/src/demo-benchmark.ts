/**
 * The demo-engine benchmark: one frozen suite of cases and the markdown entry
 * that one run appends to an engine result file.
 *
 * Every case carries the exact piece ids and the seed column that the demo
 * playback receives. The module holds no file and no git access, so a unit
 * test can play one case or format one entry directly.
 */
import { PIECE_CATALOG } from './catalog.js'
import { millisFromUtcDate } from './datetime.js'
import type { DemoEngine } from './demo-engine.js'
import {
  DEFAULT_DEMO_STARTING_LEVEL,
  advanceDemoPlayback,
  createDemoPlayback,
  createDemoSession,
} from './demo-play.js'
import { createPentixGame } from './game.js'
import { requireNonEmptyText } from './text.js'

/** The only suite version that the validator accepts. */
export const DEMO_BENCHMARK_SUITE_VERSION = 1

/** The number of cases that one suite holds. */
export const DEMO_BENCHMARK_CASE_COUNT = 32

/** The number of piece ids that one case holds. */
export const DEMO_BENCHMARK_PIECE_COUNT = 100

/** The first and last seed column of the `10`-column board. */
export const DEMO_BENCHMARK_MIN_SEED_COLUMN = 0
export const DEMO_BENCHMARK_MAX_SEED_COLUMN = 9

/** One benchmark case: a fixed piece list and a fixed seed column. */
export interface DemoBenchmarkCase {
  readonly id: string
  readonly seedColumn: number
  readonly pieceIds: readonly number[]
}

/** The frozen benchmark suite. */
export interface DemoBenchmarkSuite {
  readonly version: number
  readonly cases: readonly DemoBenchmarkCase[]
}

/** One engine's result for one case. */
export interface DemoBenchmarkRow {
  readonly caseId: string
  readonly score: number
  readonly clearedLineCount: number
  readonly placedPieceCount: number
  readonly planTimeMs: number
}

/** One engine's sums over every case row. */
export interface DemoBenchmarkTotals {
  readonly totalScore: number
  readonly totalClearedLineCount: number
  readonly totalPlacedPieceCount: number
  readonly totalPlanTimeMs: number
}

/** One engine's result for every case of the suite. */
export interface DemoBenchmarkResult {
  readonly rows: readonly DemoBenchmarkRow[]
  readonly totals: DemoBenchmarkTotals
}

/** The three fields of one entry title. */
export interface DemoBenchmarkTitleParts {
  readonly date: string
  readonly branch: string
  readonly comment: string
}

const CASE_ID_PATTERN = /^case-(\d{2})$/
const DAY_FORM_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const CATALOG_PIECE_IDS = new Set(PIECE_CATALOG.map((piece) => piece.id))

/** The case id form of the first and last case. */
const FIRST_CASE_ID = 'case-01'
const LAST_CASE_ID = `case-${String(DEMO_BENCHMARK_CASE_COUNT).padStart(2, '0')}`

function roundMilliseconds(value: number): number {
  return Math.round(value * 1000) / 1000
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Validates one case and answers its frozen form. */
function validateCase(value: unknown, seenIds: Set<string>): DemoBenchmarkCase {
  if (!isRecord(value)) {
    throw new Error('Demo benchmark case must be an object.')
  }

  const id = value.id
  const caseMatch = typeof id === 'string' ? CASE_ID_PATTERN.exec(id) : null
  const caseNumber = caseMatch === null ? 0 : Number(caseMatch[1])
  if (
    typeof id !== 'string' ||
    caseNumber < 1 ||
    caseNumber > DEMO_BENCHMARK_CASE_COUNT
  ) {
    throw new Error(
      `Demo benchmark case id '${String(id)}' must run from ${FIRST_CASE_ID} to ${LAST_CASE_ID}.`,
    )
  }
  if (seenIds.has(id)) {
    throw new Error(`Demo benchmark case id '${id}' is repeated.`)
  }
  seenIds.add(id)

  const seedColumn = value.seedColumn
  if (
    typeof seedColumn !== 'number' ||
    !Number.isInteger(seedColumn) ||
    seedColumn < DEMO_BENCHMARK_MIN_SEED_COLUMN ||
    seedColumn > DEMO_BENCHMARK_MAX_SEED_COLUMN
  ) {
    throw new Error(
      `Demo benchmark case '${id}' seedColumn must be an integer from ${DEMO_BENCHMARK_MIN_SEED_COLUMN} to ${DEMO_BENCHMARK_MAX_SEED_COLUMN}.`,
    )
  }

  const pieceIds = value.pieceIds
  if (!Array.isArray(pieceIds)) {
    throw new Error(`Demo benchmark case '${id}' must hold a pieceIds list.`)
  }
  if (pieceIds.length !== DEMO_BENCHMARK_PIECE_COUNT) {
    throw new Error(
      `Demo benchmark case '${id}' must hold ${DEMO_BENCHMARK_PIECE_COUNT} piece ids.`,
    )
  }
  for (const pieceId of pieceIds) {
    if (typeof pieceId !== 'number' || !CATALOG_PIECE_IDS.has(pieceId)) {
      throw new Error(
        `Demo benchmark case '${id}' holds an unknown piece id: ${String(pieceId)}.`,
      )
    }
  }

  return Object.freeze({
    id,
    seedColumn,
    pieceIds: Object.freeze([...(pieceIds as number[])]),
  })
}

/**
 * Validates one parsed suite document and answers its frozen form. It rejects
 * a wrong version, a wrong case count, and every broken case rule.
 */
export function validateDemoBenchmarkSuite(value: unknown): DemoBenchmarkSuite {
  if (!isRecord(value)) {
    throw new Error('Demo benchmark suite must be an object.')
  }
  if (value.version !== DEMO_BENCHMARK_SUITE_VERSION) {
    throw new Error(
      `Demo benchmark suite version must be ${DEMO_BENCHMARK_SUITE_VERSION}.`,
    )
  }
  if (!Array.isArray(value.cases)) {
    throw new Error('Demo benchmark suite must hold a cases list.')
  }
  if (value.cases.length !== DEMO_BENCHMARK_CASE_COUNT) {
    throw new Error(
      `Demo benchmark suite must hold ${DEMO_BENCHMARK_CASE_COUNT} cases.`,
    )
  }

  const seenIds = new Set<string>()
  const cases = value.cases.map((entry) => validateCase(entry, seenIds))

  return Object.freeze({
    version: DEMO_BENCHMARK_SUITE_VERSION,
    cases: Object.freeze(cases),
  })
}

/**
 * Plays one case with one engine and answers its result row.
 *
 * The selector replays the case piece ids in order and repeats the last id
 * after the list ends, because the game draws one spawn past the last placed
 * piece. The playback stops at the case piece count or at game over.
 */
export function runDemoBenchmarkCase(
  engine: DemoEngine,
  benchmarkCase: DemoBenchmarkCase,
  clock?: () => number,
): DemoBenchmarkRow {
  const pieceIds = benchmarkCase.pieceIds
  if (pieceIds.length === 0) {
    throw new Error(
      `Demo benchmark case '${benchmarkCase.id}' must hold piece ids.`,
    )
  }

  const pieceCount = pieceIds.length
  const lastPieceId = pieceIds[pieceCount - 1]
  let drawCount = 0
  const selectPieceId = (): number => {
    const pieceId = drawCount < pieceCount ? pieceIds[drawCount] : lastPieceId
    drawCount += 1
    return pieceId
  }

  const game = createPentixGame({
    id: `benchmark-${benchmarkCase.id}`,
    selectPieceId,
  })
  const session = createDemoSession({
    id: `benchmark-${benchmarkCase.id}`,
    userId: 'benchmark',
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: benchmarkCase.seedColumn,
  })

  let playback = createDemoPlayback({
    engine,
    game,
    session,
    selectPieceId,
    ...(clock === undefined ? {} : { clock }),
  })
  while (
    !playback.done &&
    playback.session.statistics.blocks < pieceCount
  ) {
    playback = advanceDemoPlayback(playback)
  }

  return Object.freeze({
    caseId: benchmarkCase.id,
    score: playback.session.statistics.score,
    clearedLineCount: playback.session.statistics.clearedLines,
    placedPieceCount: playback.session.statistics.blocks,
    planTimeMs: roundMilliseconds(playback.planTimeMs),
  })
}

/** Plays every case of the suite and sums the case rows. */
export function runDemoBenchmarkSuite(
  engine: DemoEngine,
  suite: DemoBenchmarkSuite,
  clock?: () => number,
): DemoBenchmarkResult {
  const rows = suite.cases.map((benchmarkCase) =>
    runDemoBenchmarkCase(engine, benchmarkCase, clock),
  )

  let totalScore = 0
  let totalClearedLineCount = 0
  let totalPlacedPieceCount = 0
  let totalPlanTimeMs = 0
  for (const row of rows) {
    totalScore += row.score
    totalClearedLineCount += row.clearedLineCount
    totalPlacedPieceCount += row.placedPieceCount
    totalPlanTimeMs += row.planTimeMs
  }

  return Object.freeze({
    rows: Object.freeze(rows),
    totals: Object.freeze({
      totalScore,
      totalClearedLineCount,
      totalPlacedPieceCount,
      totalPlanTimeMs: roundMilliseconds(totalPlanTimeMs),
    }),
  })
}

/**
 * Builds one entry title: `<date> - <branch>. <comment>`.
 * The date is one UTC day in `YYYY-MM-DD` form.
 */
export function formatDemoBenchmarkTitle(
  parts: DemoBenchmarkTitleParts,
): string {
  const date = requireNonEmptyText(parts.date, 'Demo benchmark title date')
  if (
    !DAY_FORM_PATTERN.test(date) ||
    millisFromUtcDate(`${date}T00:00:00.000Z`) === undefined
  ) {
    throw new Error(
      'Demo benchmark title date must be a UTC day in YYYY-MM-DD form.',
    )
  }
  const branch = requireNonEmptyText(parts.branch, 'Demo benchmark title branch')
  const comment = requireNonEmptyText(
    parts.comment,
    'Demo benchmark title comment',
  )

  return `${date} - ${branch}. ${comment}`
}

/** Builds the first line of one engine result file. */
export function formatDemoBenchmarkHeader(engine: DemoEngine): string {
  return `# Demo engine: ${engine.name} (${engine.id})`
}

/** One markdown table row from its cell values. */
function formatTableRow(cells: readonly (string | number)[]): string {
  return `| ${cells.join(' | ')} |`
}

/** Builds one markdown entry section, ending with one newline. */
export function formatDemoBenchmarkEntry(
  title: string,
  result: DemoBenchmarkResult,
): string {
  const heading = requireNonEmptyText(title, 'Demo benchmark entry title')
  const totals = result.totals
  const lines = [
    `## ${heading}`,
    '',
    formatTableRow(['Case', 'Score', 'Lines', 'Pieces', 'Plan time ms']),
    formatTableRow(['---', '---', '---', '---', '---']),
    ...result.rows.map((row) =>
      formatTableRow([
        row.caseId,
        row.score,
        row.clearedLineCount,
        row.placedPieceCount,
        roundMilliseconds(row.planTimeMs),
      ]),
    ),
    formatTableRow([
      'Total',
      totals.totalScore,
      totals.totalClearedLineCount,
      totals.totalPlacedPieceCount,
      roundMilliseconds(totals.totalPlanTimeMs),
    ]),
  ]

  return `${lines.join('\n')}\n`
}

