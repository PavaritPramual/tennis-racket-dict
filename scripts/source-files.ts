import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'

export const digest = (data:Buffer | string) => createHash('sha256').update(data).digest('hex')
export const encode = (data:unknown) => JSON.stringify(data,null,2) + '\n'

export function save(file:string, data:string) {
  if (existsSync(file) && readFileSync(file,'utf8') === data) return false
  replaceFile(file,data)
  return true
}
const limit = 4 * 1024 * 1024

export function readSource(file:string) {
  const info = statSync(file)
  if (!info.isFile() || info.size > limit) throw new Error('Expected a data file up to 4 MiB')
  return readFileSync(file)
}

export async function download(url:string) {
  const response = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(20000)})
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

export function replaceFile(file:string, data:string | Buffer) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(tmp,data,{flag:'wx'})
    renameSync(tmp,file)
  } catch (error) {
    if (existsSync(tmp)) unlinkSync(tmp)
    throw error
  }
}
