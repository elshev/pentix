/**
 * Demo engine benchmark runner.
 *
 * The runner reads the frozen suite, plays every case with each selected
 * engine, and appends one dated entry to the result file of that engine. The
 * suite and the result files live under `benchmarks/demo-engine/`.
 *
 * The pure helpers are exported, so a unit test can check the argument parser,
 * the comment rule, and the title facts without git or the file system.
 */
import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import {
  demoEngineRegistry,
  formatDemoBenchmarkEntry,
  formatDemoBenchmarkHeader,
  formatDemoBenchmarkTitle,
  runDemoBenchmarkSuite,
  utcDateFromMillis,
  utcMillisNow,
  validateDemoBenchmarkSuite,
} from '#pentix/core'

const ENGINE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const OPTION_KEYS = Object.freeze({
  '--engine-dir': 'engineDir',
  '--branch': 'branch',
  '--comment': 'comment',
  '--date': 'date',
})

const USAGE = `Usage: node scripts/demo-benchmark.mjs [options]

Options:
  --engine-dir <path>  Play every *-demo-engine.js module in this folder
  --branch <name>      Use this branch name in the entry title
  --comment <text>     Use this comment in the entry title
  --date <YYYY-MM-DD>  Use this UTC day in the entry title
  --help               Print this text
`

/** True when Node started this file, as `cli-entry.ts` does. */
function isExecutedModule(moduleUrl) {
  const executedPath = process.argv[1]
  if (executedPath === undefined) {
    return false
  }

  return path.resolve(executedPath) === fileURLToPath(moduleUrl)
}

/** Parses the command line and answers the options. */
export function parseArguments(argv) {
  const options = {
    engineDir: undefined,
    branch: undefined,
    comment: undefined,
    date: undefined,
    help: false,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--help') {
      options.help = true
      continue
    }
    const key = OPTION_KEYS[argument]
    if (key === undefined) {
      throw new Error(`Unknown option '${argument}'.`)
    }
    const value = argv[index + 1]
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`Option '${argument}' needs a value.`)
    }
    options[key] = value
    index += 1
  }

  return Object.freeze(options)
}

/**
 * Builds the comment of one entry title: the tip commit subject with a leading
 * `<branch>. ` or `<branch> ` removed. A subject that starts with another task
 * key stays whole.
 */
export function commentFromSubject(subject, branch) {
  const text = subject.trim()
  for (const prefix of [`${branch}. `, `${branch} `]) {
    if (text.startsWith(prefix)) {
      const comment = text.slice(prefix.length).trim()
      return comment.length > 0 ? comment : text
    }
  }

  return text
}

/**
 * Builds the three title facts from the options and the git values.
 * Each option wins over its git value, and `millis` is the UTC run instant.
 */
export function resolveTitleFacts(input) {
  const branch =
    input.branchOption ??
    (input.gitBranch !== undefined && input.gitBranch.length > 0
      ? input.gitBranch
      : undefined)
  if (branch === undefined) {
    throw new Error('Demo benchmark branch is unknown. Pass --branch.')
  }

  const comment =
    input.commentOption ??
    commentFromSubject(input.gitSubject ?? '', branch)
  if (comment.length === 0) {
    throw new Error('Demo benchmark comment is unknown. Pass --comment.')
  }

  const date =
    input.dateOption ?? utcDateFromMillis(input.millis).slice(0, 10)

  return Object.freeze({ date, branch, comment })
}

/** Reads the repository root from the script location. */
function repositoryRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
}

/** Returns one trimmed git output line, or an empty string on failure. */
function gitOutput(repoRoot, args) {
  const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' })
  if (result.error !== undefined) {
    return ''
  }
  if (result.status !== 0) {
    return ''
  }

  return result.stdout.trim()
}

/** The one folder that holds the suite and every result file. */
function resultsFolder(repoRoot) {
  return path.join(repoRoot, 'benchmarks', 'demo-engine')
}

/** Reads and validates the frozen suite from the repository. */
function readSuite(repoRoot) {
  const suitePath = path.join(resultsFolder(repoRoot), 'suite.json')
  return validateDemoBenchmarkSuite(
    JSON.parse(readFileSync(suitePath, 'utf8')),
  )
}

/** Loads every demo engine module of one built engine folder. */
async function loadEngineModules(folder) {
  const names = readdirSync(folder)
    .filter((name) => name.endsWith('-demo-engine.js'))
    .sort()
  if (names.length === 0) {
    throw new Error(`No demo engine modules in '${folder}'.`)
  }

  const engines = []
  for (const fileName of names) {
    const module = await import(
      pathToFileURL(path.join(folder, fileName)).href
    )
    if (typeof module.id !== 'string' || !ENGINE_ID_PATTERN.test(module.id)) {
      throw new Error(
        `Demo engine module '${fileName}' must export a kebab-case id.`,
      )
    }
    engines.push(
      Object.freeze({
        id: module.id,
        name: module.name,
        description: module.description,
        provider: module.provider,
        plan: module.plan,
      }),
    )
  }

  return engines
}

/** Resolves the engine list from the registry or from `--engine-dir`. */
async function resolveEngines(engineDir) {
  if (engineDir === undefined) {
    return demoEngineRegistry.list()
  }

  return loadEngineModules(path.resolve(process.cwd(), engineDir))
}

/** Builds the entry title from the options, git, and the UTC clock. */
function readTitle(repoRoot, options) {
  return formatDemoBenchmarkTitle(
    resolveTitleFacts({
      branchOption: options.branch,
      commentOption: options.comment,
      dateOption: options.date,
      gitBranch: gitOutput(repoRoot, ['branch', '--show-current']),
      gitSubject: gitOutput(repoRoot, ['log', '-1', '--format=%s']),
      millis: utcMillisNow(),
    }),
  )
}

async function main() {
  const options = parseArguments(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(USAGE)
    return
  }

  const repoRoot = repositoryRoot()
  const suite = readSuite(repoRoot)
  const engines = await resolveEngines(options.engineDir)
  const title = readTitle(repoRoot, options)
  const folder = resultsFolder(repoRoot)
  mkdirSync(folder, { recursive: true })

  for (const engine of engines) {
    const result = runDemoBenchmarkSuite(engine, suite)
    const entry = formatDemoBenchmarkEntry(title, result)
    const filePath = path.join(folder, `${engine.id}.md`)
    if (existsSync(filePath)) {
      appendFileSync(filePath, `\n${entry}`, 'utf8')
    } else {
      writeFileSync(
        filePath,
        `${formatDemoBenchmarkHeader(engine)}\n\n${entry}`,
        'utf8',
      )
    }
    process.stdout.write(
      `${engine.id}: ${result.totals.totalScore} points, ${result.totals.totalClearedLineCount} lines, ${result.totals.totalPlacedPieceCount} pieces\n`,
    )
  }

  process.stdout.write(`Appended ${engines.length} entries for ${title}.\n`)
}

if (isExecutedModule(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    )
    process.exitCode = 1
  })
}

