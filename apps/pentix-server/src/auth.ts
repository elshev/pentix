/**
 * The one authentication service: it issues an opaque bearer token, checks a
 * password, resolves the user of a request, and revokes one session at logout.
 *
 * A token is `ptx_` plus `32` random bytes in base64url. The store keeps only
 * the SHA-256 of the value, so a copy of the data file holds no usable token.
 */
import {
  AUTH_TOKEN_PATTERN,
  AUTH_TOKEN_PREFIX,
  AUTH_TOKEN_RANDOM_BYTES,
  compareUtcDates,
  createNoopLogger,
  utcDateFromInstant,
  utcDateFromMillis,
  type ILogger,
  type User,
} from '../../../packages/pentix-core/dist/index.js'
import { createHash, randomBytes } from 'node:crypto'

import { createPasswordHash, verifyPassword } from './credentials.js'
import { HttpError, HttpStatus } from './http.js'
import type {
  AuthTokenRepository,
  CredentialRepository,
} from './storage/repositories.js'

/** How long one issued token stays valid. */
export const AUTH_TOKEN_LIFETIME_DAYS = 730

/** The number of failed logins that closes the window of one name. */
export const MAX_LOGIN_FAILURE_COUNT = 10

/** The minutes that one failed login stays inside the window. */
export const LOGIN_FAILURE_WINDOW_MINUTES = 15

/** The number of names that the failure map keeps. */
export const MAX_LOGIN_FAILURE_NAME_COUNT = 1000

/** The message of a missing, malformed, unknown, or expired token. */
export const AUTH_REQUIRED_MESSAGE = 'Authentication is required.'

/** The message of a wrong name or a wrong password. */
export const INVALID_CREDENTIALS_MESSAGE = 'Name or password is incorrect.'

/** The message of a name inside its failure window. */
export const TOO_MANY_LOGIN_ATTEMPTS_MESSAGE =
  'Too many login attempts. Try again later.'

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000
const MILLISECONDS_PER_MINUTE = 60 * 1000
const AUTH_SCHEME = 'bearer'
const BEARER_HEADER_PATTERN = /^([A-Za-z]+) ([^ ]+)$/u

/** One issued authentication session, as the register and login answers carry it. */
export interface AuthSessionView {
  readonly token: string
  readonly expiresAt: string
  readonly user: User
}

/** The current session of one request, without the token value. */
export interface AuthSessionInfo {
  readonly user: User
  readonly expiresAt: string
}

/** One resolved request: the token, its stored hash, and its user. */
export interface ResolvedAuthSession {
  readonly token: string
  readonly tokenHash: string
  readonly expiresAt: string
  readonly user: User
}

/** The user operations that the authentication service needs. */
export interface AuthUserDirectory {
  /** Creates one human user and rejects a taken name. */
  createUser(name: string): Promise<User>
  /** Returns the human user of one trimmed name, without a case difference. */
  findHumanUserByName(name: string): User | undefined
  /** Returns one retained user, or `undefined`. */
  getUser(userId: string): User | undefined
}

