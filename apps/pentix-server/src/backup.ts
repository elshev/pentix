import { isExecutedModule } from './cli-entry.js'
import { loadPentixServerSettings } from './settings.js'
import { createStorageBackup } from './storage/backup.js'

async function main(): Promise<void> {
  const settings = loadPentixServerSettings()
  const { backupFile } = await createStorageBackup({
    dataFile: settings.dataFile,
    backupDirectory: settings.backupDirectory,
  })
  console.log(`PentixServer backup written to ${backupFile}`)
}

if (isExecutedModule(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
