/**
 * The one shared shape of the authentication values: the bearer token, the
 * password bounds, and the user name bound. The server issues and validates the
 * token, and the page checks the same form before it trusts a stored value. One
 * module holds the pattern, so the two sides cannot drift.
 */

/** The prefix of every issued token. */
export const AUTH_TOKEN_PREFIX = 'ptx_'

/** The number of random bytes behind one token. */
export const AUTH_TOKEN_RANDOM_BYTES = 32

/** The character count of one token: the prefix and `43` base64url characters. */
export const AUTH_TOKEN_LENGTH = 47

/** The token form that the server accepts and issues. */
export const AUTH_TOKEN_PATTERN = /^ptx_[A-Za-z0-9_-]{43}$/u

/** The shortest password that register accepts. */
export const PASSWORD_MIN_LENGTH = 8

/** The longest password that register and login accept. */
export const PASSWORD_MAX_LENGTH = 256

/** The longest user name that register accepts, after a trim. */
export const USER_NAME_MAX_LENGTH = 40