/** Everything the authentication service reads and writes. */
export interface AuthServiceOptions {
  readonly users: AuthUserDirectory
  readonly credentials: CredentialRepository
  readonly tokens: AuthTokenRepository
  /** The clock of every token date and every failure window. */
  readonly clock: () => Date
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

/** Returns the lowercase hex SHA-256 of one token. */
export function hashAuthToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** Returns one new random token. */
export function createAuthToken(): string {
  return `${AUTH_TOKEN_PREFIX}${randomBytes(AUTH_TOKEN_RANDOM_BYTES).toString('base64url')}`
}

/** Returns the UTC date string at which one token issued now expires. */
export function authTokenExpiry(issuedAt: Date): string {
  return utcDateFromMillis(
    issuedAt.getTime() + AUTH_TOKEN_LIFETIME_DAYS * MILLISECONDS_PER_DAY,
  )
}

/**
 * Reads the token of one `Authorization` header. The scheme is compared without
 * a case difference, and the value needs exactly one space and the token form.
 */
export function readBearerToken(
  header: string | undefined,
): string | undefined {
  if (header === undefined) {
    return undefined
  }

  const match = BEARER_HEADER_PATTERN.exec(header.trim())
  if (match === null) {
    return undefined
  }

  const [, scheme, token] = match
  if (scheme.toLowerCase() !== AUTH_SCHEME || !AUTH_TOKEN_PATTERN.test(token)) {
    return undefined
  }

  return token
}

/**
 * The failed-login window of each name. The map holds at most
 * `MAX_LOGIN_FAILURE_NAME_COUNT` names, and a new name drops the oldest one. A
 * restart clears every window, because the map lives in memory.
 */
export class LoginThrottle {
  private readonly failures = new Map<string, number[]>()
  private readonly clock: () => Date

  constructor(clock: () => Date) {
    this.clock = clock
  }

  /** Answers the seconds to wait, or `undefined` while the window has room. */
  blockedSeconds(name: string): number | undefined {
    const now = this.clock().getTime()
    const recent = this.recentFailures(name.toLowerCase(), now)

    if (recent.length < MAX_LOGIN_FAILURE_COUNT) {
      return undefined
    }

    const windowStart = recent[0]
    const waitMs =
      windowStart +
      LOGIN_FAILURE_WINDOW_MINUTES * MILLISECONDS_PER_MINUTE -
      now

    return Math.max(1, Math.ceil(waitMs / 1000))
  }

  /** Records one failed login of one name. */
  recordFailure(name: string): void {
    const now = this.clock().getTime()
    const key = name.toLowerCase()
    const recent = this.recentFailures(key, now)
    recent.push(now)
    this.failures.delete(key)
    this.failures.set(key, recent)

    while (this.failures.size > MAX_LOGIN_FAILURE_NAME_COUNT) {
      const oldest = this.failures.keys().next()
      if (oldest.done === true) {
        return
      }

      this.failures.delete(oldest.value)
    }
  }

  /** Clears the window of one name. */
  reset(name: string): void {
    this.failures.delete(name.toLowerCase())
  }

  /** Returns the failures of one name that still sit inside the window. */
  private recentFailures(key: string, now: number): number[] {
    const windowMs = LOGIN_FAILURE_WINDOW_MINUTES * MILLISECONDS_PER_MINUTE
    const failures = this.failures.get(key) ?? []

    return failures.filter((instant) => now - instant < windowMs)
  }
}

/**
 * Issues and resolves authentication sessions. A missing, malformed, unknown,
 * or expired token is one `401` with the same message, so the answer states
 * nothing about the stored rows.
 */
export class AuthService {
  private readonly users: AuthUserDirectory
  private readonly credentials: CredentialRepository
  private readonly tokens: AuthTokenRepository
  private readonly clock: () => Date
  private readonly throttle: LoginThrottle
  private readonly logger: ILogger

  constructor(options: AuthServiceOptions) {
    this.users = options.users
    this.credentials = options.credentials
    this.tokens = options.tokens
    this.clock = options.clock
    this.throttle = new LoginThrottle(options.clock)
    this.logger = options.logger ?? createNoopLogger()
  }

  /** Deletes every token row that is already expired. */
  async sweepExpiredTokens(): Promise<void> {
    await this.tokens.deleteExpired(utcDateFromInstant(this.clock()))
  }

  /** Creates one user with a credential, then signs it in. */
  async register(name: string, password: string): Promise<AuthSessionView> {
    const user = await this.users.createUser(name)
    const passwordHash = await createPasswordHash(password)
    await this.credentials.saveHash(user.id, passwordHash)
    this.logger.info('User registered', { userId: user.id })

    return this.issueToken(user)
  }

