/**
 * The server logger: a Pino instance that writes one JSON line to standard
 * output and to a rotating file.
 *
 * Every factory call opens a new file whose name starts with the UTC start
 * stamp, so a restart never appends to a running file. A line that would push
 * the file past its size cap opens the next stamped file, and the folder keeps
 * at most a fixed number of files of its own kind.
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  rmSync,
  writeSync,
} from 'node:fs'
import path from 'node:path'

import pino from 'pino'

import {
  LOG_LEVELS,
  utcDateFromInstant,
  utcInstantNow,
  type ILogger,
  type LogContext,
  type LogLevel,
} from '../../../packages/pentix-core/dist/index.js'

/** The size cap of one log file. */
export const DEFAULT_LOG_FILE_MAX_BYTES = 10 * 1024 * 1024

/** The number of files one kind keeps in the log directory. */
export const DEFAULT_LOG_FILE_MAX_COUNT = 14

/** One rotating file destination. */
export interface RotatingFileSink {
  write(line: string): void
  close(): void
}

export interface RotatingFileSinkOptions {
  /** The folder that holds the files. The sink creates it when it is missing. */
  readonly logDirectory: string
  /** The suffix of each name, for example `server.log`. */
  readonly fileName: string
  /** Clock that stamps each new file name. Defaults to the real clock. */
  readonly clock?: () => Date
  /** Size cap of one file. Defaults to `DEFAULT_LOG_FILE_MAX_BYTES`. */
  readonly maxFileBytes?: number
  /** Files kept per kind. Defaults to `DEFAULT_LOG_FILE_MAX_COUNT`. */
  readonly maxFileCount?: number
}

