import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { API_DOCUMENT_PATH, API_REFERENCE_PATH } from './api/docs.js'
import { createPinoLogger } from './logging.js'
import { startPentixServer } from './server.js'
import { loadPentixServerSettings } from './settings.js'
import { startupBannerLines } from './startup-banner.js'
import { createSqliteStorage } from './storage/sqlite.js'

async function main(): Promise<void> {
  const settings = loadPentixServerSettings()
  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory: settings.logDirectory,
    fileName: 'server.log',
    writeToStdout: true,
  })
  const clientLogger = createPinoLogger({
    service: 'pentix-web',
    logDirectory: settings.logDirectory,
    fileName: 'client.log',
    writeToStdout: true,
  })
  const storage = createSqliteStorage({
    dataFile: settings.dataFile,
    logger,
  })
  const { url } = await startPentixServer({
    context: { storage, logger, clientLogger },
  })

  logger.info('PentixServer bootstrap listening', { url })
  logger.info('PentixServer API reference', {
    path: API_REFERENCE_PATH,
    url: `${url}${API_REFERENCE_PATH}`,
  })
  logger.info('PentixServer OpenAPI document', {
    path: API_DOCUMENT_PATH,
    url: `${url}${API_DOCUMENT_PATH}`,
  })
  logger.info('PentixServer app settings', {
    settingsFile: settings.settingsFile,
  })
  logger.info('PentixServer data file', { dataFile: settings.dataFile })
  logger.info('PentixServer backup directory', {
    backupDirectory: settings.backupDirectory,
  })
  logger.info('PentixServer log directory', {
    logDirectory: settings.logDirectory,
  })

  // The banner repeats the two documentation URLs in plain text, so a reader
  // finds them without a search through the JSON records above it.
  const bannerLines = startupBannerLines({
    url,
    apiReferencePath: API_REFERENCE_PATH,
    apiDocumentPath: API_DOCUMENT_PATH,
  })
  process.stdout.write(`\n${bannerLines.join('\n')}\n\n`)
}

const executedPath = process.argv[1]
const currentPath = fileURLToPath(import.meta.url)

if (executedPath && path.resolve(executedPath) === currentPath) {
  main().catch((error) => {
    console.error('Failed to start PentixServer bootstrap.')
    console.error(error)
    process.exitCode = 1
  })
}
