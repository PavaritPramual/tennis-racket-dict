import { parse } from 'csv-parse/sync'
import { z } from 'zod'
import { label } from './input.ts'
import type { Edition } from './search.ts'

type Reference = Pick<Edition, 'brand' | 'model' | 'aliases' | 'editionId'>
const pair = z.tuple([label, label])
const normal = (s:string) => s.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()
export const keyFor = (brand:string, model:string) => JSON.stringify([normal(brand), normal(model)])

function readNames(bytes:Uint8Array) {
  const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes)
  const records: string[][] = parse(text, {skip_empty_lines:true, max_record_size:4096})
  const [header, ...rows] = records
  if (header?.length !== 2 || header[0] !== 'racquet_brands' || header[1] !== 'racquet_models') {
    throw new Error('Expected racquet_brands,racquet_models header')
  }
  if (!rows.length) throw new Error('No racket names in CSV')
  return rows.map((row, i) => {
    const record = i + 2 // Non-empty CSV record number, including the header.
    const parsed = pair.safeParse(row)
    if (!parsed.success || row.every((s,j) => s === header[j])) {
      throw new Error('Invalid racket name at record ' + record)
    }
    const [brand, model] = parsed.data
    return {brand, model, record}
  })
}

// Matching only proposes IDs to inspect. A name can span years, paint jobs and generations.
export function discover(bytes:Uint8Array, catalogue:readonly Reference[] | null) {
  const rows = readNames(bytes)
  const groups = Map.groupBy(rows, r => keyFor(r.brand,r.model))
  const index = new Map<string, Set<string>>()
  for (const e of catalogue ?? []) {
    for (const model of [e.model,...e.aliases]) {
      const key = keyFor(e.brand,model)
      if (!index.has(key)) index.set(key,new Set())
      index.get(key)!.add(e.editionId)
    }
  }

  const counts = {uncompared:0, unmatched:0, possible:0, ambiguous:0}
  const candidates = Array.from(groups, ([key, group]) => {
    const {brand, model} = group[0]!
    const editionIds = [...index.get(key) ?? []].sort()
    const status = catalogue === null ? 'uncompared' : editionIds.length === 0 ? 'unmatched' :
      editionIds.length === 1 ? 'possible' : 'ambiguous'
    counts[status]++
    return {brand, model, records:group.map(r => r.record), status, editionIds}
  })
  const summary = {
    rows:rows.length, brands:new Set(rows.map(r => normal(r.brand))).size,
    uniqueNames:candidates.length, repeatedRows:rows.length-candidates.length,
    comparedEditions:catalogue?.length ?? null, ...counts,
  }
  return {summary, candidates}
}
