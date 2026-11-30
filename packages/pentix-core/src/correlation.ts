/**
 * One correlation id form for the server and the browser client.
 *
 * The browser writes the id into the `x-correlation-id` header of every log
 * batch. The server reads that header, echoes the value on every response, and
 * writes it into every record of the request. The server and the browser read
 * one accept rule here, so a value cannot differ between the two runtimes.
 *
 * A value stays opaque: a browser UUID, a proxy trace id, and a `Sentry` trace
 * value all pass the rule. The rule only bounds the characters and the length,
 * because the value reaches a response header and a JSON log line.
 */

/** The request and response header that carries one correlation id. */
export const CORRELATION_ID_HEADER = 'x-correlation-id'

/** The most characters one correlation id carries. */
export const CORRELATION_ID_MAX_LENGTH = 64

/** The characters one correlation id may hold: no space, colon, or newline. */
export const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._-]+$/u

/**
 * Returns the trimmed correlation id, or `undefined` when the value fails the
 * accept rule. An absent value, an empty value, an over-long value, and a value
 * outside the pattern all return `undefined`.
 */
export function normalizeCorrelationId(
  value: string | undefined,
): string | undefined {
  if (value === undefined) {
    return undefined
  }

  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > CORRELATION_ID_MAX_LENGTH) {
    return undefined
  }

  return CORRELATION_ID_PATTERN.test(trimmed) ? trimmed : undefined
}
