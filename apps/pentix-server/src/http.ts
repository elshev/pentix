import type { ContentfulStatusCode } from 'hono/utils/http-status'

export class HttpError extends Error {
  readonly statusCode: ContentfulStatusCode
  /** Response headers that the answer carries beside its body. */
  readonly headers: Readonly<Record<string, string>>

  constructor(
    statusCode: ContentfulStatusCode,
    message: string,
    headers: Readonly<Record<string, string>> = {},
  ) {
    super(message)
    this.name = 'HttpError'
    this.statusCode = statusCode
    this.headers = headers
  }
}

export const HttpStatus = {
  ok200: 200,
  created201: 201,
  accepted202: 202,
  noContent204: 204,
  badRequest400: 400,
  unauthorized401: 401,
  forbidden403: 403,
  notFound404: 404,
  conflict409: 409,
  unsupportedMediaType415: 415,
  tooManyRequests429: 429,
  internalServerError500: 500,
} as const


export function throwHttpErrorIf(
  condition: boolean,
  statusCode: ContentfulStatusCode,
  message: string,
): void {
  if (condition) {
    throw new HttpError(statusCode, message)
  }
}

/**
 * Builds the one rejection of a missing entity, such as
 * `User 018f… was not found.`. The label names the entity kind.
 */
export function notFoundFor(label: string, id: string): HttpError {
  return new HttpError(HttpStatus.notFound404, `${label} ${id} was not found.`)
}