/** The UTC start stamp of a name, in `yyyyMMdd-HHmmss` form. */
export function logFileStamp(clock: () => Date): string {
  const utc = utcDateFromInstant(clock())

  return `${utc.slice(0, 4)}${utc.slice(5, 7)}${utc.slice(8, 10)}-${utc.slice(11, 13)}${utc.slice(14, 16)}${utc.slice(17, 19)}`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Splits `server.log` into the stem and the extension without the dot. */
function splitFileName(fileName: string): { stem: string; extension: string } {
  const parsed = path.parse(fileName)

  return {
    stem: parsed.name,
    extension: parsed.ext === '' ? 'log' : parsed.ext.slice(1),
  }
}

/** Opens one new file, then deletes the oldest files beyond the count cap. */
export function createRotatingFileSink(
  options: RotatingFileSinkOptions,
): RotatingFileSink {
  const logDirectory = path.resolve(options.logDirectory)
  const clock = options.clock ?? utcInstantNow
  const maxFileBytes = Math.max(
    1,
    options.maxFileBytes ?? DEFAULT_LOG_FILE_MAX_BYTES,
  )
  const maxFileCount = Math.max(
    1,
    options.maxFileCount ?? DEFAULT_LOG_FILE_MAX_COUNT,
  )
  const { stem, extension } = splitFileName(options.fileName)
  const namePattern = new RegExp(
    `^\\d{8}-\\d{6}-${escapeRegExp(stem)}(-\\d+)?\\.${escapeRegExp(extension)}$`,
  )

  mkdirSync(logDirectory, { recursive: true })

  let descriptor: number | undefined
  let currentBytes = 0

  /** Returns the first free name for one stamp. */
  function fileNameForStamp(stamp: string): string {
    const base = `${stamp}-${stem}`
    let name = `${base}.${extension}`
    let counter = 2
    while (existsSync(path.join(logDirectory, name))) {
      name = `${base}-${counter}.${extension}`
      counter += 1
    }

    return name
  }

  /** Deletes the oldest names of this kind beyond the count cap. */
  function retireOldFiles(): void {
    const names = readdirSync(logDirectory)
      .filter((name) => namePattern.test(name))
      .sort()
    const excess = names.length - maxFileCount
    if (excess <= 0) {
      return
    }

    for (const name of names.slice(0, excess)) {
      rmSync(path.join(logDirectory, name), { force: true })
    }
  }

  function openNextFile(): void {
    const name = fileNameForStamp(logFileStamp(clock))
    descriptor = openSync(path.join(logDirectory, name), 'a')
    currentBytes = 0
    retireOldFiles()
  }

  function closeCurrent(): void {
    if (descriptor === undefined) {
      return
    }

    closeSync(descriptor)
    descriptor = undefined
    currentBytes = 0
  }

  openNextFile()

  return Object.freeze({
    write(line: string): void {
      const lineBytes = Buffer.byteLength(line, 'utf8')
      // The first line of a file always lands, so one long line cannot loop.
      if (
        descriptor !== undefined &&
        currentBytes > 0 &&
        currentBytes + lineBytes > maxFileBytes
      ) {
        closeCurrent()
        openNextFile()
      }

      if (descriptor === undefined) {
        openNextFile()
      }

      writeSync(descriptor as number, line)
      currentBytes += lineBytes
    },
    close(): void {
      closeCurrent()
    },
  })
}

export interface PinoLoggerOptions extends RotatingFileSinkOptions {
  /** The `service` field of every line. */
  readonly service: string
  /** The lowest level that reaches a sink. Defaults to `readLogLevel()`. */
  readonly level?: LogLevel
  /** Writes each line to standard output as well. Defaults to `false`. */
  readonly writeToStdout?: boolean
}

/** Reads `PENTIX_LOG_LEVEL` and answers `info` for an absent or unknown value. */
export function readLogLevel(env: NodeJS.ProcessEnv = process.env): LogLevel {
  const configured = env.PENTIX_LOG_LEVEL?.trim().toLowerCase()

  return LOG_LEVELS.find((level) => level === configured) ?? 'info'
}

function toPinoError(value: unknown): Record<string, unknown> {
  if (value instanceof Error) {
    return {
      type: value.name,
      message: value.message,
      stack: value.stack,
    }
  }

  return { type: typeof value, message: String(value) }
}

/** A Pino logger that can also close its file destination. */
export interface PinoLogger extends ILogger {
  close(): void
}

/** Builds the server logger over the rotating sink. */
export function createPinoLogger(options: PinoLoggerOptions): PinoLogger {
  const sink = createRotatingFileSink(options)
  const targets: pino.StreamEntry[] = [{ stream: sink }]
  if (options.writeToStdout === true) {
    // The stdout write is synchronous, so a plain line that follows a record
    // keeps its place after that record instead of passing a buffered one.
    targets.push({ stream: pino.destination({ dest: 1, sync: true }) })
  }

  const pinoLogger = pino(
    {
      level: options.level ?? readLogLevel(),
      base: { service: options.service },
      messageKey: 'message',
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label: string) => ({ level: label }) },
      // The record carries its own error fields, so Pino must not reshape them.
      serializers: { err: (value: unknown) => value },
    },
    pino.multistream(targets),
  )

  let warned = false

  /** A sink failure cannot reach the caller. One warning states the failure. */
  function guard(write: () => void): void {
    try {
      write()
    } catch (error) {
      if (!warned) {
        warned = true
        console.warn('PentixServer log sink failed.', error)
      }
    }
  }

  function write(
    level: LogLevel,
    message: string,
    context?: LogContext,
  ): void {
    guard(() => {
      if (context === undefined) {
        pinoLogger[level](message)
        return
      }

      pinoLogger[level]({ context }, message)
    })
  }

  return Object.freeze({
    debug(message: string, context?: LogContext): void {
      write('debug', message, context)
    },
    info(message: string, context?: LogContext): void {
      write('info', message, context)
    },
    warn(message: string, context?: LogContext): void {
      write('warn', message, context)
    },
    error(message: string, error?: unknown, context?: LogContext): void {
      guard(() => {
        const fields: Record<string, unknown> = {}
        if (context !== undefined) {
          fields.context = context
        }
        if (error !== undefined) {
          fields.err = toPinoError(error)
        }

        pinoLogger.error(fields, message)
      })
    },
    close(): void {
      sink.close()
    },
  })
}

