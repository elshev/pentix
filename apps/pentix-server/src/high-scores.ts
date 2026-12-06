/**
 * In-memory high-score tables, refreshed from the store once at startup and
 * updated after every finished session. Reads answer from memory, so a request
 * never replays or selects a stored session.
 */
import {
  utcDateFromInstant,
  utcDateFromMillis,
  utcInstantNow,
  createNoopLogger,
  USER_TYPES_BY_TABLE,
  type GameSessionResult,
  type ILogger,
  type User,
  type UserType,
} from '#pentix/core'
import type { HighScoreEntry } from './storage/entities.js'
import { orderHighScoreEntries } from './storage/high-scores.js'
import type { HighScoreRepository } from './storage/repositories.js'
import { isUuidV7 } from './request.js'

/** The most rows one user type keeps in its table. */
export const HIGH_SCORE_TABLE_SIZE = 1000

const MAX_DATE_MILLISECONDS = 8.64e15

/** One finished session as a caller submits it. The service stamps the date. */
export interface HighScoreSubmission {
  readonly sessionId: string
  readonly userId: string
  readonly name: string
  readonly type: UserType
  readonly score: number
}

/** One row as the list endpoint returns it. */
export interface HighScoreView {
  readonly sessionId: string
  readonly name: string
  readonly score: number
  readonly achievedAt: string
  readonly type: UserType
}

/** The table set of one list read: one user type or both. */
export type HighScoreListType = UserType | 'both'

/** One row with the user type, as the detail endpoint returns it. */
export type HighScoreDetailRow = HighScoreView

/** The operation that a completion path needs from the high-score service. */
export interface HighScoreRecorder {
  submit(submission: HighScoreSubmission): Promise<void>
}

/**
 * Reads the UUIDv7 timestamp of a session id and returns it as a UTC date
 * string. An id that is not a UUIDv7 value has no date, so it answers
 * `undefined`.
 */
export function achievedAtFromSessionId(
  sessionId: string,
): string | undefined {
  if (!isUuidV7(sessionId)) {
    return undefined
  }

  const milliseconds = Number.parseInt(
    sessionId.replace(/-/g, '').slice(0, 12),
    16,
  )
  if (
    !Number.isFinite(milliseconds) ||
    milliseconds < 0 ||
    milliseconds > MAX_DATE_MILLISECONDS
  ) {
    return undefined
  }

  return utcDateFromMillis(milliseconds)
}

/** Keeps the best `tableLimit` rows of each type, keyed by session id. */
function orderTables(
  entries: readonly HighScoreEntry[],
  tableLimit: number,
): Readonly<Record<UserType, readonly HighScoreEntry[]>> {
  const tables: Record<UserType, readonly HighScoreEntry[]> = {
    ai: [],
    human: [],
  }
  const rows = new Map<UserType, Map<string, HighScoreEntry>>([
    ['ai', new Map()],
    ['human', new Map()],
  ])

  for (const entry of entries) {
    rows.get(entry.type)?.set(entry.sessionId, entry)
  }

  for (const type of USER_TYPES_BY_TABLE) {
    tables[type] = orderHighScoreEntries(
      [...(rows.get(type)?.values() ?? [])],
      tableLimit,
    )
  }

  return Object.freeze({
    ai: Object.freeze(tables.ai),
    human: Object.freeze(tables.human),
  })
}

/** Reduces a score row to the values that every score body carries. */
export function toHighScoreView(row: HighScoreView): HighScoreView {
  return Object.freeze({
    sessionId: row.sessionId,
    name: row.name,
    score: row.score,
    achievedAt: row.achievedAt,
    type: row.type,
  })
}

export class HighScoreService implements HighScoreRecorder {
  private readonly repository: HighScoreRepository
  private readonly clock: () => Date
  private readonly logger: ILogger
  private tables: Readonly<Record<UserType, readonly HighScoreEntry[]>> =
    Object.freeze({ ai: Object.freeze([]), human: Object.freeze([]) })
  private entriesById = new Map<string, HighScoreEntry>()
  private loaded = false

  constructor(
    repository: HighScoreRepository,
    clock: () => Date = utcInstantNow,
    logger: ILogger = createNoopLogger(),
  ) {
    this.repository = repository
    this.clock = clock
    this.logger = logger
  }

