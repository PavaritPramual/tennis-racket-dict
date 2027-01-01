import type { z } from 'zod'
import type { snapshotSchema } from './snapshot.ts'

export type Edition = z.infer<typeof snapshotSchema>['editions'][number]
export type Sort = 'Brand A–Z' | 'Model A–Z' | 'Newest first' | 'Oldest first'
export const orders: Sort[] = ['Brand A–Z', 'Model A–Z', 'Newest first', 'Oldest first']
export const facets = { brand:'Brand', head:'Head size', year:'Release year', family:'Family',
  weight:'Unstrung weight', pattern:'String pattern', length:'Length' }
export type Field = keyof typeof facets
export const fields = Object.keys(facets) as Field[]
export const units = {head:'in²', year:'', weight:'g', length:'in'}
export type Numeric = keyof typeof units
export const numeric = Object.keys(units) as Numeric[]
export type Filters = Partial<Record<Field, string[]>> & {
  ranges?:Partial<Record<Numeric,{min:string,max:string}>>
}
export type Item = ReturnType<typeof project>
export const compare = new Intl.Collator('en', {numeric:true, sensitivity:'base'}).compare
export const pathFor = (id:string) => '/rackets/' + id + '/'

export function racketName({brand, model}: Pick<Edition, 'brand' | 'model'>) {
  const prefix = brand.toLowerCase()
  const name = model.toLowerCase()
  return name === prefix || name.startsWith(prefix + ' ') ? model : brand + ' ' + model
}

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
    length:reading(e.measurements.filter(m => m.field === 'length'),'in'),
    weight:reading(e.measurements.filter(m => m.field === 'weight' && m.condition === 'unstrung'),'g'),
    pattern:e.patternUnderReview ? 'Under review' : e.pattern ? e.pattern.mains + '×' + e.pattern.crosses : 'Unknown',
    image:e.images[0]?.path ?? null,
  }
}

export function options(items:Item[], field:Field) {
  return [...new Set(items.map(item => item[field]))]
    .filter(v => v !== 'Unknown' && v !== 'Under review')
    .sort(field in units ? (a,b)=>parseFloat(a)-parseFloat(b) : compare)
}

export function setRange(filters:Filters,key:Numeric,min:string,max:string):Filters {
  const ranges = {...filters.ranges}
  if (min || max) ranges[key] = {min,max}
  else delete ranges[key]
  return {...filters,[key]:[],ranges}
}

const compact = (s:string) => s.normalize('NFKC').toLowerCase().replace(/[\s-]+/g,'')
export function results(items:Item[], query:string, filters:Filters, order:Sort) {
  const terms = query.trim().split(/\s+/).map(compact)
  return items.filter(item => {
    if (!fields.every(f => !filters[f]?.length || filters[f]?.includes(item[f]))) return false
    for (const key of numeric) {
      const range = filters.ranges?.[key]
      if (!range) continue
      const value = parseFloat(item[key])
      if (!Number.isFinite(value) || value < Number(range.min) || (range.max && value > Number(range.max))) return false
    }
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
  let filters:Filters = {}
  for (const field of fields) {
    const allowed = options(items,field)
    filters[field] = [...new Set(params.getAll(field))].filter(value => allowed.includes(value))
  }
  for (const key of numeric) {
    const bound = (side:string)=>{
      const raw = params.get(key+side) ?? ''
      return /^\d+(\.\d+)?$/.test(raw) && Number.isFinite(Number(raw)) ? raw : ''
    }
    const min = bound('Min'), max = bound('Max')
    if ((min || max) && options(items,key).length) filters=setRange(filters,key,min,max)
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
  for (const key of numeric) {
    const range = state.filters.ranges?.[key]
    if (range?.min) p.set(key+'Min',range.min)
    if (range?.max) p.set(key+'Max',range.max)
  }
  return p.size ? '?' + p.toString() : ''
}
