/**
 * Compact wire form of a timestamp.
 *
 * A high-score row carries an achievement date that a client shows and sorts.
 * One Unix millisecond count fits six bytes, so base64 holds it in eight
 * characters instead of a 24-character ISO 8601 string. This module uses no
 * Node type, so the browser client runs the same code as the server.
 */
import { decodeBase64, encodeBase64 } from './base64.js'

/** The byte count of one encoded millisecond count. */
const TIMESTAMP_BYTE_COUNT = 6

/** The largest millisecond count that six bytes hold. */
export const MAX_TIMESTAMP_MILLISECONDS = 2 ** 48 - 1

/**
 * Encodes one Unix millisecond count as six big-endian bytes, then base64. A
 * value outside `0` to `281474976710655` is rejected, because six bytes cannot
 * hold it.
 */
export function encodeTimestamp(milliseconds: number): string {
  if (
    !Number.isInteger(milliseconds) ||
    milliseconds < 0 ||
    milliseconds > MAX_TIMESTAMP_MILLISECONDS
  ) {
    throw new Error(
      `Timestamp ${milliseconds} is not an integer from 0 to ${MAX_TIMESTAMP_MILLISECONDS}.`,
    )
  }

  const bytes: number[] = []
  let remaining = milliseconds
  for (let index = TIMESTAMP_BYTE_COUNT - 1; index >= 0; index -= 1) {
    bytes[index] = remaining % 256
    remaining = Math.floor(remaining / 256)
  }

  return encodeBase64(bytes)
}

/**
 * Decodes one base64 timestamp value back into its Unix millisecond count. A
 * value that does not decode to six bytes is rejected.
 */
export function decodeTimestamp(value: string): number {
  const bytes = decodeBase64(value, 'Timestamp')
  if (bytes.length !== TIMESTAMP_BYTE_COUNT) {
    throw new Error(
      `Timestamp value "${value}" holds ${bytes.length} bytes instead of ${TIMESTAMP_BYTE_COUNT}.`,
    )
  }

  let milliseconds = 0
  for (const byte of bytes) {
    milliseconds = milliseconds * 256 + byte
  }

  return milliseconds
}
