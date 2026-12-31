import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { z } from 'zod'

const port = z.string().regex(/^[1-9]\d{0,4}$/).refine(value => Number(value) <= 65535)
const identifier = z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/)

const templateSchema = z.strictObject({
  POSTGRES_DB: identifier,
  POSTGRES_USER: identifier,
  POSTGRES_PASSWORD: z.literal(''),
  POSTGRES_PORT: port,
})

export function createLocalConfig(template: string, destination: URL, hostPort?: string) {
  const result = templateSchema.safeParse(parseEnv(template))
  if (!result.success) throw new Error('Invalid .env.example. Keep POSTGRES_PASSWORD empty.')
  if (hostPort !== undefined && !port.safeParse(hostPort).success) {
    throw new Error('Use a host port from 1 to 65535.')
  }

  const values = {
    ...result.data,
    POSTGRES_PORT: hostPort ?? result.data.POSTGRES_PORT,
    POSTGRES_PASSWORD: randomBytes(32).toString('hex'),
  }
  const contents = Object.entries(values).map(([key, value]) => key + '=' + value).join('\n')
  try {
    writeFileSync(destination, contents + '\n', { flag: 'wx', mode: 0o600 })
    return 'created'
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return 'kept'
    throw error
  }
}
