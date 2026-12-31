import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inCluster } from './cluster.ts'
import { importBatch } from '../../src/lib/catalog/import.ts'
import { inspectQueue, reviewEvidence } from '../../src/lib/catalog/review.ts'

const fixture = () => JSON.parse(readFileSync(new URL('../fixtures/intake.json',import.meta.url),'utf8'))
const decision = (...actions: unknown[]) => ({reviewer:'Synthetic reviewer',reason:'Unit evidence',actions})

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

test('review is explicit, transactional and records revocations', async () => inCluster(async db => {
  await importBatch(db,fixture())
  const queue = await inspectQueue(db)
  assert.equal(queue.length,6)
  const claimId = queue.find(q => q.field === 'identity')!.claim_id
  const create = {type:'create',claimId}
  const {created} = await reviewEvidence(db,decision(create))
  const editionId = created[0]!.editionId
  await assert.rejects(reviewEvidence(db,decision(create)),/already linked/)
  const approve = {type:'claim',editionId,claimId,decision:'approved'}
  await assert.rejects(reviewEvidence(db,decision(approve,{type:'batch',batchId:'99',status:'accepted'})), /target/)
  assert.equal((await inspectQueue(db)).find(q => q.claim_id===claimId)!.decision,'pending')
  await reviewEvidence(db,decision(approve))
  await reviewEvidence(db,decision({...approve,decision:'rejected'}))
  assert.equal((await inspectQueue(db)).find(q => q.claim_id===claimId)!.decision,'rejected')
  assert.equal((await db.query('SELECT * FROM review_event')).rowCount,3)
  assert.equal((await db.query('SELECT public_export FROM edition')).rows[0].public_export,false)
  await assert.rejects(reviewEvidence(db,decision({type:'edition',editionId,decision:'pending',publicExport:true})))
}))
