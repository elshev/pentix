/** The guard that runs a module only when Node started that file. */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Answers true when the process started the file behind `moduleUrl`. */
export function isExecutedModule(moduleUrl: string): boolean {
  const executedPath = process.argv[1]
  if (executedPath === undefined) {
    return false
  }

  return path.resolve(executedPath) === fileURLToPath(moduleUrl)
}
