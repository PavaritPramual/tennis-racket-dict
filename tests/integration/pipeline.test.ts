import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runDiscovery } from '../../scripts/discover.ts'
import { runSync } from '../../scripts/sync.ts'
import { digest } from '../../scripts/source-files.ts'
import type { Feed } from '../../scripts/collect.ts'
import { inCluster } from './cluster.ts'
import { importBatch } from '../../src/lib/catalog/import.ts'
import { inspectQueue, reviewEvidence } from '../../src/lib/catalog/review.ts'
import { readSnapshot, saveSnapshot } from '../../src/lib/catalog/snapshot.ts'
import { readLocalReview } from '../../src/lib/catalog/local-review.ts'
import { swingweightReviews } from '../../src/lib/catalog/swingweight.ts'

const fixture = () => JSON.parse(readFileSync(new URL('../fixtures/intake.json',import.meta.url),'utf8'))
const decision = (...actions: unknown[]) => ({reviewer:'Synthetic reviewer',reason:'Unit evidence',actions})

test('collector intake closes a gap only after review and revocation reopens it',async t=>inCluster(async db=>{
  const root = mkdtempSync(join(tmpdir(),'racket-pipeline-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const snapshot = join(root,'private/local-review.json')
  const csv = join(root,'names.csv')
  writeFileSync(csv,'racquet_brands,racquet_models\nExample,Test Frame\n')
  const source = JSON.stringify({version:1,racquets:[{
    id:'arc',brand:'Example',model:'Test Frame',year:2024,specs:{
      headSizeSqIn:100,lengthIn:27,stringPattern:[16,19],unstrungWeightG:300,swingweight:321,
    },
  }]})
  const feed:Feed = {key:'stringbed',repo:'example/fixture',path:'data.json',version:'abc',
    publisher:'Fixture',provenance:'Test',licenseSha256:digest('Test'),sha256:digest(source)}
  const dir = join(root,'private/collection/stringbed-abc')
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'LICENSE'),'Test')
  writeFileSync(join(dir,'source.txt'),source)
  const sync = ()=>runSync(root,true,[feed])
  saveSnapshot(snapshot,await readLocalReview(db))
  await runDiscovery(root,[csv])
  assert.equal((await sync()).sourceRecords.unmatched,1)
  const manifest = JSON.parse(readFileSync(join(root,'private/collection/report.json'),'utf8'))
  const intake = JSON.parse(readFileSync(join(root,'private/collection',manifest.reports[0].intake),'utf8'))
  const batch = await importBatch(db,intake)
  assert.deepEqual(await importBatch(db,intake),{...batch,duplicate:true})
  assert.equal((await readLocalReview(db)).editions.length,0)
  assert.equal((await readSnapshot(db)).editions.length,0)

  const data = fixture()
  data.source.usage = 'candidate'
  const row = data.rows[0]
  row.claims.push({item:'length',field:'length',unit:'in',value:'27',condition:'unknown'},
    {item:'lab',field:'swingweight',unit:'kg·cm²',value:'318',condition:'strung'})
  const identity = await importBatch(db,data)
  const queue = await inspectQueue(db)
  const review = (...actions:unknown[])=>reviewEvidence(db,decision(...actions))
  const proof = queue.filter(q=>q.batch_id===identity.batchId && q.locator===row.locator)
  const create = proof.filter(q=>q.field==='identity').map(q=>({type:'create',claimId:q.claim_id}))
  const {created} = await review(...create)
  const editionId = created[0]!.editionId!
  const approve = (claimId:string)=>({type:'claim',editionId,claimId,decision:'approved'})
  await review({type:'batch',batchId:identity.batchId,status:'accepted'},
    {type:'row',rowId:proof[0]!.row_id,status:'matched'},
    {type:'rights',sourceId:identity.sourceId,status:'allowed'},
    ...proof.filter(q=>q.item_key!=='red').map(q=>approve(q.claim_id)),
    {type:'edition',editionId,decision:'approved',publicExport:true},
    {...approve(create[1]!.claimId),editionId:created[1]!.editionId},
    {type:'edition',editionId:created[1]!.editionId,decision:'approved',publicExport:false})
  saveSnapshot(snapshot,await readLocalReview(db))
  const proposal = await sync()
  assert.equal(proposal.discoveryNames?.ambiguous,1)
  assert.equal(proposal.sourceRecords.supported,1)
  assert.equal(proposal.possibleFields,2)
  assert.deepEqual((await readSnapshot(db)).editions.map(e=>e.editionId),[editionId])
  const claims = queue.filter(q=>q.batch_id===batch.batchId)
  await review({type:'batch',batchId:batch.batchId,status:'accepted'},
    {type:'row',rowId:claims[0]!.row_id,status:'matched'},...claims.map(q=>approve(q.claim_id)))
  const origins = swingweightReviews.parse([{editionId,condition:'strung',reviewer:'Fixture',
    reason:'Independent synthetic measurements',reports:[
      {origin:'factory',value:318,urls:[data.source.url]},
      {origin:'lab',value:321,urls:[intake.source.url]},
    ]}])
  const exported = async ()=>(await readSnapshot(db,origins)).editions[0]!
  assert.equal((await exported()).pattern,null)
  saveSnapshot(snapshot,await readLocalReview(db,origins))
  const filled = await sync()
  assert.equal(filled.leads,0)
  assert.equal(filled.withSwingweightRange,1)
  assert.equal((await sync()).changed,false)
  await review({type:'rights',sourceId:batch.sourceId,status:'allowed'})
  const approved = await exported()
  assert.deepEqual(approved.pattern,{mains:16,crosses:19})
  assert.deepEqual(approved.measurements.find(m=>m.field==='swingweight')?.range,
    {min:318,max:321,reports:2,median:null})
  await review({type:'rights',sourceId:batch.sourceId,status:'restricted'})
  assert.equal((await exported()).pattern,null)
  assert.equal((await exported()).measurements.find(m=>m.field==='swingweight')?.value,318)
  saveSnapshot(snapshot,await readLocalReview(db,origins))
  const reopened = await sync()
  assert.equal(reopened.possibleFields,2)
  assert.equal(reopened.withSwingweightRange,0)
}))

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

