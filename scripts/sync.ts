import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { keyFor } from '../src/lib/catalog/discovery.ts'
import { refreshCollection, type Feed } from './collect.ts'
import { writeMatches } from './match.ts'
import { readCatalogue, runQuality } from './quality.ts'
import { digest, encode, replaceFile } from './source-files.ts'

const hash = (value:unknown) => digest(JSON.stringify(value))
type Collection = Awaited<ReturnType<typeof refreshCollection>>
type Quality = ReturnType<typeof runQuality>['report']
type Matching = ReturnType<typeof writeMatches>['report']

function stateFor(catalogue:ReturnType<typeof readCatalogue>, collection:Collection, quality:Quality,
  matcherSha256:string, matchingSha256:string) {
  return {
    catalogueSha256:catalogue.catalogueSha256, collectionSha256:collection.collectionSha256,
    discoverySha256:collection.discoverySha256, qualitySha256:digest(encode(quality)),
    matcherSha256,matchingSha256,
    editions:catalogue.editions.map((e,i)=>({
      editionId:e.editionId,sha256:hash(e),facts:quality.rows[i]!.facts,
    })),
    records:collection.inputs.flatMap(({key,records})=>records.map(r=>({
      feed:key,locator:r.id,sha256:hash(r),
    }))),
    names:collection.names.map(({brand,model,records})=>({brand,model,occurrences:records.length})),
  }
}

type State = ReturnType<typeof stateFor>

function previousReport(output:string):{state:State,summary:unknown,leads:unknown,changes:unknown} | null {
  if (!existsSync(output)) return null
  const prior = JSON.parse(readFileSync(output,'utf8'))
  if (prior.schemaVersion!==1 || !prior.state || hash(prior.state)!==prior.stateSha256) {
    throw new Error('Invalid sync checkpoint. Restore the last successful private sync report.')
  }
  return prior
}

function changes<T>(before:T[],after:T[],key:(item:T)=>string) {
  const prior = new Map(before.map(item=>[key(item),item]))
  const added:T[] = []
  const changed:{before:T,after:T}[] = []
  for (const item of after) {
    const old = prior.get(key(item))
    if (!old) added.push(item)
    else if (JSON.stringify(old)!==JSON.stringify(item)) changed.push({before:old,after:item})
    prior.delete(key(item))
  }
  return {added,changed,removed:[...prior.values()]}
}

function compare(previous:State, next:State) {
  const editions = changes(previous.editions,next.editions,e=>e.editionId)
  const records = changes(previous.records,next.records,r=>JSON.stringify([r.feed,r.locator]))
  const names = changes(previous.names,next.names,n=>keyFor(n.brand,n.model))
  const fields = editions.changed.flatMap(({before,after})=>
    Object.keys(after.facts).filter(k=>before.facts[k]!==after.facts[k]).map(field=>({
      editionId:after.editionId,field,before:before.facts[field],after:after.facts[field],
    })))
  return {editions,fields,records,names}
}

// These are leads for review only. Neither a match nor a missing value authorises an import.
function leads(collection:Collection, matching:Matching, quality:Quality) {
  const gaps = new Map(quality.rows.map(row=>[row.editionId,new Set(row.missing)]))
  const bySource = new Map(collection.inputs.map(({source,records})=>[source.key,new Map(records.map(r=>[r.id,r]))]))
  return matching.records.flatMap(({status,proposedEditionId,sourceKey,locator})=>{
    if (status!=='supported' || !proposedEditionId) return []
    const missing = gaps.get(proposedEditionId)!
    const fields = new Set<string>()
    for (const claim of bySource.get(sourceKey)!.get(locator)!.claims) {
      const field = !('condition' in claim) ? 'pattern' :
        claim.condition==='unknown' ? claim.field : claim.field+':'+claim.condition
      if (missing.has(field)) fields.add(field)
    }
    return fields.size ? [{sourceKey,locator,proposedEditionId,fields:[...fields]}] : []
  })
}

export async function runSync(root:string, offline=true, feeds?:readonly Feed[]) {
  const dir = join(root,'private/sync')
  const output = join(dir,'report.json')
  const prior = previousReport(output)
  const previous = prior?.state
  const catalogue = readCatalogue(root)
  if (previous?.discoverySha256 && !existsSync(join(root,'private/discovery/report.json'))) {
    throw new Error('Missing previous discovery input. Rerun data:discover with the intended dataset.')
  }
  const collection = await refreshCollection(root,offline,feeds)
  const matcherSha256 = hash(['match.ts','../src/lib/catalog/matching.ts'].map(file=>
    digest(readFileSync(join(import.meta.dirname,file)))))
  const reuse = previous?.catalogueSha256===catalogue.catalogueSha256 && previous.matcherSha256===matcherSha256
  const matching = writeMatches(root,catalogue,collection,reuse ? previous.matchingSha256 : undefined)
  const quality = runQuality(root,catalogue)
  const state = stateFor(catalogue,collection,quality.report,matcherSha256,matching.matchingSha256)
  const stateSha256 = hash(state)
  const candidates = leads(collection,matching.report,quality.report)
  const summary = {
    ...quality.report.summary, ...matching.report.summary,
    leads:candidates.length, leadEditions:new Set(candidates.map(c=>c.proposedEditionId)).size,
    possibleFields:new Set(candidates.flatMap(c=>c.fields.map(f=>c.proposedEditionId+':'+f))).size,
  }
  const newState = !previous || hash(previous)!==stateSha256
  const changed = !prior || newState || hash([prior.summary,prior.leads])!==hash([summary,candidates])
  const delta = previous && newState ? compare(previous,state) : null
  if (changed) {
    const report = {schemaVersion:1,summary,leads:candidates,
      changes:newState ? delta : prior?.changes,stateSha256,state}
    mkdirSync(dir,{recursive:true})
    replaceFile(output,encode(report))
  }
  const counts = (group:{added:unknown[],changed:unknown[],removed:unknown[]})=>({
    added:group.added.length,changed:group.changed.length,removed:group.removed.length,
  })
  return {output,changed,baseline:!previous,...matching.work,...summary,
    changes:delta && {editions:counts(delta.editions),fields:delta.fields.length,
      records:counts(delta.records),names:counts(delta.names)}}
}

if (import.meta.main) {
  try {
    const {values} = parseArgs({options:{'fetch-missing':{type:'boolean'}}})
    console.log(await runSync(join(import.meta.dirname,'..'),!values['fetch-missing']))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Sync failed')
    process.exitCode = 1
  }
}
