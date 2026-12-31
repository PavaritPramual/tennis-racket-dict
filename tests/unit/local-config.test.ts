import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { pathToFileURL } from 'node:url'
import { parseEnv } from 'node:util'
import { createLocalConfig } from '../../src/lib/local-config.ts'

const template = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8')

function target(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'racket-config-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return pathToFileURL(join(dir, '.env'))
}

test('generates independent local configurations with the documented defaults', t => {
  const first = target(t)
  const other = target(t)
  assert.equal(createLocalConfig(template, first), 'created')
  createLocalConfig(template.replaceAll('\n', '\r\n'), other, '5433')
  const a = parseEnv(readFileSync(first, 'utf8'))
  const b = parseEnv(readFileSync(other, 'utf8'))
  assert.equal(a.POSTGRES_DB, 'tennis_racket_dict')
  assert.equal(a.POSTGRES_USER, 'racket_admin')
  assert.equal(a.POSTGRES_PORT, '5432')
  assert.equal(b.POSTGRES_PORT, '5433')
  assert.ok(/^[a-f0-9]{64}$/.test(a.POSTGRES_PASSWORD ?? ''))
  assert.ok(a.POSTGRES_PASSWORD !== b.POSTGRES_PASSWORD)
})

test('keeps an existing file byte for byte, even when a port is supplied', t => {
  const file = target(t)
  writeFileSync(file, 'local settings\r\n')
  assert.equal(createLocalConfig(template, file, '5433'), 'kept')
  assert.equal(readFileSync(file, 'utf8'), 'local settings\r\n')
})

test('rejects invalid host ports before writing anything', t => {
  const file = target(t)
  for (const value of ['', '0', '65536', '5.5', '5432:5432', '1e3']) {
    assert.throws(() => createLocalConfig(template, file, value), /host port/)
  }
  assert.equal(createLocalConfig(template, file, '65535'), 'created')
})

test('rejects a missing or pre-filled password field', t => {
  const file = target(t)
  for (const value of ['', 'POSTGRES_PASSWORD=example']) {
    const invalid = template.replace(/^POSTGRES_PASSWORD=$/m, value)
    assert.throws(() => createLocalConfig(invalid, file), /Invalid .env.example/)
  }
  assert.equal(createLocalConfig(template, file), 'created')
})
