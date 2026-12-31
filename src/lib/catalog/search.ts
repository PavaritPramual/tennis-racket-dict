import type { z } from 'zod'
import type { snapshotSchema } from './snapshot.ts'

export type Edition = z.infer<typeof snapshotSchema>['editions'][number]
export type Sort = 'Brand A–Z' | 'Model A–Z' | 'Newest first' | 'Oldest first'
export const orders: Sort[] = ['Brand A–Z', 'Model A–Z', 'Newest first', 'Oldest first']
export const facets = { brand:'Brand', year:'Release year', head:'Head size', weight:'Unstrung weight', pattern:'String pattern' }
export type Field = keyof typeof facets
export const fields = Object.keys(facets) as Field[]
export type Filters = Partial<Record<Field, string[]>>
export type Item = ReturnType<typeof project>
export const compare = new Intl.Collator('en', {numeric:true, sensitivity:'base'}).compare
export const pathFor = (id:string) => '/rackets/' + id + '/'

function reading(values: Edition['measurements'], unit:string) {
  if (!values.length) return 'Unknown'
  const first = values[0]!
  return values.every(m => m.status === 'verified' && m.value !== null &&
    m.value === first.value && m.unit === unit) ? first.value + ' ' + unit : 'Under review'
}

// Keep editorial fields, citations and prices out of both the search index and island props.
export function project(e:Edition) {
  const {editionId, brand, family, model, aliases, productCodes, color, editionName} = e
  return {
    editionId, brand, family, model, aliases, productCodes, color, editionName,
    limited:e.limitedStatus === 'limited', year:e.releaseYear?.toString() ?? 'Unknown',
    head:reading(e.measurements.filter(m => m.field === 'head_size'),'in²'),
    weight:reading(e.measurements.filter(m => m.field === 'weight' && m.condition === 'unstrung'),'g'),
    pattern:e.patternUnderReview ? 'Under review' : e.pattern ? e.pattern.mains + '×' + e.pattern.crosses : 'Unknown',
    image:e.images[0]?.path ?? null,
  }
}

export function options(items:Item[], field:Field) {
  return [...new Set(items.map(item => item[field]))]
    .filter(v => v !== 'Unknown' && v !== 'Under review').sort(compare)
}

const compact = (s:string) => s.normalize('NFKC').toLowerCase().replace(/[\s-]+/g,'')
export function results(items:Item[], query:string, filters:Filters, order:Sort) {
  const terms = query.trim().split(/\s+/).map(compact)
  return items.filter(item => {
    if (!fields.every(f => !filters[f]?.length || filters[f]?.includes(item[f]))) return false
    const words = [item.brand,item.family,item.model,item.color,item.editionName ?? '',item.year,
      ...item.aliases,...item.productCodes].map(compact)
    return terms.every(t => words.some(w => w.includes(t)))
  }).sort((a,b) => {
    if (order === 'Newest first' || order === 'Oldest first') {
      if (a.year !== b.year) {
        if (a.year === 'Unknown') return 1
        if (b.year === 'Unknown') return -1
        return (Number(a.year) - Number(b.year)) * (order === 'Newest first' ? -1 : 1)
      }
    }
    return (order === 'Model A–Z' ? compare(a.model,b.model) : 0) ||
      compare(a.brand,b.brand) || compare(a.model,b.model) || compare(a.year,b.year) ||
      compare(a.color,b.color) || compare(a.editionId,b.editionId)
  })
}

export function parseState(search:string, items:Item[]) {
  const params = new URLSearchParams(search)
  const filters:Filters = {}
  for (const field of fields) {
    const allowed = options(items,field)
    filters[field] = [...new Set(params.getAll(field))].filter(value => allowed.includes(value))
  }
  return {
    query:params.get('q') ?? '', grid:params.get('view') === 'grid', filters,
    order:orders.find(o => o === params.get('sort')) ?? orders[0]!,
    selected:params.get('pick') ?? '', hidden:params.has('hide'),
  }
}

export function encodeState(state: ReturnType<typeof parseState>) {
  const p = new URLSearchParams()
  if (state.query) p.set('q',state.query)
  if (state.grid) p.set('view','grid')
  if (state.order !== orders[0]) p.set('sort',state.order)
  if (state.selected) p.set('pick',state.selected)
  if (state.hidden) p.set('hide','1')
  for (const field of fields) for (const v of state.filters[field] ?? []) p.append(field,v)
  return p.size ? '?' + p.toString() : ''
}
