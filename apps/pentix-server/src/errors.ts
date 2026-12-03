/**
 * The base class of the server's own errors. A subclass names the area that
 * failed, so an operator message and a test keep a distinct class per area.
 */
export class PentixServerError extends Error {
  constructor(name: string, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = name
  }
}
