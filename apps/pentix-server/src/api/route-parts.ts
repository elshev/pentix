/**
 * The parts that a route config repeats: the JSON content block of one schema
 * and the `{ message }` block of one rejection.
 *
 * One helper owns each block, so a route states its schema and its description
 * only. Every call builds a fresh object, so two routes never share one value.
 */
import { z } from '@hono/zod-openapi'

import { ErrorResponseSchema } from './schemas.js'

/** The content block of one JSON response or request body. */
export function jsonContent<T extends z.ZodType>(schema: T) {
  return Object.freeze({ 'application/json': { schema } })
}

/** The response block of one rejection, with its status-code description. */
export function errorResponse(description: string) {
  return Object.freeze({
    description,
    content: jsonContent(ErrorResponseSchema),
  })
}

/** The description of every route that needs a JSON body but did not get one. */
export const UNSUPPORTED_MEDIA_TYPE_DESCRIPTION =
  'A body was sent without a JSON content type.'
