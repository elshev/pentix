/**
 * The page error reporter: one contract over `@micro-sentry/browser`.
 *
 * The reporter turns one caught value into one Sentry event and one kept log
 * record into one breadcrumb. It builds no client when the DSN is empty, so a
 * development build, a test, and a shipped build without a DSN send no event.
 * A reporter call never throws, because a page must keep playing.
 */
import { BrowserMicroSentryClient } from '@micro-sentry/browser'

import type { LogContext, LogLevel, LogRecord } from '#pentix/core'

/** The tag that names the application in the Sentry project. */
const APP_TAG = 'pentix-web'

/** The breadcrumb category of one log record. */
const LOG_BREADCRUMB_CATEGORY = 'log'

/** One Sentry severity per log level. */
const SEVERITY_BY_LEVEL: Readonly<Record<LogLevel, string>> = Object.freeze({
  debug: 'debug',
  info: 'info',
  warn: 'warning',
  error: 'error',
})

/** One breadcrumb as the client receives it. */
export interface SentryBreadcrumb {
  readonly category?: string
  readonly level?: string
  readonly message?: string
  readonly data?: Record<string, unknown>
}

/**
 * The client members that the reporter calls. The real
 * `BrowserMicroSentryClient` fits this shape, and a test passes a stub.
 */
export interface SentryEventClient {
  setTags(tags: Record<string, string>): unknown
  setTag(key: string, value: string): unknown
  setExtras(extras: Record<string, unknown>): unknown
  captureMessage(message: string, level?: string): void
  report(error: Error): void
  addBreadcrumb(breadcrumb: SentryBreadcrumb): void
}

/** The one reporter of the page. */
export interface ClientErrorReporter {
  /** True only when a client exists, so every call does real work. */
  readonly enabled: boolean
  reportError(error: unknown, context?: LogContext): void
  reportMessage(message: string, level: LogLevel, context?: LogContext): void
  addBreadcrumb(record: LogRecord): void
  setPhase(phase: string): void
}

export interface MicroSentryReporterOptions {
  /** The project DSN. An empty value disables the reporter. */
  readonly dsn: string
  /** The Sentry environment. An empty value keeps the default group. */
  readonly environment?: string
  /** The correlation id of the page logger. */
  readonly correlationId: string
  /** The page URL tag. It defaults to the current document URL. */
  readonly pageUrl?: string
  /** A client seam for a test. A supplied client skips the DSN check. */
  readonly client?: SentryEventClient
}

/**
 * Reads `VITE_PENTIX_SENTRY_DSN`. The name is read at call time, so a test
 * runs without Vite.
 */
export function configuredSentryDsn(): string {
  const env = import.meta.env as unknown as
    | { readonly VITE_PENTIX_SENTRY_DSN?: string }
    | undefined

  return env?.VITE_PENTIX_SENTRY_DSN?.trim() ?? ''
}

/**
 * Reads `VITE_PENTIX_SENTRY_ENVIRONMENT`. An absent value means the default
 * environment of the Sentry project.
 */
export function configuredSentryEnvironment(): string {
  const env = import.meta.env as unknown as
    | { readonly VITE_PENTIX_SENTRY_ENVIRONMENT?: string }
    | undefined

  return env?.VITE_PENTIX_SENTRY_ENVIRONMENT?.trim() ?? ''
}

/** The current document URL. A test without a document gets an empty value. */
function defaultPageUrl(): string {
  return globalThis.location?.href ?? ''
}

/** Runs one client call. A client failure cannot reach a caller. */
function runSafely(action: () => void): void {
  try {
    action()
  } catch {
    // A report cannot break a page.
  }
}

/** Reads the text of a caught value. */
function errorText(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }

  if (typeof value === 'object' && value !== null) {
    const message: unknown = (value as { readonly message?: unknown }).message
    if (typeof message === 'string' && message.length > 0) {
      return message
    }
  }

  return String(value)
}

/**
 * Turns any caught value into the `Error` that the client reports. A value
 * with a `name` or a `stack` string keeps both, so an error-like object keeps
 * its original stack.
 */
export function toReportableError(value: unknown): Error {
  if (value instanceof Error) {
    return value
  }

  const error = new Error(errorText(value))
  if (typeof value !== 'object' || value === null) {
    return error
  }

  const source = value as { readonly name?: unknown; readonly stack?: unknown }
  if (typeof source.name === 'string') {
    error.name = source.name
  }
  if (typeof source.stack === 'string') {
    error.stack = source.stack
  }

  return error
}

/** Builds the client of the reporter, or nothing when reporting is off. */
function resolveClient(
  options: MicroSentryReporterOptions,
): SentryEventClient | undefined {
  if (options.client !== undefined) {
    return options.client
  }

  const dsn = options.dsn.trim()
  if (dsn.length === 0) {
    return undefined
  }

  const environment = options.environment?.trim() ?? ''

  return new BrowserMicroSentryClient({
    dsn,
    ...(environment.length === 0 ? {} : { environment }),
  })
}

/** Builds one reporter over micro-sentry. */
export function createMicroSentryReporter(
  options: MicroSentryReporterOptions,
): ClientErrorReporter {
  const client = resolveClient(options)
  const pageUrl = options.pageUrl ?? defaultPageUrl()

  if (client !== undefined) {
    runSafely(() => {
      client.setTags({
        correlationId: options.correlationId,
        app: APP_TAG,
        url: pageUrl,
      })
    })
  }

  function reportError(error: unknown, context?: LogContext): void {
    if (client === undefined) {
      return
    }

    runSafely(() => {
      client.setExtras({ ...context })
      client.report(toReportableError(error))
    })
  }

  function reportMessage(
    message: string,
    level: LogLevel,
    context?: LogContext,
  ): void {
    if (client === undefined) {
      return
    }

    runSafely(() => {
      client.setExtras({ ...context })
      client.captureMessage(message, SEVERITY_BY_LEVEL[level])
    })
  }

  function addBreadcrumb(record: LogRecord): void {
    if (client === undefined) {
      return
    }

    runSafely(() => {
      client.addBreadcrumb({
        category: LOG_BREADCRUMB_CATEGORY,
        message: record.message,
        level: SEVERITY_BY_LEVEL[record.level],
        data: { ...record.context, time: record.time },
      })
    })
  }

  function setPhase(phase: string): void {
    if (client === undefined) {
      return
    }

    runSafely(() => {
      client.setTag('phase', phase)
    })
  }

  return Object.freeze({
    enabled: client !== undefined,
    reportError,
    reportMessage,
    addBreadcrumb,
    setPhase,
  })
}

