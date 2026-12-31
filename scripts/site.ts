import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { snapshotSchema } from '../src/lib/catalog/snapshot.ts'

const [action, ...args] = process.argv.slice(2)
if (!action || !['dev','build','preview','check'].includes(action)) throw new Error('Invalid Astro command')
const demo = args.includes('--demo')
const mode = demo ? 'demo' : 'approved'
if (action === 'build' || action === 'dev') {
  const data = demo ? (await import('../tests/fixtures/preview.ts')).preview
    : JSON.parse(readFileSync('data/approved/catalogue.json','utf8'))
  const snapshot = snapshotSchema.parse(data)
  mkdirSync('.catalogue',{recursive:true})
  writeFileSync('.catalogue/' + mode + '.json',JSON.stringify(snapshot))
  console.log(mode + ' editions:',snapshot.editions.length)
}
const result = spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs',action,...args.filter(a=>a!=='--demo')],{
  stdio:'inherit', env:{...process.env, RACKET_MODE:mode, ASTRO_TELEMETRY_DISABLED:'1'},
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
