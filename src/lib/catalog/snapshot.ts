import type { Client } from 'pg'
import { mkdirSync, renameSync, writeFileSync, unlinkSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { citation, label, units } from './input.ts'
import { assetPath } from './review.ts'
import { aggregateSwingweight, observedRange, type SwingweightReviews } from './swingweight.ts'

const id = z.string().regex(/^[1-9]\d*$/)
const source = z.strictObject({url:citation, credit:label.nullable()})
const measure = z.strictObject({
  field:z.enum(Object.keys(units) as (keyof typeof units)[]),
  unit:label, condition:z.enum(['strung','unstrung','unknown']),
  value:z.number().positive().nullable(), status:z.enum(['verified','under_review']),
  sources:z.array(source).min(1),
  range:observedRange.optional(),
}).refine(m => {
  if (m.range) return m.field==='swingweight' && m.unit===units.swingweight &&
    m.status==='verified' && m.value===null && m.condition!=='unknown' &&
    m.range.reports<=new Set(m.sources.map(s=>s.url)).size
  if (m.field!=='swingweight') return true
  return m.unit===units.swingweight && (m.status==='verified')===(m.value!==null)
}, 'Invalid swingweight measurement or range')
const edition = z.strictObject({
  editionId:id,variantId:id,brand:label,family:label,model:label,color:label,
  releaseYear:z.int().min(1000).max(9999).nullable(),editionName:label.nullable(),
  limitedStatus:z.enum(['standard','limited','unknown']),source,
  productCodes:z.array(label),aliases:z.array(label),measurements:z.array(measure),
  pattern:z.strictObject({mains:z.int().positive(),crosses:z.int().positive()}).nullable(),
  patternUnderReview:z.boolean(),patternSources:z.array(source),
  images:z.array(z.strictObject({path:assetPath,alt:label,source})),
  price:z.strictObject({currency:z.literal('USD'), cents:z.int().positive(),
    label:z.enum(['US launch MSRP','Launch price']),taxBasis:z.enum(['included','excluded','unknown']),source,
  }).nullable(),
})
export const snapshotSchema = z.strictObject({
  schemaVersion:z.literal(1), editions:z.array(edition),
}).refine(s => new Set(s.editions.map(e => e.editionId)).size === s.editions.length)

type CitationRow = {url:string,credit:string|null}
type Fact = CitationRow & {edition_id:string,field:string,condition:string,raw_value:string,raw_unit:string|null}
const cite = ({url,credit}: CitationRow) => ({url,credit})
const distinct = (values: string[]) => [...new Set(values)].sort()
const sources = (facts: Fact[]) => [...new Map(facts.map(f => [JSON.stringify(cite(f)),cite(f)])).values()]

function measurements(facts: Fact[], reviews:SwingweightReviews) {
  const groups = new Map<string,Fact[]>()
  for (const f of facts) {
    if (!Object.hasOwn(units,f.field)) continue
    if (units[f.field as keyof typeof units] !== f.raw_unit || !/^\d+(\.\d+)?$/.test(f.raw_value)) {
      throw new Error('Invalid measurement in approved data')
    }
    const key = f.field + ':' + f.condition
    const group = groups.get(key) ?? []
    group.push(f)
    groups.set(key,group)
  }
  return [...groups.values()].map(group => {
    const first = group[0]!
    const base = {field:first.field,condition:first.condition,unit:first.raw_unit,sources:sources(group)}
    if (first.field==='swingweight') return {...base,...aggregateSwingweight(group,reviews)}
    const values = new Set(group.map(f => Number(f.raw_value)))
    const conflict = values.size > 1
    return {...base,value:conflict ? null : Number(first.raw_value),
      status:conflict ? 'under_review' : 'verified'}
  })
}

export function specs(facts: Fact[], reviews:SwingweightReviews = []) {
  const values = (field:string) => distinct(facts.filter(f => f.field===field).map(f => f.raw_value))
  const patterns = values('pattern')
  const pattern = patterns.length===1 ? patterns[0]!.split('x').map(Number) : null
  return {
    productCodes:values('product_code'),aliases:values('alias'),measurements:measurements(facts,reviews),
    pattern:pattern ? {mains:pattern[0],crosses:pattern[1]} : null,
    patternUnderReview:patterns.length>1,patternSources:sources(facts.filter(f => f.field==='pattern')),
  }
}

export async function readSnapshot(db: Client, reviews:SwingweightReviews = []) {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try {
    await db.query('SET LOCAL ROLE racket_snapshot_reader')
    const editions = await db.query('SELECT * FROM catalogue.editions ORDER BY edition_id')
    const facts = await db.query<Fact>(`SELECT * FROM catalogue.specs
      ORDER BY edition_id, field COLLATE "C", condition, raw_value COLLATE "C", url COLLATE "C", credit COLLATE "C"`)
    const images = await db.query('SELECT * FROM catalogue.images ORDER BY edition_id,path COLLATE "C",alt COLLATE "C",url COLLATE "C",credit COLLATE "C"')
    const prices = await db.query('SELECT * FROM catalogue.prices')
    const byEdition = (row: {edition_id:string}) => row.edition_id
    const factsByEdition = Map.groupBy(facts.rows, byEdition)
    const imagesByEdition = Map.groupBy(images.rows, i => i.edition_id)
    const pricesByEdition = new Map(prices.rows.map(p => [p.edition_id,p]))
    const result = snapshotSchema.parse({
      schemaVersion:1,
      editions:editions.rows.map(e => {
        const p = pricesByEdition.get(e.edition_id)
        return {
          editionId:e.edition_id,variantId:e.variant_id,brand:e.brand,family:e.family,model:e.model,color:e.color,
          releaseYear:e.release_year,editionName:e.edition_name,limitedStatus:e.limited_status,source: cite(e),
          ...specs(factsByEdition.get(e.edition_id) ?? [],reviews),
          images:(imagesByEdition.get(e.edition_id) ?? []).map(i => ({path:i.path,alt:i.alt,source: cite(i)})),
          price:p ? {currency:'USD',cents:Number(p.cents),label:p.official ? 'US launch MSRP' : 'Launch price',
            taxBasis:p.tax_basis,source:cite(p)} : null,
        }
      }),
    })
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  }
}

export function saveSnapshot(path: string, input: unknown) {
  const data = snapshotSchema.parse(input)
  mkdirSync(dirname(path),{recursive:true})
  const tmp = path + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
    renameSync(tmp,path)
  } catch (error) {
    try { unlinkSync(tmp) } catch { /* No temporary file was created. */ }
    throw error
  }
  return data.editions.length
}
