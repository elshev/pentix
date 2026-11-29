/**
 * Compact wire form of a timestamp.
 *
 * A high-score row carries an achievement date that a client shows and sorts.
 * One Unix millisecond count fits six bytes, so base64 holds it in eight
 * characters instead of a 24-character ISO 8601 string. This module uses no
 * Node type, so the browser client runs the same code as the server.
 */

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const BASE64_LAST_INDEX = 63

/** The byte count of one encoded millisecond count. */
const TIMESTAMP_BYTE_COUNT = 6

/** The largest millisecond count that six bytes hold. */
export const MAX_TIMESTAMP_MILLISECONDS = 2 ** 48 - 1

/**
 * Encodes one byte per value as standard base64 with `=` padding. The output
 * matches `Buffer.from(bytes).toString('base64')`, and it needs no `Buffer`.
 */
function encodeBase64(bytes: readonly number[]): string {
  let value = ''
  let index = 0
  while (index + 3 <= bytes.length) {
    const chunk =
      (bytes[index] << 16) | (bytes[index + 1] << 8) | bytes[index + 2]
    value +=
      BASE64_ALPHABET[(chunk >> 18) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 12) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 6) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[chunk & BASE64_LAST_INDEX]
    index += 3
  }

  const remaining = bytes.length - index
  if (remaining === 1) {
    const chunk = bytes[index] << 16
    value +=
      BASE64_ALPHABET[(chunk >> 18) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 12) & BASE64_LAST_INDEX] +
      '=='
  } else if (remaining === 2) {
    const chunk = (bytes[index] << 16) | (bytes[index + 1] << 8)
    value +=
      BASE64_ALPHABET[(chunk >> 18) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 12) & BASE64_LAST_INDEX] +
      BASE64_ALPHABET[(chunk >> 6) & BASE64_LAST_INDEX] +
      '='
  }

  return value
}

/**
 * Decodes standard base64 with `=` padding into its bytes. A value with a
 * character outside the alphabet, a misplaced padding, or a length that does
 * not decode is rejected, and the message names the value.
 */
function decodeBase64(value: string, label: string): readonly number[] {
  if (value.length % 4 !== 0) {
    throw new Error(`${label} value "${value}" is not a padded base64 value.`)
  }

  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0
  const dataLength = value.length - padding
  if (dataLength % 4 === 1) {
    throw new Error(`${label} value "${value}" is not a padded base64 value.`)
  }

  const digits: number[] = []
  for (let index = 0; index < dataLength; index += 1) {
    const character = value[index]
    const digit = BASE64_ALPHABET.indexOf(character)
    if (digit < 0) {
      throw new Error(
        `${label} value "${value}" holds the character "${character}", which is not a base64 digit.`,
      )
    }

    digits.push(digit)
  }

  const bytes: number[] = []
  for (let index = 0; index < digits.length; index += 4) {
    const group = digits.slice(index, index + 4)
    const groupLength = group.length
    while (group.length < 4) {
      group.push(0)
    }

    const chunk =
      (group[0] << 18) | (group[1] << 12) | (group[2] << 6) | group[3]
    bytes.push((chunk >> 16) & 0xff)
    if (groupLength > 2) {
      bytes.push((chunk >> 8) & 0xff)
    }
    if (groupLength > 3) {
      bytes.push(chunk & 0xff)
    }
  }

  return bytes
}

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
