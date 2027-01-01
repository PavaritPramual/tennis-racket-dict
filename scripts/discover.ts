import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { discover } from '../src/lib/catalog/discovery.ts'
import { snapshotSchema } from '../src/lib/catalog/snapshot.ts'

const version = 'cf2ea005cb8fd99711ff5a4d75bf62209510068c'
const pinned = {
  url: 'https://raw.githubusercontent.com/LukeBatten17/tennis-racquets-and-strings-dataset/' +
    version + '/standard_datasets/racquets.csv',
  version,
  sha256:'cf8851218532c353dff5db437e67880f758ed2d43b7d1a6225e66af02259ad96',
}
const digest = (data:Buffer) => createHash('sha256').update(data).digest('hex')
const limit = 4 * 1024 * 1024

function readCsv(file:string) {
  const info = statSync(file)
  if (!info.isFile() || info.size > limit) throw new Error('Expected a CSV file up to 4 MiB')
  return readFileSync(file)
}

async function download() {
  const response = await fetch(pinned.url, {redirect:'error',signal:AbortSignal.timeout(20000)})
  if (!response.ok || !response.body) throw new Error('Dataset download failed with HTTP ' + response.status)
  const chunks:Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > limit) throw new Error('Dataset exceeds 4 MiB')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

function replaceFile(file:string, data:string | Buffer) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(tmp,data,{flag:'wx'})
    renameSync(tmp,file)
  } catch (error) {
    if (existsSync(tmp)) unlinkSync(tmp)
    throw error
  }
}

export async function runDiscovery(root:string, args:string[]) {
  const {values,positionals} = parseArgs({args,allowPositionals:true,
    options:{'without-catalogue':{type:'boolean'}}})
  if (positionals.length > 1) throw new Error('Expected at most one local CSV path')
  const [file] = positionals
  const snapshotPath = join(root,'private/local-review.json')
  if (!values['without-catalogue'] && !existsSync(snapshotPath)) {
    throw new Error('Missing private/local-review.json. Use --without-catalogue for discovery alone.')
  }
  const snapshot = values['without-catalogue'] ? null : readFileSync(snapshotPath)
  const editions = snapshot ? snapshotSchema.parse(JSON.parse(snapshot.toString('utf8'))).editions : null
  const dir = join(root,'private/discovery')
  const cache = (hash:string) => join(dir,'sources',hash + '.csv')
  const archive = cache(pinned.sha256)
  const cached = !file && existsSync(archive)
  const bytes = file ? readCsv(file) : cached ? readCsv(archive) : await download()
  const sha256 = digest(bytes)
  if (!file && sha256 !== pinned.sha256) throw new Error('Dataset differs from the pinned revision')
  const source = file ? {filename:basename(file),sha256} : pinned
  const report = {
    schemaVersion:1, source, catalogueSha256:snapshot ? digest(snapshot) : null,
    ...discover(bytes,editions),
  }

  // Keep the raw bytes so every record reference can be checked offline.
  const raw = cache(sha256)
  mkdirSync(dirname(raw),{recursive:true})
  if (!cached) {
    if (!existsSync(raw)) replaceFile(raw,bytes)
    else if (!readCsv(raw).equals(bytes)) throw new Error('Cached CSV differs from its content hash')
  }
  const output = join(dir,'report.json')
  const json = JSON.stringify(report,null,2) + '\n'
  const changed = !existsSync(output) || readFileSync(output,'utf8') !== json
  if (changed) replaceFile(output,json)
  return {output,changed,sha256,...report.summary}
}

if (import.meta.main) {
  try {
    console.log(await runDiscovery(join(import.meta.dirname,'..'),process.argv.slice(2)))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Discovery failed')
    process.exitCode = 1
  }
}
