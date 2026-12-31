import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inCluster } from './cluster.ts'
import { importBatch } from '../../src/lib/catalog/import.ts'

const fixture = () => JSON.parse(readFileSync(new URL('../fixtures/intake.json',import.meta.url),'utf8'))

test('real PostgreSQL intake, idempotence and rollback', async () => inCluster(async db => {
  const data = fixture()
  const batch = await importBatch(db,data)
  const again = await importBatch(db,data)
  assert.deepEqual(again,{...batch,duplicate:true})
  assert.equal((await db.query('SELECT * FROM claim')).rowCount,6)
  assert.equal((await db.query('SELECT * FROM staging_row')).rowCount,2)
  assert.equal((await db.query('SELECT * FROM edition')).rowCount,0)
  assert.equal((await db.query('SELECT rights_status FROM source')).rows[0].rights_status,'pending')
  data.source.usage = 'candidate'
  await assert.rejects(importBatch(db,data), /different metadata/)
  data.source.key = 'second'
  await db.query("ALTER TABLE staging_row ADD CONSTRAINT simulate_failure CHECK (locator <> 'sheet-2') NOT VALID")
  await assert.rejects(importBatch(db,data), /simulate_failure/)
  for (const [table,count] of [['source',1],['import_batch',1],['staging_row',2],['claim',6]]) {
    assert.equal((await db.query('SELECT * FROM '+table)).rowCount,count)
  }
  data.rows.pop()
  const next = await importBatch(db,data)
  assert.equal(next.duplicate,false)
  data.rows[0].claims[2].value = "Frame's new code"
  assert.notEqual((await importBatch(db,data)).batchId,next.batchId)
}))
