/** URL assembly shared by the startup report and the console banner. */

/**
 * Joins one path to a base URL without a doubled slash, so a base URL that ends
 * with `/` and one that does not both answer the same address.
 */
export function absoluteUrl(baseUrl: string, path: string): string {
  return `${baseUrl.trim().replace(/\/+$/u, '')}${path}`
}