  /** Keeps the ordered tables and the row lookup in step. */
  private setTables(
    tables: Readonly<Record<UserType, readonly HighScoreEntry[]>>,
  ): void {
    this.tables = tables
    this.entriesById = new Map(
      [...tables.ai, ...tables.human].map((entry) => [entry.sessionId, entry]),
    )
  }

  /** True when the store held no row, so the lifecycle may rebuild it once. */
  get needsBackfill(): boolean {
    return (
      this.loaded &&
      this.tables.ai.length === 0 &&
      this.tables.human.length === 0
    )
  }

  /** Reads every stored row once and keeps the ordered tables in memory. */
  async load(): Promise<void> {
    const collection = await this.repository.load()
    this.setTables(orderTables(collection.entries, HIGH_SCORE_TABLE_SIZE))
    this.loaded = true
  }

  /** Writes one finished session, then updates the memory tables. */
  async submit(submission: HighScoreSubmission): Promise<void> {
    if (!Number.isInteger(submission.score) || submission.score < 0) {
      throw new RangeError(
        'High score must be a non-negative integer.',
      )
    }

    const entry: HighScoreEntry = Object.freeze({
      ...submission,
      achievedAt: utcDateFromInstant(this.clock()),
    })
    try {
      await this.repository.submit(entry, HIGH_SCORE_TABLE_SIZE)
    } catch (error) {
      this.logger.error('High score write failed', error, {
        sessionId: submission.sessionId,
      })
      throw error
    }
    this.setTables(
      orderTables(
        [...this.tables.ai, ...this.tables.human, entry],
        HIGH_SCORE_TABLE_SIZE,
      ),
    )
  }

  /**
   * Deletes one stored row, then rebuilds the memory tables from the rows that
   * remain. The replacement rule calls it for the older row of a replayed game.
   */
  async remove(sessionId: string): Promise<void> {
    try {
      await this.repository.delete(sessionId)
    } catch (error) {
      this.logger.error('High score delete failed', error, { sessionId })
      throw error
    }
    this.setTables(
      orderTables(
        [...this.entriesById.values()].filter(
          (entry) => entry.sessionId !== sessionId,
        ),
        HIGH_SCORE_TABLE_SIZE,
      ),
    )
  }

  /**
   * Returns the requested tables in one stored order. A `both` read orders the
   * union of the two tables with the one rank rule, so one list holds every row.
   */
  list(type: HighScoreListType): readonly HighScoreView[] {
    if (type !== 'both') {
      return Object.freeze(this.tables[type].map(toHighScoreView))
    }

    return Object.freeze(
      orderHighScoreEntries(
        [...this.tables.ai, ...this.tables.human],
        HIGH_SCORE_TABLE_SIZE * USER_TYPES_BY_TABLE.length,
      ).map(toHighScoreView),
    )
  }

  /** Returns one row with its user type, or `undefined` when no row matches. */
  find(sessionId: string): HighScoreDetailRow | undefined {
    const entry = this.entriesById.get(sessionId)
    if (entry === undefined) {
      return undefined
    }

    return toHighScoreView(entry)
  }

  /**
   * Rebuilds an empty table from stored sessions. It runs only when the store
   * held no row, keeps `game-over` sessions, and skips a session without a
   * UUIDv7 date or a known user.
   */
  async backfill(
    sessions: Iterable<GameSessionResult>,
    userOf: (userId: string) => User | undefined,
  ): Promise<void> {
    if (!this.needsBackfill) {
      return
    }

    const entries: HighScoreEntry[] = []
    for (const session of sessions) {
      if (session.status !== 'game-over') {
        continue
      }

      const achievedAt = achievedAtFromSessionId(session.id)
      if (achievedAt === undefined) {
        continue
      }

      const user = userOf(session.userId)
      if (user === undefined) {
        continue
      }

      entries.push(
        Object.freeze({
          sessionId: session.id,
          userId: user.id,
          name: user.name,
          type: user.type,
          score: session.statistics.score,
          achievedAt,
        }),
      )
    }

    if (entries.length === 0) {
      return
    }

    const tables = orderTables(entries, HIGH_SCORE_TABLE_SIZE)
    const rows = [...tables.ai, ...tables.human]
    await this.repository.replace(rows, HIGH_SCORE_TABLE_SIZE)
    this.setTables(tables)
  }
}
