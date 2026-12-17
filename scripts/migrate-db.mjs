/**
 * One-time local database migration.
 *
 * The server creates the current tables and performs no schema repair. Run this
 * script after `npm run backup:server` when a local data file predates the
 * current table shape.
 */
import { DatabaseSync } from 'node:sqlite'

import {
  decodeBoardLine,
  decodePieceIds,
  expandCompactDemoSessionLog,
  replayPentixGameSession,
  toGameSessionResult,
} from '#pentix/core'
import { loadPentixServerSettings } from '../apps/pentix-server/dist/settings.js'
import { encodeSessionStatistics } from '../apps/pentix-server/dist/storage/session-statistics.js'

const dataFile =
  process.argv[2] ?? process.env.PENTIX_DATA_FILE ?? loadPentixServerSettings().dataFile

const database = new DatabaseSync(dataFile)

function tableExists(table) {
  return (
    database
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(table) !== undefined
  )
}

function columnsOf(table) {
  return new Set(
    database
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((row) => row.name),
  )
}

function addColumn(table, column, sql) {
  if (columnsOf(table).has(column)) {
    return false
  }
  database.exec(sql)
  return true
}

function addColumnIfTable(table, column, sql) {
  return tableExists(table) && addColumn(table, column, sql)
}

function readGame(row) {
  return Object.freeze({
    id: row.game_row_id,
    name: row.game_name,
    board: decodeBoardLine(row.game_width, row.game_height, row.game_board),
    availablePieceIds: decodePieceIds(row.game_available_piece_ids),
    pieceIds: decodePieceIds(row.game_piece_ids),
  })
}

function sessionLog(row, game) {
  const segments = row.actions.length === 0 ? [] : row.actions.split('|')
  const level = row.level ?? undefined
  const seedColumn = row.seed_column ?? undefined

  if (level !== undefined || seedColumn !== undefined) {
    return expandCompactDemoSessionLog(
      {
        sessionId: row.id,
        userId: row.user_id,
        gameId: row.game_id,
        ...(level === undefined ? {} : { level }),
        ...(seedColumn === undefined ? {} : { seedColumn }),
        pieces: segments,
      },
      game,
    )
  }

  return Object.freeze({
    sessionId: row.id,
    userId: row.user_id,
    gameId: row.game_id,
    pieces: Object.freeze(
      segments.map((actions, index) =>
        Object.freeze({ pieceId: game.pieceIds[index], actions }),
      ),
    ),
  })
}

const added = []
if (
  addColumn('users', 'type', "ALTER TABLE users ADD COLUMN type TEXT NOT NULL DEFAULT 'human'")
) {
  added.push('users.type')
}
if (addColumn('users', 'engine_id', 'ALTER TABLE users ADD COLUMN engine_id TEXT')) {
  added.push('users.engine_id')
}
if (
  addColumn(
    'users',
    'password_hash',
    'ALTER TABLE users ADD COLUMN password_hash TEXT',
  )
) {
  added.push('users.password_hash')
}
if (
  addColumn(
    'users',
    'is_admin',
    'ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0',
  )
) {
  added.push('users.is_admin')
}
if (
  addColumn(
    'game_sessions',
    'status',
    'ALTER TABLE game_sessions ADD COLUMN status TEXT',
  )
) {
  added.push('game_sessions.status')
}
if (
  addColumn(
    'game_sessions',
    'statistics',
    'ALTER TABLE game_sessions ADD COLUMN statistics TEXT',
  )
) {
  added.push('game_sessions.statistics')
}
if (
  addColumnIfTable(
    'user_settings',
    'updated',
    'ALTER TABLE user_settings ADD COLUMN updated TEXT',
  )
) {
  added.push('user_settings.updated')
}

const rows = database
  .prepare(
    `SELECT s.id, s.user_id, s.game_id, s.level, s.seed_column, s.actions,
            s.status, s.statistics,
            u.type AS user_type,
            g.id AS game_row_id, g.name AS game_name,
            g.width AS game_width, g.height AS game_height,
            g.board AS game_board,
            g.available_piece_ids AS game_available_piece_ids,
            g.piece_ids AS game_piece_ids
       FROM game_sessions AS s
       JOIN users AS u ON u.id = s.user_id
       JOIN games AS g ON g.id = s.game_id
      ORDER BY s.rowid`,
  )
  .all()

const update = database.prepare(
  'UPDATE game_sessions SET actions = ?, status = ?, statistics = ? WHERE id = ?',
)

let converted = 0
database.exec('BEGIN IMMEDIATE')
try {
  for (const row of rows) {
    if (row.user_type !== 'ai') {
      continue
    }

    if (row.statistics !== null) {
      update.run('', row.status, row.statistics, row.id)
      continue
    }

    const game = readGame(row)
    const log = sessionLog(row, game)
    const session = replayPentixGameSession(log, game)
    const result = toGameSessionResult(session, {
      ...(row.level === null ? {} : { level: row.level }),
      ...(row.seed_column === null ? {} : { seedColumn: row.seed_column }),
    })
    update.run(
      '',
      result.status,
      encodeSessionStatistics(result.statistics),
      row.id,
    )
    converted += 1
  }
  database.exec('COMMIT')
} catch (error) {
  database.exec('ROLLBACK')
  database.close()
  throw error
}

database.close()

console.log(
  JSON.stringify(
    {
      dataFile,
      addedColumns: added,
      convertedAiResults: converted,
    },
    null,
    2,
  ),
)
