/** The values the PentixServer middleware stores on one Hono request context. */
export interface PentixAppEnv {
  Variables: {
    /** The correlation id of the request. The server or the client sets it. */
    correlationId: string
  }
}
