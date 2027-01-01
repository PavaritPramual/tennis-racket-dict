import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { qualityReport } from '../src/lib/catalog/quality.ts'
import { snapshotSchema } from '../src/lib/catalog/snapshot.ts'
import { digest, encode, save } from './source-files.ts'

export function readCatalogue(root:string) {
  const bytes = readFileSync(join(root,'private/local-review.json'))
  const {editions} = snapshotSchema.parse(JSON.parse(bytes.toString('utf8')))
  return {editions,catalogueSha256:digest(bytes)}
}

export function runQuality(root:string, catalogue=readCatalogue(root)) {
  const {editions,catalogueSha256} = catalogue
  const report = {schemaVersion:1,catalogueSha256,...qualityReport(editions)}
  const dir = join(root,'private/quality')
  mkdirSync(dir,{recursive:true})
  const output = join(dir,'report.json')
  const changed = save(output,encode(report))
  return {output,changed,report}
}

if (import.meta.main) {
  try {
    if (process.argv.length>2) throw new Error('Run data:quality without arguments')
    const {output,changed,report} = runQuality(join(import.meta.dirname,'..'))
    console.table(report.fields)
    console.log({output,changed,...report.summary})
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Quality check failed')
    process.exitCode = 1
  }
}
