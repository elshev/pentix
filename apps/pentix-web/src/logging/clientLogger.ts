/**
 * The one browser logger of the page.
 *
 * One document has one logger, so a module value is the right scope. `main.tsx`
 * and the game hooks import this value, and `Sentry` attaches its sink here in
 * a later change.
 */
import {
  clientLogEndpoint,
  configuredClientLogOrigin,
} from './endpoint.ts'
import { createBrowserLogger } from './logger.ts'

export const clientLogger = createBrowserLogger({
  endpoint: clientLogEndpoint(configuredClientLogOrigin()),
})