test('reviewed snapshot exposes only eligible evidence and keeps stable edition IDs', async () => inCluster(async db => {
  const review = (...actions: unknown[]) => reviewEvidence(db,decision(...actions))
  const approve = (editionId:string,claimId:string) => ({type:'claim',editionId,claimId,decision:'approved'})
  const accept = async (data: ReturnType<typeof fixture>) => {
    const {sourceId,batchId} = await importBatch(db,data)
    const queue = (await inspectQueue(db)).filter(q => q.batch_id===batchId)
    await review({type:'batch',batchId,status:'accepted'},{type:'rights',sourceId,status:'allowed'},
      ...[...new Set(queue.map(q => q.row_id))].map(rowId => ({type:'row',rowId,status:'matched'})))
    return {sourceId,queue}
  }
  const publish = async (data: ReturnType<typeof fixture>) => {
    const {queue,sourceId} = await accept(data)
    const {created} = await review(...queue.filter(q => q.field==='identity').map(q => ({type:'create',claimId:q.claim_id})))
    const ids = created.map(c => c.editionId!)
    for (const [index,editionId] of ids.entries()) {
      const identityId = queue.filter(q => q.field==='identity')[index]!.claim_id
      const applicable = queue.filter(q => q.field!=='identity' || q.claim_id===identityId)
      await review(...applicable.map(q => approve(editionId,q.claim_id)),
        {type:'edition',editionId,decision:'approved',publicExport:true})
    }
    return {ids,sourceId,queue}
  }
  await db.query('SET ROLE racket_snapshot_reader')
  await assert.rejects(db.query('SELECT * FROM staging_row'), /permission denied/)
  await assert.rejects(db.query('SELECT * FROM catalogue.evidence'), /permission denied/)
  await db.query('RESET ROLE')
  assert.equal((await readSnapshot(db)).editions.length,0)
  const demo = fixture()
  demo.rows[0].claims[0].value.variantKey = 'demo'
  demo.rows[0].claims[1].value.variantKey = 'demo'
  await publish(demo)
  assert.equal((await readSnapshot(db)).editions.length,0)
  assert.equal((await readLocalReview(db)).editions.length,0)

  const data = fixture()
  data.source = {...data.source,key:'synthetic-public',usage:'candidate'}
  const {ids,sourceId,queue} = await publish(data)
  const editionId = ids[0]!
  const first = async () => (await readSnapshot(db)).editions[0]!
  const snapshot = await readSnapshot(db)
  assert.deepEqual(snapshot.editions.map(e => e.editionId),ids)
  await review({type:'rights',sourceId,status:'pending'})
  assert.equal((await readSnapshot(db)).editions.length,0)
  assert.deepEqual((await readLocalReview(db)).editions.map(e=>e.editionId),ids)
  await review({type:'rights',sourceId,status:'allowed'})
  assert.deepEqual(snapshot.editions.map(e => e.productCodes),[['SYN-01'],['SYN-01']])
  assert.equal(snapshot.editions.filter(e => e.releaseYear===2025).length,1)
  assert.deepEqual(snapshot,await readSnapshot(db))
  assert.equal((await first()).price,null)
  assert.equal((await first()).measurements.length,2)

  const priceId = queue.find(q => q.field==='launch_price')!.claim_id
  await review({type:'price',editionId,claimId:priceId,decision:'approved'})
  assert.equal((await first()).price?.cents,19900)
  assert.equal((await first()).price?.label,'US launch MSRP')
  const {created} = await review({type:'image',editionId,sourceId,path:'/images/rackets/frame.webp',alt:'Synthetic frame'})
  const assetId = created[0]!.assetId
  assert.equal((await first()).images.length,0)
  await review({type:'asset',assetId,permission:'allowed',decision:'approved'})
  assert.equal((await first()).images.length,1)
  const local = await readLocalReview(db)
  assert.deepEqual(local.editions[0]!.images,[])
  assert.equal(local.editions[0]!.price,null)
  await review({type:'asset',assetId,permission:'restricted',decision:'approved'})
  assert.equal((await first()).images.length,0)

  const more = fixture()
  more.source = {...data.source,key:'supplement'}
  const price = more.rows[1].claims[0]
  more.rows = [{locator:'private-locator',claims:[
    {item:'extra',field:'weight',value:'299',unit:'g',condition:'unstrung'},
    {item:'other',field:'weight',value:'310',unit:'g',condition:'unknown'},
    {item:'one',field:'mains',value:16},{item:'two',field:'crosses',value:19},
    {...price,item:'foreign',currency:'JPY',country:'JP',amount:'77777'},
    {...price,item:'fallback',country:'CA',priceType:'launch'},
    {...price,item:'conflicting',amount:'201'},
  ]}]
  const supplement = await accept(more)
  const find = (item:string) => supplement.queue.find(q => q.item_key===item)!.claim_id
  await review(...supplement.queue.filter(q => q.item_key!=='conflicting').map(q => approve(editionId,q.claim_id)))
  const changed = await first()
  const weight = changed.measurements.find(m => m.condition==='unstrung')!
  assert.equal(weight.value,null)
  assert.equal(weight.status,'under_review')
  assert.equal(changed.measurements.find(m => m.condition==='strung')?.value,315)
  assert.equal(changed.measurements.find(m => m.condition==='unknown')?.value,310)
  assert.equal(changed.pattern,null)
  assert.equal((await readLocalReview(db)).editions[0]!.pattern,null)
  assert.equal(changed.price?.cents,19900)
  assert.doesNotMatch(JSON.stringify(changed),/private-locator|Synthetic reviewer|77777|JPY|row_id|raw_record/)
  await assert.rejects(review({type:'price',editionId,claimId:find('foreign'),decision:'approved'}))
  await review({type:'price',editionId,claimId:find('fallback'),decision:'approved'})
  assert.equal((await first()).price,null)
  await review({type:'price',editionId,claimId:priceId,decision:'approved'},approve(editionId,find('conflicting')))
  assert.equal((await first()).price,null)
  await review({...approve(editionId,find('conflicting')),decision:'rejected'},
    {...approve(editionId,find('extra')),decision:'rejected'})
  assert.equal((await first()).price?.cents,19900)
  assert.equal((await first()).measurements.find(m => m.condition==='unstrung')?.value,300)
  await review({...approve(editionId,priceId),decision:'rejected'})
  assert.equal((await first()).price,null)

  const origins = []
  const batches = []
  for (const [index,value] of [325,318,321].entries()) {
    const key = 'lab-'+index
    const url = 'https://example.invalid/'+key
    const batch = await accept({schemaVersion:1,source:{...data.source,key,url},
      rows:[{locator:'test',claims:[{item:key,field:'swingweight',condition:'strung',
        unit:'kg·cm²',value:String(value),sample:'private-frame'}]}]})
    const row = batch.queue[0]!
    assert.equal(row.swingweight.sample,'private-frame')
    await review(approve(editionId,row.claim_id))
    origins.push({origin:'private-origin-'+index,urls:[url],value})
    batches.push(batch)
  }
  const reviews = swingweightReviews.parse([{editionId,condition:'strung',reviewer:'private-reviewer',
    reason:'private-reason',reports:origins}])
  const swing = async ()=>(await readSnapshot(db,reviews)).editions[0]!.measurements.find(m=>m.field==='swingweight')!
  assert.equal((await first()).measurements.find(m=>m.field==='swingweight')?.status,'under_review')
  assert.deepEqual((await swing()).range,{reports:3,min:318,max:325,median:321})
  assert.doesNotMatch(JSON.stringify(await swing()),/private-/)
  await review({type:'rights',sourceId:batches[0]!.sourceId,status:'pending'})
  assert.deepEqual((await swing()).range,{reports:2,min:318,max:321,median:null})
  assert.doesNotMatch(JSON.stringify(await swing()),/lab-0/)
  const localSwing = (await readLocalReview(db,reviews)).editions[0]!.measurements.find(m=>m.field==='swingweight')
  assert.equal(localSwing?.range?.reports,3)
  await review({...approve(editionId,batches[1]!.queue[0]!.claim_id),decision:'rejected'})
  assert.equal((await swing()).value,321)
  assert.equal((await swing()).range,undefined)
  await review({...approve(editionId,queue.find(q => q.field==='identity')!.claim_id),decision:'rejected'})
  assert.deepEqual((await readSnapshot(db)).editions.map(e => e.editionId),[ids[1]])
  await review({type:'rights',sourceId,status:'restricted'})
  assert.equal((await readSnapshot(db)).editions.length,0)
  assert.equal((await readLocalReview(db)).editions.length,0)
}))
