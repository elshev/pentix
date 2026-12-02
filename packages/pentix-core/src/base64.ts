/**
 * Standard base64 for the compact wire and storage forms.
 *
 * One byte per value, with `=` padding. The output matches
 * `Buffer.from(bytes).toString('base64')`, and it needs no `Buffer`, so the
 * browser client runs the same code as the server. This module uses no Node
 * type and imports nothing.
 */

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

const BASE64_LAST_INDEX = 63

/**
 * Encodes one byte per value as standard base64 with `=` padding. The output
 * matches `Buffer.from(bytes).toString('base64')`, and it needs no `Buffer`.
 */
export function encodeBase64(bytes: readonly number[]): string {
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
export function decodeBase64(value: string, label: string): readonly number[] {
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
