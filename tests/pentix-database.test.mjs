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
  createUser,
  encodeBoardLine,
  encodePieceIds,
  playDemoSession,
} from '#pentix/core'
import { createSqliteStorage, STORAGE_SCHEMA_VERSION } from '../apps/pentix-server/dist/storage/sqlite.js'
import { StorageError } from '../apps/pentix-server/dist/storage/errors.js'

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
      for (const table of ['users', 'auth_tokens', 'user_settings', 'games', 'game_sessions', 'high_scores']) {
        assert.ok(columnsOf(database, table).size > 0, table)
      }
      assert.ok(columnsOf(database, 'game_sessions').has('status'))
      assert.ok(columnsOf(database, 'game_sessions').has('statistics'))
      assert.ok(columnsOf(database, 'user_settings').has('settings'))
      assert.ok(columnsOf(database, 'user_settings').has('updated'))
      assert.equal(
        database.prepare('PRAGMA user_version').get().user_version,
        STORAGE_SCHEMA_VERSION,
      )
      for (const table of ['users', 'games', 'game_sessions', 'high_scores', 'user_settings']) {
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

test('a version 3 file gains the user settings table', async () => {
  // The file predates the admin column, so the migration script runs first.
  const temp = tempDatabasePath()
  const userId = '018f0000-0000-7000-8000-000000000021'

  try {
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
      PRAGMA user_version = 3;
    `)
    schema
      .prepare('INSERT INTO users (id, name, type) VALUES (?, ?, ?)')
      .run(userId, 'Ada', 'human')
    schema.close()

    const run = spawnSync(
      process.execPath,
      ['scripts/migrate-db.mjs', temp.dataFile],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    assert.equal(run.status, 0, run.stderr)

    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      const users = await storage.users.load()
      assert.equal(users.users.length, 1)
      assert.equal(users.users[0].name, 'Ada')
      assert.equal(users.users[0].isAdmin, false)
      assert.equal(
        await storage.userSettings.findByUserId(userId),
        undefined,
      )
    } finally {
      storage.close()
    }

    const database = new DatabaseSync(temp.dataFile)
    try {
      assert.ok(columnsOf(database, 'user_settings').has('settings'))
      assert.ok(columnsOf(database, 'user_settings').has('updated'))
      assert.ok(columnsOf(database, 'users').has('is_admin'))
      assert.equal(
        database.prepare('PRAGMA user_version').get().user_version,
        6,
      )
      assert.equal(
        database.prepare('SELECT COUNT(*) AS count FROM user_settings').get()
          .count,
        0,
      )
    } finally {
      database.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('the migration script adds the settings update column', async () => {
  const temp = tempDatabasePath()
  const userId = '018f0000-0000-7000-8000-000000000024'

  try {
    const schema = new DatabaseSync(temp.dataFile)
    schema.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'human',
        engine_id TEXT,
        password_hash TEXT
      );
      CREATE TABLE user_settings (
        user_id TEXT PRIMARY KEY,
        settings TEXT NOT NULL DEFAULT '{}'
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
      PRAGMA user_version = 4;
    `)
    schema
      .prepare('INSERT INTO users (id, name, type) VALUES (?, ?, ?)')
      .run(userId, 'Ada', 'human')
    schema
      .prepare('INSERT INTO user_settings (user_id, settings) VALUES (?, ?)')
      .run(userId, '{"game":{"startingLevel":3}}')
    schema.close()

    const run = spawnSync(
      process.execPath,
      ['scripts/migrate-db.mjs', temp.dataFile],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    assert.equal(run.status, 0, run.stderr)

    const database = new DatabaseSync(temp.dataFile)
    try {
      assert.ok(columnsOf(database, 'user_settings').has('updated'))
      assert.ok(columnsOf(database, 'users').has('is_admin'))
      assert.equal(
        database
          .prepare('SELECT COUNT(*) AS count FROM user_settings')
          .get().count,
        1,
      )
    } finally {
      database.close()
    }

    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      assert.deepEqual(await storage.userSettings.findByUserId(userId), {
        settings: { game: { startingLevel: 3 } },
        updated: null,
      })
      assert.equal((await storage.users.findById(userId)).isAdmin, false)
    } finally {
      storage.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('a stored settings value outside a JSON object fails the read', async () => {
  const temp = tempDatabasePath()
  const userId = '018f0000-0000-7000-8000-000000000022'

  try {
    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    storage.close()

    const database = new DatabaseSync(temp.dataFile)
    database
      .prepare('INSERT INTO user_settings (user_id, settings) VALUES (?, ?)')
      .run(userId, '[]')
    database.close()

    const reopened = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await assert.rejects(
        () => reopened.userSettings.findByUserId(userId),
        StorageError,
      )
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('a stored update time outside the UTC form fails the read', async () => {
  const temp = tempDatabasePath()
  const userId = '018f0000-0000-7000-8000-000000000025'

  try {
    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    storage.close()

    const database = new DatabaseSync(temp.dataFile)
    database
      .prepare(
        'INSERT INTO user_settings (user_id, settings, updated) VALUES (?, ?, ?)',
      )
      .run(userId, '{}', '2026-12-08T10:00:00')
    database.close()

    const reopened = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await assert.rejects(
        () => reopened.userSettings.findByUserId(userId),
        StorageError,
      )
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('a settings write leaves the user row unchanged', async () => {
  const temp = tempDatabasePath()
  const user = createUser({
    id: '018f0000-0000-7000-8000-000000000023',
    name: 'Ada',
    type: 'human',
  })
  const passwordHash = 'scrypt$16384$8$1$salt$key'

  try {
    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {

test('a user admin flag survives a SQLite round trip', async () => {
  const temp = tempDatabasePath()
  const user = createUser({
    id: '018f0000-0000-7000-8000-000000000025',
    name: 'Root',
    isAdmin: true,
  })

  try {
    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await storage.users.create(user)
    } finally {
      storage.close()
    }

    const database = new DatabaseSync(temp.dataFile)
    try {
      assert.equal(
        database.prepare('SELECT is_admin FROM users WHERE id = ?').get(user.id)
          .is_admin,
        1,
      )
      assert.equal(
        database.prepare('PRAGMA user_version').get().user_version,
        6,
      )
    } finally {
      database.close()
    }

    const reopened = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      assert.deepEqual(await reopened.users.load(), { users: [user] })
      assert.equal((await reopened.users.findById(user.id)).isAdmin, true)
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('a stored admin flag outside 0 and 1 fails the read', async () => {
  const temp = tempDatabasePath()
  const user = createUser({
    id: '018f0000-0000-7000-8000-000000000026',
    name: 'Ada',
  })

  try {
    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await storage.users.create(user)
    } finally {
      storage.close()
    }

    const database = new DatabaseSync(temp.dataFile)
    try {
      database.prepare('UPDATE users SET is_admin = 2 WHERE id = ?').run(user.id)
    } finally {
      database.close()
    }

    const reopened = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await assert.rejects(() => reopened.users.load(), StorageError)
      await assert.rejects(() => reopened.users.findById(user.id), StorageError)
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

test('the migration script adds the admin column to a version 5 file', async () => {
  const temp = tempDatabasePath()
  const userId = '018f0000-0000-7000-8000-000000000027'

  try {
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
        actions TEXT NOT NULL,
        status TEXT,
        statistics TEXT
      );
      CREATE TABLE user_settings (
        user_id TEXT PRIMARY KEY,
        settings TEXT NOT NULL DEFAULT '{}',
        updated TEXT
      );
      PRAGMA user_version = 5;
    `)
    schema
      .prepare('INSERT INTO users (id, name, type) VALUES (?, ?, ?)')
      .run(userId, 'Ada', 'human')
    schema.close()

    const run = spawnSync(
      process.execPath,
      ['scripts/migrate-db.mjs', temp.dataFile],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    assert.equal(run.status, 0, run.stderr)
    const report = JSON.parse(run.stdout)
    assert.deepEqual(report.addedColumns, ['users.is_admin'])

    const database = new DatabaseSync(temp.dataFile)
    try {
      assert.ok(columnsOf(database, 'users').has('is_admin'))
      assert.equal(
        database.prepare('SELECT is_admin FROM users WHERE id = ?').get(userId)
          .is_admin,
        0,
      )
    } finally {
      database.close()
    }

    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      assert.equal((await storage.users.findById(userId)).isAdmin, false)
    } finally {
      storage.close()
    }

    const after = new DatabaseSync(temp.dataFile)
    try {
      assert.equal(after.prepare('PRAGMA user_version').get().user_version, 6)
    } finally {
      after.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})

      await storage.users.create(user)
      await storage.credentials.saveHash(user.id, passwordHash)
      await storage.userSettings.save(user.id, {
        settings: { game: { startingLevel: 4 } },
        updated: '2026-12-08T10:00:00.000Z',
      })
    } finally {
      storage.close()
    }

    const database = new DatabaseSync(temp.dataFile)
    try {
      const row = database
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(user.id)
      assert.equal(row.name, 'Ada')
      assert.equal(row.type, 'human')
      assert.equal(row.engine_id, null)
      assert.equal(row.password_hash, passwordHash)

      const settings = database
        .prepare('SELECT settings, updated FROM user_settings WHERE user_id = ?')
        .get(user.id)
      assert.deepEqual(JSON.parse(settings.settings), {
        game: { startingLevel: 4 },
      })
      assert.equal(settings.updated, '2026-12-08T10:00:00.000Z')
    } finally {
      database.close()
    }
  } finally {
    rmSync(temp.directory, { recursive: true, force: true })
  }
})
