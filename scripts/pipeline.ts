import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { parseEnv } from 'node:util'
import { fileURLToPath } from 'node:url'
import { readSnapshot, saveSnapshot } from '../src/lib/catalog/snapshot.ts'
import { Client } from 'pg'
import { readLocalReview } from '../src/lib/catalog/local-review.ts'
import { importBatch } from '../src/lib/catalog/import.ts'
import { parseBatch } from '../src/lib/catalog/input.ts'
import { inspectQueue, reviewEvidence } from '../src/lib/catalog/review.ts'
import { swingweightReviews } from '../src/lib/catalog/swingweight.ts'

function loadReviews() {
  const path = new URL('../private/swingweight-origins.json',import.meta.url)
  return existsSync(path) ? swingweightReviews.parse(JSON.parse(readFileSync(path,'utf8'))) : []
}

function localClient() {
  const env = parseEnv(readFileSync(new URL('../.env', import.meta.url),'utf8'))
  const address = execFileSync('docker',['compose','port','db','5432'],{encoding:'utf8'}).trim()
  if (env.POSTGRES_DB !== 'tennis_racket_dict' || !env.POSTGRES_PASSWORD || !env.POSTGRES_USER ||
      address !== '127.0.0.1:' + env.POSTGRES_PORT) throw new Error('Check local Compose database and port')
  return new Client({ database:env.POSTGRES_DB, host:'127.0.0.1', port:Number(env.POSTGRES_PORT),
    user:env.POSTGRES_USER,password:env.POSTGRES_PASSWORD,ssl:false,connectionTimeoutMillis:5000 })
}

const [command, file] = process.argv.slice(2)
try {
  if (!file && !['queue','export','local'].includes(command ?? '')) throw new Error('Provide a JSON file')
  const input: unknown = file ? JSON.parse(readFileSync(file,'utf8')) : undefined
  if (command === 'validate') {
    const data = parseBatch(input)
    console.log({ rows: data.rows.length, claims: data.rows.reduce((n,r) => n + r.claims.length, 0), hash: data.hash })
  } else {
    const db = localClient()
    await db.connect()
    try {
      if (command === 'import') console.log(await importBatch(db,input))
      else if (command === 'review') console.log(await reviewEvidence(db,input))
      else if (command === 'queue') console.log(JSON.stringify(await inspectQueue(db),null,2))
      else if (command === 'local') {
        const path = fileURLToPath(new URL('../private/local-review.json',import.meta.url))
        console.log({path,editions:saveSnapshot(path,await readLocalReview(db,loadReviews()))})
      } else if (command === 'export') {
        const path = fileURLToPath(new URL('../data/approved/catalogue.json',import.meta.url))
        console.log({path,editions:saveSnapshot(path,await readSnapshot(db,loadReviews()))})
      }
      else throw new Error('Unknown pipeline command')
    } finally { await db.end() }
  }
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON' : (error as Error).message)
  process.exitCode = 1
}
