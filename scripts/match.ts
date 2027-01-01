import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readCatalogue } from './quality.ts'
import { createMatcher } from '../src/lib/catalog/matching.ts'
import type { collectSpecs } from '../src/lib/catalog/collect.ts'
import { verifiedCollection, type Feed } from './collect.ts'
import { digest, encode, save } from './source-files.ts'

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
  const catalogue = readCatalogue(root)
  const {output,changed,report} = writeMatches(root,catalogue,await verifiedCollection(root,sources))
  return {output,changed,...report.summary}
}

// Reuse only the comparison, never a previous source key, locator or CSV row number.
function readCache(output:string, hash?:string) {
  const cache = new Map<string,Result>()
  if (!hash || !existsSync(output)) return cache
  const bytes = readFileSync(output)
  if (digest(bytes)!==hash) return cache
  const {records,discovery} = JSON.parse(bytes.toString('utf8')) as {records:Result[],discovery:Result[]}
  for (const {input,normalised,status,proposedEditionId,comparisons} of [...records,...discovery]) {
    cache.set(JSON.stringify(input),{input,normalised,status,proposedEditionId,comparisons})
  }
  return cache
}

export function writeMatches(root:string, {editions,catalogueSha256}:ReturnType<typeof readCatalogue>,
  {inputs,names,collectionSha256,discoverySha256}:Awaited<ReturnType<typeof verifiedCollection>>, hash?:string) {
  const dir = join(root,'private/matching')
  const output = join(dir,'report.json')
  const cache = readCache(output,hash)
  let matcher:ReturnType<typeof createMatcher> | undefined
  const work = {reused:0,compared:0}
  function match(input:Result['input']) {
    const previous = cache.get(JSON.stringify(input))
    if (previous) {
      work.reused++
      return previous
    }
    work.compared++
    matcher ??= createMatcher(editions)
    return matcher(input)
  }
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
    schemaVersion:1,catalogueSha256,collectionSha256,discoverySha256,summary,
    sources:inputs.map(({source,intake})=>({source,intake})),records,discovery,
  }
  mkdirSync(dir,{recursive:true})
  const json = encode(report)
  const changed = save(output,json)
  return {output,changed,report,work,matchingSha256:digest(json)}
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