  /** Checks one name and password, then signs the user in. */
  async login(name: string, password: string): Promise<AuthSessionView> {
    const normalizedName = name.trim()
    const waitSeconds = this.throttle.blockedSeconds(normalizedName)
    if (waitSeconds !== undefined) {
      throw new HttpError(
        HttpStatus.tooManyRequests429,
        TOO_MANY_LOGIN_ATTEMPTS_MESSAGE,
        { 'Retry-After': String(waitSeconds) },
      )
    }

    const user = this.users.findHumanUserByName(normalizedName)
    if (user === undefined || !(await this.passwordMatches(user, password))) {
      throw this.rejectLogin(normalizedName)
    }

    this.throttle.reset(normalizedName)
    this.logger.info('Login succeeded', { userId: user.id })

    return this.issueToken(user)
  }

  /** Revokes the session of one request. */
  async logout(header: string | undefined): Promise<void> {
    const authSession = await this.resolve(header)
    await this.tokens.delete(authSession.tokenHash)
    this.logger.info('Logout', { userId: authSession.user.id })
  }

  /** Returns the user and expiry of one request, without the token value. */
  async readSession(header: string | undefined): Promise<AuthSessionInfo> {
    const authSession = await this.resolve(header)

    return Object.freeze({
      user: authSession.user,
      expiresAt: authSession.expiresAt,
    })
  }

  /** Checks one password against the stored hash of one user. */
  private async passwordMatches(user: User, password: string): Promise<boolean> {
    const passwordHash = await this.credentials.findHash(user.id)

    return verifyPassword(password, passwordHash)
  }

  /** Builds the one rejection of a failed login and records it. */
  private rejectLogin(name: string): HttpError {
    this.throttle.recordFailure(name)
    this.logger.warn('Login failed', { userName: name })

    return new HttpError(
      HttpStatus.unauthorized401,
      INVALID_CREDENTIALS_MESSAGE,
      { 'WWW-Authenticate': 'Bearer' },
    )
  }

  /** Resolves one request, and answers `401` for a token that cannot be used. */
  async resolve(header: string | undefined): Promise<ResolvedAuthSession> {
    const token = readBearerToken(header)
    if (token === undefined) {
      throw this.unauthorized()
    }

    const tokenHash = hashAuthToken(token)
    const record = await this.tokens.findById(tokenHash)
    if (record === undefined) {
      throw this.unauthorized()
    }

    if (
      compareUtcDates(record.expiresAt, utcDateFromInstant(this.clock())) <= 0
    ) {
      await this.tokens.delete(tokenHash)
      throw this.unauthorized()
    }

    const user = this.users.getUser(record.userId)
    if (user === undefined) {
      throw this.unauthorized()
    }

    return Object.freeze({
      token,
      tokenHash,
      expiresAt: record.expiresAt,
      user,
    })
  }

  /** Resolves one request whose user must play a browser session. */
  async resolveHuman(header: string | undefined): Promise<ResolvedAuthSession> {
    const authSession = await this.resolve(header)
    if (authSession.user.type !== 'human') {
      throw new HttpError(
        HttpStatus.forbidden403,
        'An AI user cannot import a browser session.',
      )
    }

    return authSession
  }

  /** Writes one token row and returns the value that the answer carries. */
  private async issueToken(user: User): Promise<AuthSessionView> {
    const issuedAt = this.clock()
    const token = createAuthToken()
    const expiresAt = authTokenExpiry(issuedAt)

    await this.tokens.create({
      id: hashAuthToken(token),
      userId: user.id,
      createdAt: utcDateFromInstant(issuedAt),
      expiresAt,
    })

    return Object.freeze({ token, expiresAt, user })
  }

  /** Builds the one rejection that every unusable token answers. */
  private unauthorized(): HttpError {
    this.logger.warn('Authentication failed')

    return new HttpError(HttpStatus.unauthorized401, AUTH_REQUIRED_MESSAGE, {
      'WWW-Authenticate': 'Bearer',
    })
  }
}


