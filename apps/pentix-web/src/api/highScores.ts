/**
 * The high-score list read: one request, the compact entry decode, and the
 * ten-row cap of the right panel.
 */
import {
  decodeTimestamp,
  GAME_HIGH_SCORE_ROW_COUNT,
  utcDateFromMillis,
} from '#pentix/core'

import type { HighScoreListType } from './endpoint.ts'

/** The user type that one list entry names. */
export type HighScoreType = 'human' | 'ai'

/** One high-score entry as the panel uses it. */
export interface HighScoreRow {
  readonly sessionId: string
  readonly name: string
  readonly score: number
  /** A UTC date string; a view formats it at render. */
  readonly achievedAt: string
  readonly type: HighScoreType
}

/** The entry positions the server sends. */
const ENTRY_POSITION_COUNT = 5

const HIGH_SCORE_TYPES: readonly HighScoreType[] = Object.freeze([
  'human',
  'ai',
])

/** The part of a response that the read uses. */
export interface HighScoreResponse {
  readonly status: number
  json(): Promise<unknown>
}

/** One `fetch` call as the read needs it. A test passes a stub. */
export type HighScoreFetch = (endpoint: string) => Promise<HighScoreResponse>

function isHighScoreType(value: unknown): value is HighScoreType {
  return (
    typeof value === 'string' &&
    (HIGH_SCORE_TYPES as readonly string[]).includes(value)
  )
}

/**
 * Decodes one compact entry into a row. A position outside its form rejects the
 * whole read, so the panel never shows a partial table.
 */
function decodeEntry(entry: unknown, index: number): HighScoreRow {
  if (!Array.isArray(entry) || entry.length !== ENTRY_POSITION_COUNT) {
    throw new Error(`High score entry ${index} does not hold five positions.`)
  }

  const [sessionId, name, score, date, type] = entry as readonly unknown[]
  if (typeof sessionId !== 'string' || sessionId.length === 0) {
    throw new Error(`High score entry ${index} holds no session id.`)
  }
  if (typeof name !== 'string') {
    throw new Error(`High score entry ${index} holds no name.`)
  }
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0) {
    throw new Error(`High score entry ${index} holds no score.`)
  }
  if (typeof date !== 'string') {
    throw new Error(`High score entry ${index} holds no achievement date.`)
  }
  if (!isHighScoreType(type)) {
    throw new Error(`High score entry ${index} holds an unknown user type.`)
  }

  return Object.freeze({
    sessionId,
    name,
    score,
    achievedAt: utcDateFromMillis(decodeTimestamp(date)),
    type,
  })
}

/**
 * Decodes the body of one list read. The body type must match the request, so a
 * stale or wrong answer never reaches the table.
 */
export function decodeHighScoreList(
  body: unknown,
  requestedType: HighScoreListType,
): readonly HighScoreRow[] {
  if (typeof body !== 'object' || body === null) {
    throw new Error('High score list is not an object.')
  }

  const { type, scores } = body as { readonly type?: unknown; readonly scores?: unknown }
  if (type !== requestedType) {
    throw new Error(
      `High score list type ${String(type)} is not ${requestedType}.`,
    )
  }
  if (!Array.isArray(scores)) {
    throw new Error('High score list holds no scores array.')
  }

  return Object.freeze(scores.map((entry, index) => decodeEntry(entry, index)))
}

/**
 * Returns the session id of the latest human row, or `undefined` when the answer
 * holds no human row. The dates are fixed-width UTC strings, so a string compare
 * orders them, and two rows of one date order by session id.
 */
export function latestHumanSessionId(
  rows: readonly HighScoreRow[],
): string | undefined {
  let latest: HighScoreRow | undefined

  for (const row of rows) {
    if (row.type !== 'human') {
      continue
    }
    if (
      latest === undefined ||
      row.achievedAt > latest.achievedAt ||
      (row.achievedAt === latest.achievedAt && row.sessionId < latest.sessionId)
    ) {
      latest = row
    }
  }

  return latest?.sessionId
}

/** One game high-score read as the dialog uses it. */
export interface GameHighScoreAnswer {
  readonly gameId: string
  readonly rows: readonly HighScoreRow[]
}

/** Reads one 200 body, and rejects every other status with the read name. */
async function readHighScoreBody(
  fetchImpl: HighScoreFetch,
  endpoint: string,
  readName: string,
): Promise<unknown> {
  const response = await fetchImpl(endpoint)
  if (response.status !== 200) {
    throw new Error(`${readName} answered status ${response.status}.`)
  }

  return response.json()
}

/**
 * Reads one game's high scores and answers its rows with the game identity. A
 * bad status, an absent `gameId`, or more than `GAME_HIGH_SCORE_ROW_COUNT`
 * entries rejects.
 */
export async function fetchGameHighScores(
  fetchImpl: HighScoreFetch,
  endpoint: string,
  type: HighScoreListType,
): Promise<GameHighScoreAnswer> {
  const body = await readHighScoreBody(
    fetchImpl,
    endpoint,
    'Game high score read',
  )
  const rows = decodeHighScoreList(body, type)
  if (rows.length > GAME_HIGH_SCORE_ROW_COUNT) {
    throw new Error(
      `Game high score read holds ${rows.length} rows, above the ${GAME_HIGH_SCORE_ROW_COUNT} row cap.`,
    )
  }

  const { gameId } = body as { readonly gameId?: unknown }
  if (typeof gameId !== 'string' || gameId.length === 0) {
    throw new Error('Game high score read holds no game id.')
  }

  return Object.freeze({ gameId, rows })
}

/** Reads the list once and answers its rows. A bad status rejects. */
export async function fetchHighScores(
  fetchImpl: HighScoreFetch,
  endpoint: string,
  type: HighScoreListType,
): Promise<readonly HighScoreRow[]> {
  const body = await readHighScoreBody(fetchImpl, endpoint, 'High score read')

  return decodeHighScoreList(body, type)
}
