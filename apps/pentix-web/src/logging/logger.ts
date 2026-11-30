/**
 * The browser logger: the console plus a bounded buffer of `LogRecord` values.
 *
 * A record goes to the console at once and waits in the buffer for the next
 * batch. A flush posts one batch to `POST /v1/client-logs`. A failed delivery
 * drops the batch and warns once, because a page must keep playing.
 */
import {
  toLogErrorRecord,
  utcDateFromInstant,
  utcInstantNow,
  type ILogger,
  type LogContext,
  type LogLevel,
  type LogRecord,
} from '#pentix/core'

import { CLIENT_LOG_PATH } from './endpoint.ts'

/** The most records one batch carries. */
export const DEFAULT_CLIENT_LOG_BATCH_SIZE = 20

/** How long a record waits for its batch. */
export const DEFAULT_CLIENT_LOG_FLUSH_INTERVAL_MS = 5000

/** The most records the buffer keeps. */
export const DEFAULT_CLIENT_LOG_MAX_RECORD_COUNT = 100

/** The console methods the logger calls. */
export type BrowserConsole = Pick<Console, 'debug' | 'info' | 'warn' | 'error'>

/** One batch as a send function receives it. */
export interface ClientLogSendRequest {
  readonly endpoint: string
  readonly records: readonly LogRecord[]
}

/** Delivers one batch. It answers `true` only for an accepted batch. */
export type ClientLogSend = (request: ClientLogSendRequest) => Promise<boolean>

export interface BrowserLoggerOptions {
  /** The endpoint of the batch. Defaults to the relative `CLIENT_LOG_PATH`. */
  readonly endpoint?: string
  /** The lowest level that reaches the console and the buffer. */
  readonly level?: LogLevel
  /** The console target. Defaults to the global console. */
  readonly console?: BrowserConsole
  /** The batch size that triggers a flush. */
  readonly batchSize?: number
  /** The wait before a flush. */
  readonly flushIntervalMs?: number
  /** The most records the buffer keeps. */
  readonly maxRecordCount?: number
  /** Clock used to stamp a record. */
  readonly clock?: () => Date
  /** The batch sender. Defaults to one `fetch` call. */
  readonly send?: ClientLogSend
  /** Timer used for the interval flush. */
  readonly schedule?: (
    run: () => void,
    delayMs: number,
  ) => ReturnType<typeof setTimeout>
  /** Cancels one scheduled flush. */
  readonly cancelSchedule?: (handle: ReturnType<typeof setTimeout>) => void
}

/** A logger that also flushes its buffer on demand. */
export interface BrowserLogger extends ILogger {
  flush(): Promise<void>
  readonly pendingRecords: readonly LogRecord[]
}

const LEVEL_RANK: Readonly<Record<LogLevel, number>> = Object.freeze({
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
})

/** Reads the build mode. A test without Vite gets `info`. */
function defaultLevel(): LogLevel {
  const env = import.meta.env as unknown as { readonly DEV?: boolean } | undefined

  return env?.DEV === true ? 'debug' : 'info'
}

/** Posts one batch and answers `true` for a `202`. */
async function fetchSend(request: ClientLogSendRequest): Promise<boolean> {
  const response = await fetch(request.endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ records: request.records }),
    keepalive: true,
  })

  return response.status === 202
}

/** Builds one browser logger. */
export function createBrowserLogger(
  options: BrowserLoggerOptions = {},
): BrowserLogger {
  const endpoint = options.endpoint ?? CLIENT_LOG_PATH
  const level = options.level ?? defaultLevel()
  const consoleTarget = options.console ?? console
  const batchSize = Math.max(1, options.batchSize ?? DEFAULT_CLIENT_LOG_BATCH_SIZE)
  const flushIntervalMs = Math.max(
    1,
    options.flushIntervalMs ?? DEFAULT_CLIENT_LOG_FLUSH_INTERVAL_MS,
  )
  const maxRecordCount = Math.max(
    1,
    options.maxRecordCount ?? DEFAULT_CLIENT_LOG_MAX_RECORD_COUNT,
  )
  const clock = options.clock ?? utcInstantNow
  const send = options.send ?? fetchSend
  const schedule =
    options.schedule ??
    ((run: () => void, delayMs: number) => setTimeout(run, delayMs))
  const cancelSchedule =
    options.cancelSchedule ??
    ((handle: ReturnType<typeof setTimeout>) => clearTimeout(handle))

  const buffer: LogRecord[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let deliveryWarned = false
  let pendingFlush: Promise<void> = Promise.resolve()

  function cancelTimer(): void {
    if (timer === undefined) {
      return
    }

    cancelSchedule(timer)
    timer = undefined
  }

  function scheduleTimer(): void {
    if (timer !== undefined || buffer.length === 0) {
      return
    }

    timer = schedule(() => {
      timer = undefined
      void flush()
    }, flushIntervalMs)
  }

  function warnDelivery(): void {
    if (deliveryWarned) {
      return
    }

    deliveryWarned = true
    consoleTarget.warn('Pentix client log delivery failed; the batch was dropped.')
  }

  async function flushOnce(): Promise<void> {
    cancelTimer()
    const batch = buffer.splice(0, buffer.length)
    if (batch.length === 0) {
      return
    }

    try {
      if (!(await send({ endpoint, records: batch }))) {
        warnDelivery()
      }
    } catch {
      warnDelivery()
    }
  }

  function flush(): Promise<void> {
    pendingFlush = pendingFlush.then(flushOnce)
    return pendingFlush
  }

  function append(
    recordLevel: LogLevel,
    message: string,
    context: LogContext | undefined,
    error: unknown,
  ): void {
    if (LEVEL_RANK[recordLevel] < LEVEL_RANK[level]) {
      return
    }

    const detail = context ?? error
    if (detail === undefined) {
      consoleTarget[recordLevel](message)
    } else {
      consoleTarget[recordLevel](message, detail)
    }

    buffer.push(
      Object.freeze({
        time: utcDateFromInstant(clock()),
        level: recordLevel,
        message,
        ...(context === undefined ? {} : { context }),
        ...(error === undefined ? {} : { error: toLogErrorRecord(error) }),
      }),
    )

    while (buffer.length > maxRecordCount) {
      buffer.shift()
    }

    if (buffer.length >= batchSize) {
      void flush()
      return
    }

    scheduleTimer()
  }

  return Object.freeze({
    debug(message: string, context?: LogContext): void {
      append('debug', message, context, undefined)
    },
    info(message: string, context?: LogContext): void {
      append('info', message, context, undefined)
    },
    warn(message: string, context?: LogContext): void {
      append('warn', message, context, undefined)
    },
    error(message: string, error?: unknown, context?: LogContext): void {
      append('error', message, context, error)
    },
    flush,
    get pendingRecords(): readonly LogRecord[] {
      return Object.freeze([...buffer])
    },
  })
}

