/** Reads and replaces the one settings document of a user. */
import {
  createNoopLogger,
  utcDateFromInstant,
  utcInstantNow,
  type ILogger,
  type UserSettings,
  type UserSettingsSnapshot,
} from '#pentix/core'

import type { UserSettingsRepository } from './storage/repositories.js'

/** The stored default: an empty document means every default setting. */
export const EMPTY_USER_SETTINGS: UserSettings = Object.freeze({})

/** The default snapshot of a user who stored no settings row. */
const EMPTY_USER_SETTINGS_SNAPSHOT: UserSettingsSnapshot = Object.freeze({
  settings: EMPTY_USER_SETTINGS,
  updated: null,
})

/** The repository, clock, and logger that the settings service reads. */
export interface UserSettingsServiceOptions {
  readonly repository: UserSettingsRepository
  /** The clock of the stored update time. Defaults to the real UTC clock. */
  readonly clock?: () => Date
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

/**
 * Answers the stored settings of one user, or the empty snapshot when the user
 * stored none. A replace writes the validated document with the current UTC
 * date and answers the stored snapshot, so the caller never reads the row twice.
 */
export class UserSettingsService {
  private readonly repository: UserSettingsRepository
  private readonly clock: () => Date
  private readonly logger: ILogger

  constructor(options: UserSettingsServiceOptions) {
    this.repository = options.repository
    this.clock = options.clock ?? utcInstantNow
    this.logger = options.logger ?? createNoopLogger()
  }

  async read(userId: string): Promise<UserSettingsSnapshot> {
    return (
      (await this.repository.findByUserId(userId)) ??
      EMPTY_USER_SETTINGS_SNAPSHOT
    )
  }

  async replace(
    userId: string,
    settings: UserSettings,
  ): Promise<UserSettingsSnapshot> {
    const snapshot: UserSettingsSnapshot = Object.freeze({
      settings,
      updated: utcDateFromInstant(this.clock()),
    })

    await this.repository.save(userId, snapshot)
    this.logger.info('User settings replaced', { userId })
    return snapshot
  }
}
