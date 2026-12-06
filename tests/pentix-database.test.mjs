import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

import {
  DEFAULT_DEMO_STARTING_LEVEL,
  createDemoSession,
  createPentixGame,
  encodeBoardLine,
  encodePieceIds,
  playDemoSession,
} from '#pentix/core'
import { createSqliteStorage, STORAGE_SCHEMA_VERSION } from '../apps/pentix-server/dist/storage/sqlite.js'

function tempDatabasePath() {
  const directory = mkdtempSync(path.join(tmpdir(), 'pentix-db-'))
  return {
    directory,
    dataFile: path.join(directory, 'pentix.db'),
  }
}

function columnsOf(database, table) {
  return new Set(
    database
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((row) => row.name),
  )
}

test('a new data file creates the current tables and starts empty', () => {
  const temp = tempDatabasePath()
  try {
    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    storage.close()

    const database = new DatabaseSync(temp.dataFile)
    try {
      for (const table of ['users', 'auth_tokens', 'games', 'game_sessions', 'high_scores']) {
        assert.ok(columnsOf(database, table).size > 0, table)
      }
      assert.ok(columnsOf(database, 'game_sessions').has('status'))
      assert.ok(columnsOf(database, 'game_sessions').has('statistics'))
      assert.equal(
        database.prepare('PRAGMA user_version').get().user_version,
        STORAGE_SCHEMA_VERSION,
      )
      for (const table of ['users', 'games', 'game_sessions', 'high_scores']) {
        assert.equal(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count, 0)
      }
    } finally {
      database.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('the one-time script migrates old AI and human rows', () => {
  const temp = tempDatabasePath()
  try {
    const game = createPentixGame({
      id: '018f0000-0000-7000-8000-000000000010',
      selectPieceId: () => 0,
    })
    const humanId = '018f0000-0000-7000-8000-000000000011'
    const aiId = '018f0000-0000-7000-8000-000000000012'
    const humanSessionId = '018f0000-0000-7000-8000-000000000013'
    const aiSessionId = '018f0000-0000-7000-8000-000000000014'

    const schema = new DatabaseSync(temp.dataFile)
    schema.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'human',
        engine_id TEXT,
        password_hash TEXT
      );
      CREATE TABLE games (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        board TEXT NOT NULL,
        available_piece_ids TEXT NOT NULL,
        piece_ids TEXT NOT NULL
      );
      CREATE TABLE game_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        game_id TEXT NOT NULL,
        level INTEGER,
        seed_column INTEGER,
        actions TEXT NOT NULL
      );
      CREATE TABLE high_scores (
        session_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        user_type TEXT NOT NULL,
        score INTEGER NOT NULL,
        achieved_at TEXT NOT NULL
      );
    `)
    schema
      .prepare('INSERT INTO users (id, name, type) VALUES (?, ?, ?)')
      .run(humanId, 'Ada', 'human')
    schema
      .prepare(
        'INSERT INTO users (id, name, type, engine_id) VALUES (?, ?, ?, ?)',
      )
      .run(aiId, 'Engine One', 'ai', 'engine-one')
    schema
      .prepare(
        `INSERT INTO games
           (id, name, width, height, board, available_piece_ids, piece_ids)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        game.id,
        game.name,
        game.board.width,
        game.board.height,
        encodeBoardLine(game.board),
        encodePieceIds(game.availablePieceIds),
        encodePieceIds(game.pieceIds),
      )
    schema
      .prepare(
        `INSERT INTO game_sessions
           (id, user_id, game_id, level, seed_column, actions)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(humanSessionId, humanId, game.id, null, null, 'H')

    const played = playDemoSession({
      engine: {
        id: 'engine-one',
        name: 'Engine One',
        description: '',
        plan: () => 'H',
      },
      game,
      session: createDemoSession({
        id: aiSessionId,
        userId: aiId,
        game,
        level: DEFAULT_DEMO_STARTING_LEVEL,
        seedColumn: 0,
      }),
    })
    schema
      .prepare(
        `UPDATE games
            SET width = ?, height = ?, board = ?, available_piece_ids = ?,
                piece_ids = ?
          WHERE id = ?`,
      )
      .run(
        played.game.board.width,
        played.game.board.height,
        encodeBoardLine(played.game.board),
        encodePieceIds(played.game.availablePieceIds),
        encodePieceIds(played.game.pieceIds),
        played.game.id,
      )
    schema
      .prepare(
        `INSERT INTO game_sessions
           (id, user_id, game_id, level, seed_column, actions)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        aiSessionId,
        aiId,
        game.id,
        played.log.level,
        played.log.seedColumn,
        played.log.pieces
          .map((piece) => piece.actions.replaceAll('T', ''))
          .join('|'),
      )
    schema.close()

    const run = spawnSync(
      process.execPath,
      ['scripts/migrate-db.mjs', temp.dataFile],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    assert.equal(run.status, 0, run.stderr)

    const database = new DatabaseSync(temp.dataFile)
    try {
      const sessionColumns = columnsOf(database, 'game_sessions')
      assert.ok(sessionColumns.has('status'))
      assert.ok(sessionColumns.has('statistics'))
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM users').get().count, 2)
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM game_sessions').get().count, 2)

      const human = database
        .prepare('SELECT * FROM game_sessions WHERE id = ?')
        .get(humanSessionId)
      assert.equal(human.actions, 'H')
      assert.equal(human.status, null)
      assert.equal(human.statistics, null)

      const ai = database
        .prepare('SELECT * FROM game_sessions WHERE id = ?')
        .get(aiSessionId)
      assert.equal(ai.actions, '')
      assert.equal(ai.status, 'game-over')
      assert.equal(JSON.parse(ai.statistics).score, played.session.statistics.score)
    } finally {
      database.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})
