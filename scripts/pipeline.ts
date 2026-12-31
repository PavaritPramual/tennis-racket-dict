import { readFileSync } from 'node:fs'
import { parseBatch } from '../src/lib/catalog/input.ts'

const [command, file] = process.argv.slice(2)
try {
  if (command !== 'validate' || !file) throw new Error('Usage: npm run data:validate -- <batch.json>')
  const data = parseBatch(JSON.parse(readFileSync(file,'utf8')))
  console.log({ rows: data.rows.length, claims: data.rows.reduce((n,r) => n + r.claims.length, 0), hash: data.hash })
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON' : (error as Error).message)
  process.exitCode = 1
}
