import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { verifySite } from './verify-site.ts'
import { snapshotSchema } from '../src/lib/catalog/snapshot.ts'

const [action, ...args] = process.argv.slice(2)
if (!action || !['dev','build','preview','check'].includes(action)) throw new Error('Invalid Astro command')
const fixture = args.includes('--fixture')
const mode = fixture ? 'fixture' : args.includes('--demo') ? 'local' : 'approved'
if (fixture && action!=='build') throw new Error('Fixtures are only used by browser tests')
if (mode!=='approved' && args.length!==1) throw new Error('Private previews require the local defaults')
let snapshot
if (action === 'build' || action === 'dev') {
  const input = mode==='local' ? 'private/local-review.json' : 'data/approved/catalogue.json'
  const data = fixture ? (await import('../tests/fixtures/preview.ts')).preview
    : JSON.parse(readFileSync(input,'utf8'))
  snapshot = snapshotSchema.parse(data)
  mkdirSync('.catalogue',{recursive:true})
  writeFileSync('.catalogue/' + mode + '.json',JSON.stringify(snapshot))
  console.log(mode + ' editions:',snapshot.editions.length)
}
const result = spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs',action,...args.filter(a=>a!=='--demo' && a!=='--fixture')],{
  stdio:'inherit', env:{...process.env, RACKET_MODE:mode, ASTRO_TELEMETRY_DISABLED:'1',
    RACKET_STAGE:action==='build'?'1':'0'},
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
if (action==='build' && result.status===0 && snapshot) {
  const stage = '.catalogue/build-'+mode
  verifySite(stage,snapshot.editions,fixture)
  const localNotice = readFileSync(stage+'/index.html','utf8').includes('Local catalogue — publication rights pending')
  if (localNotice !== (mode==='local')) throw new Error('Unexpected local catalogue mode')
  // Validate before replacing a working build. Keep the previous approved output locally.
  const target = fixture ? '.catalogue/fixture-site' : mode==='local' ? '.catalogue/preview' : 'dist'
  const previous = '.catalogue/'+mode+'-'+Date.now()
  if (existsSync(target)) renameSync(target,previous)
  try {
    renameSync(stage,target)
  } catch (err) {
    if (existsSync(previous)) renameSync(previous,target)
    throw err
  }
  // Reuse the staging directory for one previous build until the next attempt.
  if (existsSync(previous)) renameSync(previous,stage)
  console.log('Verified '+snapshot.editions.length+' editions in '+target)
}
