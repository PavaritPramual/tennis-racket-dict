import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { createLocalConfig } from '../src/lib/local-config.ts'

try {
  const { values } = parseArgs({ options: { port: { type: 'string' } } })
  const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8')
  const status = createLocalConfig(template, new URL('../.env', import.meta.url), values.port)
  console.log(status === 'created'
    ? 'Created .env with a random local PostgreSQL password.'
    : 'Kept the existing .env unchanged. Edit POSTGRES_PORT there to change the host port.')
} catch (error) {
  console.error('Setup failed.', error instanceof Error ? error.message : 'Check local file access.')
  process.exitCode = 1
}
