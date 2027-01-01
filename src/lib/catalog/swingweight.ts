import { z } from 'zod'
import { citation, label } from './input.ts'

// Curator decisions are private. A URL can identify a citation, never independence.
const review = z.strictObject({
  editionId:z.string().regex(/^[1-9]\d*$/),
  condition:z.enum(['strung','unstrung']),
  reviewer:label, reason:label,
  reports:z.array(z.strictObject({
    origin:label, value:z.number().positive(), urls:z.array(citation).min(1),
  })).min(1),
}).refine(r => {
  const urls = r.reports.flatMap(report=>report.urls)
  const origins = r.reports.map(report=>report.origin.toLowerCase())
  return new Set(urls).size === urls.length && new Set(origins).size === origins.length
}, 'Assign every original report once and group its copies together')

export const swingweightReviews = z.array(review).refine(rows=>
  new Set(rows.map(row=>row.editionId+':'+row.condition)).size===rows.length,
  'Duplicate swingweight review for an edition and condition')
export type SwingweightReviews = z.infer<typeof swingweightReviews>

export const observedRange = z.strictObject({
  reports:z.int().min(2), min:z.number().positive(), max:z.number().positive(),
  median:z.number().positive().nullable(),
}).refine(r=>r.min<=r.max && (r.reports===2 ? r.median===null :
  r.median!==null && r.median>=r.min && r.median<=r.max), 'Inconsistent observed range')

type Reading = {edition_id:string,condition:string,url:string,raw_value:string}
type Summary =
  | {status:'under_review',value:null,range?:never}
  | {status:'verified',value:number,range?:never}
  | {status:'verified',value:null,range:z.infer<typeof observedRange>}
const pending = {status:'under_review',value:null} as const
const single = (value:number) => ({status:'verified' as const,value})

// Called with only eligible facts for one edition, field and stringing condition.
export function aggregateSwingweight(facts:Reading[], reviews:SwingweightReviews):Summary {
  const first = facts[0]
  if (!first || facts.some(f=>f.edition_id!==first.edition_id || f.condition!==first.condition)) {
    throw new Error('Expected one swingweight group')
  }
  const readings = new Map<string,number>()
  for (const f of facts) {
    const value = Number(f.raw_value)
    if (!Number.isFinite(value) || value<=0) throw new Error('Invalid swingweight')
    if (readings.has(f.url) && readings.get(f.url)!==value) return pending
    readings.set(f.url,value)
  }
  const decision = reviews.find(r=>r.editionId===first.edition_id && r.condition===first.condition)
  if (readings.size===1 || !decision) {
    return new Set(readings.values()).size===1 ? single(Number(first.raw_value)) : pending
  }

  // Intersect with live evidence. A revoked source must never contribute its old value.
  const values:number[] = []
  const remaining = new Set(readings.keys())
  for (const report of decision.reports) {
    let active = false
    for (const url of report.urls) {
      if (!readings.has(url)) continue
      if (readings.get(url)!==report.value) return pending
      remaining.delete(url)
      active = true
    }
    if (active) values.push(report.value)
  }
  if (remaining.size) return pending
  if (values.length===1) return single(values[0]!)
  values.sort((a,b)=>a-b)
  const n = values.length
  const min = values[0]!, max = values[n-1]!
  const median = (values[Math.floor((n-1)/2)]! + values[Math.floor(n/2)]!) / 2
  // Editorial review trigger only. Never drop extremes or manufacture tolerances.
  if (max-min > median*0.1) return pending
  const range = {reports:n,min,max,median:n>=3 ? median : null}
  return {status:'verified' as const,value:null,range}
}
