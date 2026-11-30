/**
 * The server sink for browser log batches.
 *
 * A batch arrives already validated, so this service only maps each record onto
 * the client sink. Every line carries the browser clock as `clientTime` beside
 * the server clock that Pino stamps.
 */
import type {
  ILogger,
  LogRecord,
} from '../../../packages/pentix-core/dist/index.js'

/** The most records one batch carries. */
export const CLIENT_LOG_MAX_RECORD_COUNT = 100

/** The most characters one message carries. */
export const CLIENT_LOG_MAX_MESSAGE_LENGTH = 2000

/** The most keys one context carries. */
export const CLIENT_LOG_MAX_CONTEXT_KEY_COUNT = 20

/** The most characters one context value carries. */
export const CLIENT_LOG_MAX_CONTEXT_VALUE_LENGTH = 1000

/** The most characters one error name or message carries. */
export const CLIENT_LOG_MAX_ERROR_TEXT_LENGTH = 1000

/** The most characters one error stack carries. */
export const CLIENT_LOG_MAX_STACK_LENGTH = 8000

export class ClientLogService {
  private readonly sink: ILogger

  constructor(sink: ILogger) {
    this.sink = sink
  }

  /**
   * Writes one sink record per input record and answers the written count. The
   * sink cannot throw, so the route always answers `202`. The request
   * correlation id wins over a context key of the same name, so one key has one
   * source.
   */
  write(records: readonly LogRecord[], correlationId?: string): number {
    for (const record of records) {
      const context = Object.freeze({
        ...record.context,
        source: 'client',
        clientTime: record.time,
        ...(correlationId === undefined ? {} : { correlationId }),
      })

      switch (record.level) {
        case 'debug':
          this.sink.debug(record.message, context)
          break
        case 'warn':
          this.sink.warn(record.message, context)
          break
        case 'error':
          this.sink.error(record.message, record.error, context)
          break
        default:
          this.sink.info(record.message, context)
          break
      }
    }

    return records.length
  }
}
