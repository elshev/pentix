/**
 * The one password credential of a human user: a salted `scrypt` hash, and the
 * constant-time check of one password against a stored value.
 *
 * The stored value carries its own parameters and salt, so a later cost change
 * reads an older row with the parameters that wrote it. No caller sees the
 * password or the hash in a response or a log record.
 */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

/** The scheme name at the head of every stored hash. */
export const PASSWORD_HASH_SCHEME = 'scrypt'

/** The `scrypt` cost parameter `N`. */
export const SCRYPT_COST = 16384

/** The `scrypt` block size parameter `r`. */
export const SCRYPT_BLOCK_SIZE = 8

/** The `scrypt` parallelization parameter `p`. */
export const SCRYPT_PARALLELIZATION = 1

/** The number of random salt bytes in one stored hash. */
export const SCRYPT_SALT_BYTES = 16

/** The number of key bytes in one stored hash. */
export const SCRYPT_KEY_BYTES = 64

/** One stored value holds six parts: scheme, `N`, `r`, `p`, salt, and key. */
const PASSWORD_HASH_PART_COUNT = 6

/** The base64url alphabet, without padding. */
const BASE64_URL_PATTERN = /^[A-Za-z0-9_-]+$/u

const SCRYPT_OPTIONS = {
  N: SCRYPT_COST,
  r: SCRYPT_BLOCK_SIZE,
  p: SCRYPT_PARALLELIZATION,
  maxmem: 128 * SCRYPT_COST * SCRYPT_BLOCK_SIZE * 2,
}

type ScryptAsync = (
  password: string,
  salt: Buffer,
  keyLength: number,
  options: typeof SCRYPT_OPTIONS,
) => Promise<Buffer>

const scryptAsync = promisify(scrypt) as unknown as ScryptAsync

/**
 * Hashes one password with a fresh random salt. The value holds
 * `scrypt$<N>$<r>$<p>$<salt>$<key>`, with both binary parts in base64url.
 */
export async function createPasswordHash(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT_SALT_BYTES)
  const key = await scryptAsync(password, salt, SCRYPT_KEY_BYTES, SCRYPT_OPTIONS)

  return [
    PASSWORD_HASH_SCHEME,
    SCRYPT_COST,
    SCRYPT_BLOCK_SIZE,
    SCRYPT_PARALLELIZATION,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$')
}

/**
 * Checks one password against one stored value. A value outside the form, a
 * value with another parameter, a wrong key length, and an absent value each
 * answer `false` and never throw.
 */
export async function verifyPassword(
  password: string,
  storedHash: string | undefined,
): Promise<boolean> {
  if (storedHash === undefined) {
    return false
  }

  const parts = storedHash.split('$')
  if (parts.length !== PASSWORD_HASH_PART_COUNT) {
    return false
  }

  const [scheme, cost, blockSize, parallelization, saltText, keyText] = parts
  if (
    scheme !== PASSWORD_HASH_SCHEME ||
    Number(cost) !== SCRYPT_COST ||
    Number(blockSize) !== SCRYPT_BLOCK_SIZE ||
    Number(parallelization) !== SCRYPT_PARALLELIZATION
  ) {
    return false
  }

  if (!BASE64_URL_PATTERN.test(saltText) || !BASE64_URL_PATTERN.test(keyText)) {
    return false
  }

  const salt = Buffer.from(saltText, 'base64url')
  const expected = Buffer.from(keyText, 'base64url')
  if (
    salt.length !== SCRYPT_SALT_BYTES ||
    expected.length !== SCRYPT_KEY_BYTES
  ) {
    return false
  }

  try {
    const actual = await scryptAsync(
      password,
      salt,
      SCRYPT_KEY_BYTES,
      SCRYPT_OPTIONS,
    )
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}
