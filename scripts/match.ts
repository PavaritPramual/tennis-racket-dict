import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { snapshotSchema } from '../src/lib/catalog/snapshot.ts'
import { createMatcher } from '../src/lib/catalog/matching.ts'
import type { collectSpecs } from '../src/lib/catalog/collect.ts'
import { verifiedCollection, type Feed } from './collect.ts'
import { digest, replaceFile } from './source-files.ts'

type RecordSpec = ReturnType<typeof collectSpecs>[number]
type Result = ReturnType<ReturnType<typeof createMatcher>>

function evidence({brand,model,modelYear,claims}:RecordSpec) {
  // Both collectors emit one pattern and at most one observation per field and condition.
  const reading = (field:'head_size'|'length'|'weight') => {
    const c = claims.find(c=>c.field===field &&
      (field!=='weight'||('condition' in c && c.condition==='unstrung')))
    return c ? Number(c.value) : undefined
  }
  const mains = claims.find(c=>c.field==='mains')
  const crosses = claims.find(c=>c.field==='crosses')
  return {brand,model,modelYear,head:reading('head_size'),length:reading('length'),
    weight:reading('weight'),pattern:mains && crosses ? mains.value+'x'+crosses.value : undefined}
}

function counts(rows:Result[]) {
  const totals = {supported:0,review:0,ambiguous:0,conflict:0,unmatched:0}
  for (const row of rows) totals[row.status]++
  return totals
}

export async function runMatching(root:string, sources?:readonly Feed[]) {
  const bytes = readFileSync(join(root,'private/local-review.json'))
  const {editions} = snapshotSchema.parse(JSON.parse(bytes.toString('utf8')))
  const {inputs,names,collectionSha256,discoverySha256} = await verifiedCollection(root,sources)
  const match = createMatcher(editions)
  const records = inputs.flatMap(({source,records})=>records.map(r=>({
    sourceKey:source.key,locator:r.id,...match(evidence(r)),
  })))
  const discovery = names.map(({brand,model,records})=>({
    records,...match({brand,model,modelYear:null}),
  }))
  const summary = {
    catalogueEditions:editions.length, sourceRecords:counts(records),
    supportedEditions:new Set(records.filter(r=>r.status==='supported').map(r=>r.proposedEditionId)).size,
    discoveryNames:discoverySha256 ? counts(discovery) : null,
  }
  const report = {
    schemaVersion:1,catalogueSha256:digest(bytes),collectionSha256,discoverySha256,summary,
    sources:inputs.map(({source,intake})=>({source,intake})),records,discovery,
  }
  const dir = join(root,'private/matching')
  mkdirSync(dir,{recursive:true})
  const output = join(dir,'report.json')
  const json = JSON.stringify(report,null,2) + '\n'
  const changed = !existsSync(output) || readFileSync(output,'utf8') !== json
  if (changed) replaceFile(output,json)
  return {output,changed,...summary}
}

if (import.meta.main) {
  try {
    if (process.argv.length > 2) throw new Error('Run data:match without arguments')
    console.log(await runMatching(join(import.meta.dirname,'..')))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Edition comparison failed')
    process.exitCode = 1
  }
}
