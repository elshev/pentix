/**
 * The plain-text startup banner of the server console. The banner states the
 * listening URL and the two documentation URLs, so a reader finds them without
 * a search through the JSON records.
 */

/** The values that one banner names. */
export interface StartupBannerOptions {
  /** The listening URL, for example `http://127.0.0.1:3100`. */
  readonly url: string
  /** The path of the browser API console. */
  readonly apiReferencePath: string
  /** The path of the OpenAPI document. */
  readonly apiDocumentPath: string
}

/** The width of the rule above and below the URLs. */
const BANNER_RULE_WIDTH = 72

/** Joins one path to the listening URL without a doubled slash. */
function joinUrl(url: string, path: string): string {
  return `${url.trim().replace(/\/+$/u, '')}${path}`
}

/**
 * Builds the banner lines in their print order. The banner holds no JSON, so the
 * standard output keeps one JSON object per record line beside it.
 */
export function startupBannerLines(
  options: StartupBannerOptions,
): readonly string[] {
  const rule = '='.repeat(BANNER_RULE_WIDTH)

  return Object.freeze([
    rule,
    `PentixServer listens on ${options.url}`,
    `API reference (Swagger UI): ${joinUrl(options.url, options.apiReferencePath)}`,
    `OpenAPI document: ${joinUrl(options.url, options.apiDocumentPath)}`,
    rule,
  ])
}
