import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
import { Client } from 'pg'
import { migrateSql } from '../../scripts/database.ts'

// One anonymous volume, random loopback port and throwaway login per suite.
export async function inCluster(work: (db: Client) => Promise<void>) {
  const password = randomBytes(32).toString('hex')
  const container = execFileSync('docker', ['run','-d','--rm','-e','POSTGRES_PASSWORD',
    '-p','127.0.0.1::5432','postgres:18-bookworm'],
    {encoding:'utf8', env:{...process.env, POSTGRES_PASSWORD:password}}).trim()
  if (!/^[0-9a-f]{64}$/.test(container)) throw new Error('Unexpected container ID')
  try {
    const address = execFileSync('docker',['port',container,'5432/tcp'],{encoding:'utf8'}).trim()
    if (!/^127\.0\.0\.1:\d+$/.test(address)) throw new Error('Unexpected test port')
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        execFileSync('docker',['exec',container,'pg_isready','-h','127.0.0.1','-U','postgres'],{stdio:'ignore'})
        break
      } catch {
        if (attempt === 59) throw new Error('Disposable PostgreSQL did not start')
        await setTimeout(500)
      }
    }
    execFileSync('docker',['exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres'],
      {input:migrateSql()})
    const db = new Client({host:'127.0.0.1',port:Number(address.split(':')[1]),database:'postgres',
      user:'postgres',password,ssl:false,connectionTimeoutMillis:5000})
    await db.connect()
    try { await work(db) } finally { await db.end() }
  } finally {
    execFileSync('docker',['stop','-t','3',container])
  }
}
