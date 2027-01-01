import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runCollection, type Feed } from '../../scripts/collect.ts'
import { runDiscovery } from '../../scripts/discover.ts'
import { runMatching } from '../../scripts/match.ts'
import { runSync } from '../../scripts/sync.ts'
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

function catalogueFixture() {
  const source = {url:'https://example.invalid/racket',credit:null}
  const edition = {
    editionId:'7',variantId:'4',brand:'Alder',family:'Arc',model:'Arc',color:'Navy',
    releaseYear:2024,editionName:null,limitedStatus:'standard',aliases:[],productCodes:[],
    pattern:{mains:16,crosses:19},patternSources:[source],patternUnderReview:false,
    measurements:[{field:'length',unit:'in',condition:'unknown',value:27,status:'verified',sources:[source]}],
    source,images:[],price:null,
  }
  return JSON.stringify({schemaVersion:1,editions:[edition,{...edition,editionId:'8',model:'Arc+'}]})
}

test('offline matching traces both queues and preserves the previous report on invalid input',async t=>{
  const {root,fetch} = workspace(t)
  const csv = join(root,'fixture.csv')
  writeFileSync(csv,'racquet_brands,racquet_models\nAlder,Arc\nAlder,Arc Plus\n')
  await runDiscovery(root,[csv,'--without-catalogue'])
  const manifest = (await runCollection(root,false,[feed])).output
  const snapshot = join(root,'private/local-review.json')
  const input = catalogueFixture()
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

async function syncFixture(t:TestContext) {
  const env = workspace(t)
  const csv = join(env.root,'fixture.csv')
  writeFileSync(csv,'racquet_brands,racquet_models\nAlder,Arc\nAlder,Arc Plus\n')
  await runDiscovery(env.root,[csv,'--without-catalogue'])
  const file = (stage:string)=>join(env.root,'private',stage,'report.json')
  const snapshot = join(env.root,'private/local-review.json')
  writeFileSync(snapshot,catalogueFixture())
  const run = ()=>runSync(env.root,true,[feed])
  return {...env,csv,file,snapshot,run}
}

test('offline sync reuses matches, retains provenance and detects additions, changes and removals',async t=>{
  const {root,fetch,run,csv,file,snapshot} = await syncFixture(t)
  await assert.rejects(run(),/Missing offline/)
  assert.equal(fetch.mock.callCount(),0)
  const first = await runSync(root,false,[feed])
  assert.equal(first.baseline,true)
  assert.equal(first.compared,4)
  assert.equal(first.leads,1)
  const report = ()=>JSON.parse(readFileSync(first.output,'utf8'))
  assert.deepEqual(report().leads[0].fields,['head_size'])
  assert.equal(report().changes,null)
  const times = ()=>['collection','matching','quality','sync'].map(s=>statSync(file(s),{bigint:true}).mtimeNs)
  const prior = times()
  const repeat = await run()
  assert.equal(repeat.reused,4)
  assert.equal(repeat.compared,0)
  assert.equal(repeat.changed,false)
  assert.deepEqual(times(),prior)
  assert.equal(fetch.mock.callCount(),2)

  const next = JSON.parse(body)
  next.racquets[0].specs.headSizeSqIn = 98
  next.racquets[1].id = 'new'
  const data = JSON.stringify(next)
  const revised = {...feed,version:'def',sha256:digest(data)}
  fetch.mock.mockImplementation(async (url:string)=>new Response(url.endsWith('LICENSE') ? notice : data))
  const updated = await runSync(root,false,[revised])
  assert.equal(updated.compared,1)
  assert.equal(updated.reused,3)
  assert.deepEqual(updated.changes?.records,{added:1,changed:1,removed:1})
  assert.equal(report().changes.records.changed[0].after.locator,'arc')
  const matches = ()=>JSON.parse(readFileSync(file('matching'),'utf8'))
  assert.equal(matches().records[1].locator,'new')
  assert.equal(matches().records[1].sourceKey,'stringbed-def')
  const replay = ()=>runSync(root,true,[revised])
  assert.equal((await replay()).changed,false)
  assert.equal(report().changes.records.removed[0].locator,'plus')
  writeFileSync(csv,'racquet_brands,racquet_models\nAlder,Arc Plus\nAlder,Storm\n')
  await runDiscovery(root,[csv])
  const names = await replay()
  assert.deepEqual(names.changes?.names,{added:1,changed:0,removed:1})
  assert.equal(names.compared,1)
  assert.deepEqual(matches().discovery[0].records,[2])

  const catalogue = JSON.parse(catalogueFixture())
  catalogue.editions.pop()
  catalogue.editions[0].measurements[0].value = 26
  writeFileSync(snapshot,JSON.stringify(catalogue))
  const refresh = await replay()
  assert.equal(refresh.compared,4)
  assert.equal(refresh.leads,0)
  assert.equal(report().changes.editions.removed[0].editionId,'8')
  assert.deepEqual(report().changes.fields,[{editionId:'7',field:'length',before:'27 in',after:'26 in'}])
  assert.equal(matches().records[0].status,'conflict')
  assert.equal(fetch.mock.callCount(),4)
  assert.deepEqual(readdirSync(root).sort(),['fixture.csv','private'])
})

test('a failed feed cannot advance sync, other feeds still run and corrupt matches are rebuilt',async t=>{
  const {root,fetch,run,file,snapshot,folder} = await syncFixture(t)
  const {output} = await runSync(root,false,[feed])
  const original = readFileSync(output)
  const manifest = readFileSync(file('collection'))
  const bad = {...feed,version:'bad',licenseSha256:digest('wrong')}
  await assert.rejects(runSync(root,false,[bad,{...feed,version:'next'}]),/stringbed@bad: Checksum/)
  assert.equal(fetch.mock.callCount(),5)
  assert.deepEqual(readFileSync(file('collection')),manifest)
  writeFileSync(file('matching'),'{}')
  const rebuilt = await run()
  assert.equal(rebuilt.compared,4)
  assert.equal(JSON.parse(readFileSync(file('matching'),'utf8')).records.length,2)
  writeFileSync(snapshot,'{}')
  await assert.rejects(run(),{name:'ZodError'})
  writeFileSync(snapshot,catalogueFixture())
  writeFileSync(join(folder,'source.txt'),'corrupt')
  await assert.rejects(run(),/Checksum mismatch/)
  assert.deepEqual(readFileSync(output),original)
  assert.deepEqual(readFileSync(file('collection')),manifest)
  writeFileSync(output,'{}')
  await assert.rejects(run(),/Invalid sync checkpoint/)
  assert.equal(readFileSync(output,'utf8'),'{}')
})
