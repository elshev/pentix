/**
 * The one read of a Vite build value. A test runs without Vite, so every read
 * happens at call time and an absent environment answers a default.
 */

/** The part of `import.meta.env` that this client reads. */
type BrowserEnv = Readonly<Record<string, string | undefined>> | undefined

/** The one cast of `import.meta.env`. */
function browserEnv(): BrowserEnv {
  return import.meta.env as unknown as BrowserEnv
}

/**
 * Reads one `VITE_` build value. An absent or empty value answers an empty
 * string.
 */
export function readEnv(name: string): string {
  return browserEnv()?.[name]?.trim() ?? ''
}

/** True only in a development build. A test without Vite answers `false`. */
export function readBuildMode(): boolean {
  const devMode: unknown = browserEnv()?.DEV

  return devMode === 'true' || devMode === true
}
