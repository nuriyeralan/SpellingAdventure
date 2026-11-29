import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  queryReadOnlyTelemetry,
  validateReadOnlySql,
} from './telemetryQuery.ts'

test('allows SELECT and WITH queries', () => {
  assert.equal(validateReadOnlySql('SELECT 1;'), 'SELECT 1')
  assert.equal(
    validateReadOnlySql('WITH sample AS (SELECT 1 value) SELECT * FROM sample'),
    'WITH sample AS (SELECT 1 value) SELECT * FROM sample',
  )
})

test('rejects mutating and multi-statement SQL', () => {
  for (const sql of [
    'INSERT INTO events VALUES (1)',
    'UPDATE events SET value = 2',
    'DELETE FROM events',
    'CREATE TABLE private_data(value)',
    'DROP TABLE events',
    'PRAGMA table_info(events)',
    'SELECT 1; DELETE FROM events',
  ]) {
    assert.throws(() => validateReadOnlySql(sql))
  }
})

test('authorizer blocks mutation hidden inside a WITH statement', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'telemetry-query-'))
  const databasePath = path.join(directory, 'telemetry.db')
  const database = new DatabaseSync(databasePath)
  database.exec('CREATE TABLE events(value INTEGER); INSERT INTO events VALUES (1)')
  database.close()
  try {
    assert.deepEqual(
      queryReadOnlyTelemetry(databasePath, 'SELECT value FROM events'),
      { rows: [{ value: 1 }], truncated: false },
    )
    assert.throws(() =>
      queryReadOnlyTelemetry(
        databasePath,
        'WITH removed AS (DELETE FROM events RETURNING value) SELECT * FROM removed',
      ),
    )
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
