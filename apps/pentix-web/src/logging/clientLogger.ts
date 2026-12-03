/**
 * The one browser logger and the one error reporter of the page.
 *
 * One document has one logger, so a module value is the right scope. `main.tsx`
 * and the game hooks import this module. The logger sends each kept record to
 * the reporter as a breadcrumb, and it reports the one delivery failure of the
 * page through the same reporter. `reportFailure` writes the log record and the
 * Sentry event together, so a failure keeps its original stack in both.
 */
import type { LogContext } from '#pentix/core'

import { configuredServerOrigin } from '../api/endpoint.ts'
import { clientLogEndpoint } from './endpoint.ts'
import { createBrowserLogger, type BrowserLogger } from './logger.ts'
import {
  configuredSentryDsn,
  configuredSentryEnvironment,
  createMicroSentryReporter,
  type ClientErrorReporter,
} from './sentry.ts'

/** The one client log endpoint of the page. */
const endpoint = clientLogEndpoint(configuredServerOrigin())

export const clientLogger: BrowserLogger = createBrowserLogger({
  endpoint,
  onRecord: (record) => clientErrorReporter.addBreadcrumb(record),
  onDeliveryFailure: () => {
    clientErrorReporter.reportMessage('Client log delivery failed', 'warn', {
      endpoint,
    })
  },
})

export const clientErrorReporter: ClientErrorReporter =
  createMicroSentryReporter({
    dsn: configuredSentryDsn(),
    environment: configuredSentryEnvironment(),
    correlationId: clientLogger.correlationId,
  })

/** Writes one error record and reports the same value to Sentry. */
export function reportFailure(
  message: string,
  error: unknown,
  context?: LogContext,
): void {
  clientLogger.error(message, error, context)
  clientErrorReporter.reportError(error, context)
}
