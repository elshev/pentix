/** Request identity helpers shared by the route schemas and handlers. */
import { validate, version } from 'uuid'

import { HttpStatus, throwHttpErrorIf } from './http.js'

/** The UUIDv7 form: the layout, version `7`, and the RFC 4122 variant. */
export const UUID_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isUuidV7(value: string): boolean {
  return validate(value) && version(value) === 7
}

export function checkUuid(value: string, label: string): void {
  throwHttpErrorIf(
    !isUuidV7(value),
    HttpStatus.badRequest400,
    `${label} must be a UUIDv7 value.`,
  )
}
