import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runCollection, type Feed } from '../../scripts/collect.ts'
import { runDiscovery } from '../../scripts/discover.ts'
import { runMatching } from '../../scripts/match.ts'
import { digest, download } from '../../scripts/source-files.ts'
import { parseBatch } from '../../src/lib/catalog/input.ts'

const notice = 'Fixture notice'
const body = JSON.stringify({version:1,racquets:[
  {id:'arc',brand:'Alder',model:'Arc',year:2024,specs:{headSizeSqIn:100,lengthIn:27,stringPattern:[16,19]}},
  {id:'plus',brand:'Alder',model:'Arc+',specs:{headSizeSqIn:100,lengthIn:27.5,stringPattern:[16,19]}},
]})
const feed:Feed = {key:'stringbed',repo:'example/fixture',publisher:'Fixture',version:'abc',
  path:'specs.json',sha256:digest(body),licenseSha256:digest(notice),provenance:'Test'}

function workspace(t:TestContext) {
  const root = mkdtempSync(join(tmpdir(),'racket-collect-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const fetch = t.mock.method(globalThis,'fetch',async (url:string, opts:RequestInit)=>{
    assert.equal(opts.redirect,'error')
    assert(opts.signal)
    return new Response(url.endsWith('/LICENSE') ? notice : body)
  })
  return {root,fetch,folder:join(root,'private/collection/stringbed-abc')}
}

test('collect once, retain notice, compare offline and keep candidate batches isolated',async t=>{
  const {root,fetch,folder} = workspace(t)
  await assert.rejects(runCollection(root,true,[feed]),/Missing offline/)
  assert.equal(fetch.mock.callCount(),0)
  const first = await runCollection(root,false,[feed])
  assert.equal(first.matchedNames,null)
  assert.equal(fetch.mock.callCount(),2)
  assert.equal(readFileSync(join(folder,'LICENSE'),'utf8'),notice)
  const csv = join(root,'fixture.csv')
  writeFileSync(csv,'racquet_brands,racquet_models\nAlder,Arc\nALDER,arc\n')
  await runDiscovery(root,[csv,'--without-catalogue'])
  const result = await runCollection(root,true,[feed])
  assert.equal(result.changed,true)
  assert.equal(result.matchedNames,1)
  const [report] = JSON.parse(readFileSync(result.output,'utf8')).reports
  assert.deepEqual(report.candidates.map((c:{discoveryRecords:number[]})=>c.discoveryRecords),[[2,3],[]])
  const batch = parseBatch(JSON.parse(readFileSync(join(root,'private/collection',report.intake),'utf8')))
  assert.equal(batch.source.usage,'candidate')
  assert.equal(batch.rows.length,2)
  assert.equal((await runCollection(root,false,[feed])).changed,false)
  assert.equal(fetch.mock.callCount(),2)
  assert.equal(readdirSync(folder).length,3)
  assert.deepEqual(readdirSync(root).sort(),['fixture.csv','private'])
})

test('licence check precedes the data request and corrupt inputs cannot replace a report',async t=>{
  const {root,fetch,folder} = workspace(t)
  await assert.rejects(runCollection(root,false,[{...feed,licenseSha256:digest('changed')}]),/Checksum/)
  assert.equal(fetch.mock.callCount(),1)
  const first = await runCollection(root,false,[feed])
  const valid = readFileSync(first.output)
  const bad = {...feed,version:'def',sha256:digest('changed')}
  await assert.rejects(runCollection(root,false,[feed,bad]),/Checksum/)
  writeFileSync(join(folder,'source.txt'),'corrupt')
  await assert.rejects(runCollection(root,true,[feed]),/Checksum/)
  assert.deepEqual(readFileSync(first.output),valid)
})

test('reject HTTP failures and enforce the streaming size cap',async t=>{
  const mock = t.mock.method(globalThis,'fetch',async ()=>new Response(null,{status:429}))
  await assert.rejects(download('https://example.invalid/data'),/HTTP 429/)
  mock.mock.mockImplementation(async ()=>new Response(new Uint8Array(4*1024*1024+1)))
  await assert.rejects(download('https://example.invalid/data'),/exceeds/)
})

test('offline matching traces both queues and preserves the previous report on invalid input',async t=>{
  const {root,fetch} = workspace(t)
  const csv = join(root,'fixture.csv')
  writeFileSync(csv,'racquet_brands,racquet_models\nAlder,Arc\nAlder,Arc Plus\n')
  await runDiscovery(root,[csv,'--without-catalogue'])
  const manifest = (await runCollection(root,false,[feed])).output
  const snapshot = join(root,'private/local-review.json')
  const source = {url:'https://example.invalid/racket',credit:null}
  const edition = {
    editionId:'7',variantId:'4',brand:'Alder',family:'Arc',model:'Arc',color:'Navy',
    releaseYear:2024,editionName:null,limitedStatus:'standard',aliases:[],productCodes:[],
    pattern:{mains:16,crosses:19},patternSources:[source],patternUnderReview:false,
    measurements:[{field:'length',unit:'in',condition:'unknown',value:27,status:'verified',sources:[source]}],
    source,images:[],price:null,
  }
  const input = JSON.stringify({schemaVersion:1,editions:[edition,{...edition,editionId:'8',model:'Arc+'}]})
  writeFileSync(snapshot,input)
  const first = await runMatching(root,[feed])
  const prior = readFileSync(first.output,'utf8')
  const report = JSON.parse(prior)
  assert.equal(first.supportedEditions,1)
  assert.equal(first.discoveryNames?.review,2)
  assert.deepEqual(report.discovery[1].records,[3])
  assert.equal(report.discovery[1].proposedEditionId,'8')
  assert.equal(report.records[0].locator,'arc')
  assert.equal(report.records[0].proposedEditionId,'7')
  assert.equal(report.records[1].status,'conflict')
  assert.deepEqual(report.records[1].comparisons[0].differences.length,{observed:27.5,expected:27})
  assert.equal((await runMatching(root,[feed])).changed,false)
  assert.equal(readFileSync(snapshot,'utf8'),input)
  const batch = join(root,'private/collection',report.sources[0].intake)
  const original = readFileSync(batch)
  writeFileSync(batch,'{}')
  await assert.rejects(runMatching(root,[feed]),/Collection differs/)
  writeFileSync(batch,original)
  writeFileSync(manifest,'{}')
  await assert.rejects(runMatching(root,[feed]),/Collection differs/)
  writeFileSync(snapshot,'{}')
  await assert.rejects(runMatching(root,[feed]),{name:'ZodError'})
  assert.equal(readFileSync(first.output,'utf8'),prior)
  assert.equal(fetch.mock.callCount(),2)
})
