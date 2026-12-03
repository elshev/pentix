/**
 * The browser logger: one `loglevel` instance, the console, and a bounded buffer
 * of `LogRecord` values.
 *
 * `loglevel` holds the level filter and the console dispatch. A custom
 * `methodFactory` adds the buffered record for each enabled call. A record waits
 * in the buffer for the next batch, and a flush posts one batch to
 * `POST` the client log batch with the page correlation id. A failed delivery drops
 * the batch and warns once, because a page must keep playing.
 */
import log from 'loglevel'

import {
  CORRELATION_ID_HEADER,
  toLogErrorRecord,
  utcDateFromInstant,
  utcInstantNow,
  utcMillisNow,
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

/** One console method name per level. */
type BrowserConsoleMethod = keyof BrowserConsole

/** The console methods one `loglevel` factory may receive. */
const BROWSER_CONSOLE_METHODS: readonly BrowserConsoleMethod[] = Object.freeze([
  'debug',
  'info',
  'warn',
  'error',
])

/** One batch as a send function receives it. */
export interface ClientLogSendRequest {
  readonly endpoint: string
  readonly records: readonly LogRecord[]
  /** The correlation id of the page. It travels in the request header. */
  readonly correlationId: string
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
  /**
   * The correlation id of every batch. A caller that omits it gets one value
   * for the page life.
   */
  readonly correlationId?: string
  /**
   * An extra sink that receives each kept record. `Sentry` uses this seam for a
   * breadcrumb. A throw from the sink reaches no caller.
   */
  readonly onRecord?: (record: LogRecord) => void
  /**
   * A sink that receives the first delivery failure of this logger. The reason
   * is `false` for a rejected batch, and the caught value for a thrown send. A
   * throw from the sink reaches no caller.
   */
  readonly onDeliveryFailure?: (reason: unknown) => void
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
  /** The correlation id of every record batch of this logger. */
  readonly correlationId: string
}

/** One call as the logger reads it from its arguments. */
interface LogCall {
  readonly message: string
  readonly context?: LogContext
  readonly error?: unknown
}

/** The next `loglevel` name. One unique name per logger keeps two apart. */
let nextLoggerIndex = 0

function isBrowserConsoleMethod(
  value: string,
): value is BrowserConsoleMethod {
  return (BROWSER_CONSOLE_METHODS as readonly string[]).includes(value)
}

/**
 * Reads the call fields by position. `error` takes `(message, error, context)`,
 * and the other levels take `(message, context)`.
 */
function readLogCall(
  methodName: BrowserConsoleMethod,
  args: readonly unknown[],
): LogCall {
  const [message, second, third] = args
  const text = typeof message === 'string' ? message : String(message)

  if (methodName === 'error') {
    return {
      message: text,
      ...(second === undefined ? {} : { error: second }),
      ...(third === undefined ? {} : { context: third as LogContext }),
    }
  }

  return {
    message: text,
    ...(second === undefined ? {} : { context: second as LogContext }),
  }
}

/** Builds one correlation id for the page life. */
function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `${utcMillisNow().toString(36)}-${Math.random().toString(36).slice(2)}`
}

/** Reads the build mode. A test without Vite gets `info`. */
function defaultLevel(): LogLevel {
  const env = import.meta.env as unknown as { readonly DEV?: boolean } | undefined

  return env?.DEV === true ? 'debug' : 'info'
}

/**
 * Builds one named `loglevel` instance with a custom factory. `loglevel`
 * replaces each method below the level with `noop`, so the factory sees only
 * enabled calls. `setLevel` runs after the factory assignment, and its `false`
 * argument keeps the level out of browser storage.
 */
function createLevelLogger(
  level: LogLevel,
  consoleTarget: BrowserConsole,
  onCall: (methodName: BrowserConsoleMethod, args: readonly unknown[]) => void,
) {
  nextLoggerIndex += 1
  const levelLogger = log.getLogger(`pentix-web-${nextLoggerIndex}`)

  levelLogger.methodFactory = (methodName) => {
    if (!isBrowserConsoleMethod(methodName)) {
      return () => {}
    }

    return (...args: unknown[]) => {
      consoleTarget[methodName](...args)
      onCall(methodName, args)
    }
  }
  levelLogger.setLevel(level, false)

  return levelLogger
}

/** Posts one batch with the correlation id and answers `true` for a `202`. */
async function fetchSend(request: ClientLogSendRequest): Promise<boolean> {
  const response = await fetch(request.endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      [CORRELATION_ID_HEADER]: request.correlationId,
    },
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
  const correlationId = options.correlationId ?? createCorrelationId()
  const onRecord = options.onRecord
  const onDeliveryFailure = options.onDeliveryFailure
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

  const levelLogger = createLevelLogger(level, consoleTarget, append)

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

  function warnDelivery(reason: unknown): void {
    if (deliveryWarned) {
      return
    }

    deliveryWarned = true
    consoleTarget.warn('Pentix client log delivery failed; the batch was dropped.')

    if (onDeliveryFailure === undefined) {
      return
    }

    try {
      onDeliveryFailure(reason)
    } catch {
      // A sink cannot break a log call.
    }
  }

  async function flushOnce(): Promise<void> {
    cancelTimer()
    const batch = buffer.splice(0, buffer.length)
    if (batch.length === 0) {
      return
    }

    try {
      if (!(await send({ endpoint, records: batch, correlationId }))) {
        warnDelivery(false)
      }
    } catch (error) {
      warnDelivery(error)
    }
  }

  function flush(): Promise<void> {
    pendingFlush = pendingFlush.then(flushOnce)
    return pendingFlush
  }

  function append(
    methodName: BrowserConsoleMethod,
    args: readonly unknown[],
  ): void {
    const call = readLogCall(methodName, args)
    const record: LogRecord = Object.freeze({
      time: utcDateFromInstant(clock()),
      level: methodName,
      message: call.message,
      ...(call.context === undefined ? {} : { context: call.context }),
      ...(call.error === undefined
        ? {}
        : { error: toLogErrorRecord(call.error) }),
    })

    buffer.push(record)

    while (buffer.length > maxRecordCount) {
      buffer.shift()
    }

    if (onRecord !== undefined) {
      try {
        onRecord(record)
      } catch {
        // A sink cannot break a log call.
      }
    }

    if (buffer.length >= batchSize) {
      void flush()
      return
    }

    scheduleTimer()
  }

  function callLevel(
    methodName: 'debug' | 'info' | 'warn',
    message: string,
    context?: LogContext,
  ): void {
    if (context === undefined) {
      levelLogger[methodName](message)
      return
    }

    levelLogger[methodName](message, context)
  }

  function callError(
    message: string,
    error?: unknown,
    context?: LogContext,
  ): void {
    if (context !== undefined) {
      levelLogger.error(message, error, context)
      return
    }

    if (error !== undefined) {
      levelLogger.error(message, error)
      return
    }

    levelLogger.error(message)
  }

  return Object.freeze({
    debug(message: string, context?: LogContext): void {
      callLevel('debug', message, context)
    },
    info(message: string, context?: LogContext): void {
      callLevel('info', message, context)
    },
    warn(message: string, context?: LogContext): void {
      callLevel('warn', message, context)
    },
    error(message: string, error?: unknown, context?: LogContext): void {
      callError(message, error, context)
    },
    flush,
    get pendingRecords(): readonly LogRecord[] {
      return Object.freeze([...buffer])
    },
    correlationId,
  })
}
