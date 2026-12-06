/** Reads and replaces the one settings document of a user. */
import { createNoopLogger, type ILogger, type UserSettings } from '#pentix/core'

import type { UserSettingsRepository } from './storage/repositories.js'

/** The stored default: an empty document means every default setting. */
export const EMPTY_USER_SETTINGS: UserSettings = Object.freeze({})

/** The repository and logger that the settings service reads. */
export interface UserSettingsServiceOptions {
  readonly repository: UserSettingsRepository
  /** The server logger. Defaults to a logger that writes nothing. */
  readonly logger?: ILogger
}

/**
 * Answers the stored settings of one user, or the empty document when the user
 * stored none. A replace writes the validated document and answers it, so the
 * caller never reads the row twice.
 */
export class UserSettingsService {
  private readonly repository: UserSettingsRepository
  private readonly logger: ILogger

  constructor(options: UserSettingsServiceOptions) {
    this.repository = options.repository
    this.logger = options.logger ?? createNoopLogger()
  }

  async read(userId: string): Promise<UserSettings> {
    return (await this.repository.findByUserId(userId)) ?? EMPTY_USER_SETTINGS
  }

  async replace(userId: string, settings: UserSettings): Promise<UserSettings> {
    await this.repository.save(userId, settings)
    this.logger.info('User settings replaced', { userId })
    return settings
  }
}
