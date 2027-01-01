import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { digest, download, readSource, replaceFile } from './source-files.ts'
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
  const bytes = file ? readSource(file) : cached ? readSource(archive) : await download(pinned.url)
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
    else if (!readSource(raw).equals(bytes)) throw new Error('Cached CSV differs from its content hash')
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
