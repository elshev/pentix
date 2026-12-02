/** User value object and its factory. */
import type { DemoEngineId } from './demo-engine.js'
import { requireNonEmptyText } from './text.js'

/** What kind of player a user is. */
export type UserType = 'human' | 'ai'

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

