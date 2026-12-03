/** User value object and its factory. */
import type { DemoEngineId } from './demo-engine.js'
import { requireNonEmptyText } from './text.js'

/** What kind of player a user is: the value of every user type, in one list. */
export const USER_TYPES = ['human', 'ai'] as const

/** What kind of player a user is. */
export type UserType = (typeof USER_TYPES)[number]

/**
 * The user types in stored-table order: the alphabetical order that a SQL read
 * returns, so an in-memory read and a stored read answer the same order.
 */
export const USER_TYPES_BY_TABLE: readonly UserType[] = Object.freeze(
  [...USER_TYPES].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
)

/** Answers true when the value is one of the user types. */
export function isUserType(value: unknown): value is UserType {
  return USER_TYPES.some((type) => type === value)
}

export interface User {
  readonly id: string
  readonly name: string
  readonly type: UserType
  /** The demo engine an AI user belongs to. Absent on a human user. */
  readonly engineId?: DemoEngineId
}

export interface CreateUserOptions {
  readonly id: string
  readonly name: string
  /** Defaults to `human`. */
  readonly type?: UserType
  readonly engineId?: DemoEngineId
}

export function createUser(options: CreateUserOptions): User {
  const engineId =
    options.engineId === undefined
      ? undefined
      : requireNonEmptyText(options.engineId, 'User engineId')

  return Object.freeze({
    id: requireNonEmptyText(options.id, 'User id'),
    name: requireNonEmptyText(options.name, 'User name'),
    type: options.type ?? 'human',
    ...(engineId === undefined ? {} : { engineId }),
  })
}

