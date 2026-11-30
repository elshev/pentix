/**
 * One logger contract for the server and the browser client.
 *
 * The server implements it on a Pino instance, and the browser client
 * implements it on the console plus a buffer. A caller passes a message and one
 * flat context object, so both runtimes write the same record form.
 *
 * A logger never throws. A sink failure cannot change the result of the caller,
 * which is often a request handler or a browser event handler.
 */
import { utcDateFromInstant, utcInstantNow } from './datetime.js'

/** The four levels, in ascending severity. */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const

/** One level name. */
export type LogLevel = (typeof LOG_LEVELS)[number]

/** The fields of one record. The values stay `unknown`, so any caller fits. */
export type LogContext = Readonly<Record<string, unknown>>

/** One error as a record carries it. */
export interface LogErrorRecord {
  readonly name: string
  readonly message: string
  readonly stack?: string
}

/** One record as a sink receives it. */
export interface LogRecord {
  /** The UTC date string of the call instant. */
  readonly time: string
  readonly level: LogLevel
  readonly message: string
  readonly context?: LogContext
  readonly error?: LogErrorRecord
}

/** The call form that every logger implementation keeps. */
export interface ILogger {
  debug(message: string, context?: LogContext): void
  info(message: string, context?: LogContext): void
  warn(message: string, context?: LogContext): void
  error(message: string, error?: unknown, context?: LogContext): void
}

/** A logger that keeps its records in memory, in call order. */
export interface MemoryLogger extends ILogger {
  readonly records: readonly LogRecord[]
}

/**
 * Reduces a caught value to the error part of a record. A non-`Error` value has
 * no stack, so its type name states what the caller threw.
 */
export function toLogErrorRecord(value: unknown): LogErrorRecord {
  if (value instanceof Error) {
    return Object.freeze({
      name: value.name,
      message: value.message,
      ...(value.stack === undefined ? {} : { stack: value.stack }),
    })
  }

  return Object.freeze({ name: typeof value, message: String(value) })
}

/** A logger that writes nothing. It serves a caller without a sink. */
export function createNoopLogger(): ILogger {
  return Object.freeze({
    debug(): void {},
    info(): void {},
    warn(): void {},
    error(): void {},
  })
}

export interface MemoryLoggerOptions {
  /** Clock used to stamp a record. Defaults to the real UTC instant. */
  readonly clock?: () => Date
}

/** A logger that keeps every record in call order. A test reads `records`. */
export function createMemoryLogger(
  options: MemoryLoggerOptions = {},
): MemoryLogger {
  const clock = options.clock ?? utcInstantNow
  const records: LogRecord[] = []

  function append(
    level: LogLevel,
    message: string,
    context: LogContext | undefined,
    error: unknown,
  ): void {
    records.push(
      Object.freeze({
        time: utcDateFromInstant(clock()),
        level,
        message,
        ...(context === undefined ? {} : { context }),
        ...(error === undefined ? {} : { error: toLogErrorRecord(error) }),
      }),
    )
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
    get records(): readonly LogRecord[] {
      return Object.freeze([...records])
    },
  })
}
