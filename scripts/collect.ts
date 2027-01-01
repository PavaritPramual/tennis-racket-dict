import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { z } from 'zod'
import { collectSpecs, type Collector } from '../src/lib/catalog/collect.ts'
import { discover, keyFor } from '../src/lib/catalog/discovery.ts'
import { parseBatch, type Batch } from '../src/lib/catalog/input.ts'
import { digest, download, readSource, replaceFile } from './source-files.ts'

export type Feed = {
  key:Collector, repo:string, publisher:string, version:string, path:string,
  sha256:string, licenseSha256:string, provenance:string,
}

// Additions and revision changes need a source, licence and field review.
const feeds:Feed[] = [
  {
    key:'stringbed', repo:'simplesessions/stringbed', publisher:'Charles Kihe',
    version:'3f6854d87c1107ae5fe29baaddd797e84ea7a9ab', path:'assets/catalog.json',
    sha256:'2d1874509fd1e943eed84e07555decb9f0d4e918a6e99e6921012dc491032f10',
    licenseSha256:'82bc9b84fc9b4ae25cb829a96eb92abf0aa23e7277916bda0b6186ec2c41ba7c',
    provenance:'Model catalogue. Verify physical specifications against primary evidence.',
  },
  {
    key:'pj-cup', repo:'pj-cup/racket', publisher:'PJ Cup',
    version:'6476f090801661b810705d841f261587451afe3d', path:'docs/data/rackets.js',
    sha256:'ba354dd4b41addd662dc7d3c6b5c65ef3029695acb4d41489159cacdcfb1f115',
    licenseSha256:'7e2e1fdd5b80b3d0ea93a5617518ae123dd8d8ad68c232d04c48dafde24762ea',
    provenance:'Swingweight and stiffness originate from Tennis Warehouse. Do not count as independent repeats.',
  },
]

function discoveryIndex(root:string) {
  const dir = join(root,'private/discovery')
  const report = join(dir,'report.json')
  if (!existsSync(report)) return null
  const {source} = z.object({schemaVersion:z.literal(1),
    source:z.object({sha256:z.string().regex(/^[a-f0-9]{64}$/)})}).parse(JSON.parse(readFileSync(report,'utf8')))
  const csv = readSource(join(dir,'sources',source.sha256 + '.csv'))
  if (digest(csv) !== source.sha256) throw new Error('Discovery archive hash mismatch')
  const names = discover(csv,null).candidates
  return {sha256:source.sha256, index:new Map(names.map(n=>[keyFor(n.brand,n.model),n.records]))}
}

async function capture(file:string, url:string, hash:string, offline:boolean) {
  const cached = existsSync(file)
  if (!cached && offline) throw new Error('Missing offline copy of ' + url)
  const bytes = cached ? readSource(file) : await download(url)
  if (digest(bytes) !== hash) throw new Error('Checksum mismatch for ' + url)
  if (!cached) replaceFile(file,bytes)
  return bytes
}

function save(file:string, data:string) {
  if (existsSync(file) && readFileSync(file,'utf8') === data) return false
  replaceFile(file,data)
  return true
}

export async function runCollection(root:string, offline:boolean, sources:readonly Feed[] = feeds) {
  const discovery = discoveryIndex(root)
  const dir = join(root,'private/collection')
  const reports = []
  const matches = new Set<string>()
  for (const feed of sources) {
    const {key,repo,version,publisher,sha256,licenseSha256,provenance} = feed
    const captureDir = key + '-' + version
    const folder = join(dir,captureDir)
    mkdirSync(folder,{recursive:true})
    const base = 'https://raw.githubusercontent.com/' + repo + '/' + version + '/'
    const url = base + feed.path
    await capture(join(folder,'LICENSE'),base + 'LICENSE',licenseSha256,offline)
    const bytes = await capture(join(folder,'source.txt'),url,sha256,offline)
    const records = collectSpecs(key,bytes)
    const batch:Batch = {
      schemaVersion:1, source:{key:captureDir, kind:'other', usage:'candidate',
        publisher,url,version,credit:publisher + ' — ' + repo},
      rows:records.map(r=>({locator:r.id,claims:r.claims})),
    }
    const {hash} = parseBatch(batch)
    const intake = captureDir + '/intake-' + hash + '.json'
    save(join(dir,intake),JSON.stringify(batch,null,2) + '\n')
    const candidates = records.map(({claims,...row})=>{
      const name = keyFor(row.brand,row.model)
      const discoveryRecords = discovery?.index.get(name) ?? []
      if (discoveryRecords.length) matches.add(name)
      return {...row, discoveryRecords, fields:claims.map(c=>c.field)}
    })
    const summary = {
      key, records:records.length, claims:records.reduce((n,r)=>n+r.claims.length,0),
      swingweights:records.filter(r=>r.claims.some(c=>c.field==='swingweight')).length,
      matchingRecords:discovery ? candidates.filter(r=>r.discoveryRecords.length).length : null,
    }
    reports.push({summary, source:batch.source, sha256, licenseSha256, provenance, intake, candidates})
  }

  // Only switch the active report when every feed and batch has passed validation.
  const output = join(dir,'report.json')
  const matchedNames = discovery ? matches.size : null
  const report = {schemaVersion:1, discoverySha256:discovery?.sha256 ?? null, matchedNames, reports}
  const changed = save(output,JSON.stringify(report,null,2) + '\n')
  return {output,changed,matchedNames,feeds:reports.map(r=>r.summary)}
}

if (import.meta.main) {
  try {
    const {values} = parseArgs({options:{offline:{type:'boolean',default:false}}})
    console.log(await runCollection(join(import.meta.dirname,'..'),values.offline))
  } catch (error) {
    console.error(error instanceof z.ZodError ?
      'Invalid input at ' + error.issues.slice(0,5).map(i=>i.path.join('.')).join(', ') :
      error instanceof Error ? error.message : 'Collection failed')
    process.exitCode = 1
  }
}
