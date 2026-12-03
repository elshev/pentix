import { PentixServerError } from '../errors.js'

/**
 * Raised when a storage implementation cannot open, read, or write its
 * backing store. The message is meant to be shown to an operator at startup.
 */
export class StorageError extends PentixServerError {
  constructor(message: string, cause?: unknown) {
    super('StorageError', message, cause)
  }
}
