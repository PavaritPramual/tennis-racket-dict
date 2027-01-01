import type { Edition } from './search.ts'

type Candidate = {
  brand:string, model:string, modelYear:number | null,
  head?:number, length?:number, weight?:number, pattern?:string,
}

function normal(text:string) {
  return text.normalize('NFKC').toLowerCase().trim()
    .replace(/[‐‑–—]/gu,'-').replace(/\s+/gu,' ')
}

function brandKey(name:string) {
  const brand = normal(name)
  return brand === 'völkl' ? 'volkl' : brand === 'pro kennex' ? 'prokennex' : brand
}

// Interpret only explicit model labels. A year is never inferred from a generation.
export function normaliseName(brand:string, model:string) {
  let text = normal(model)
  if (text.startsWith(normal(brand)+' ')) text = text.slice(normal(brand).length+1)
  const year = text.match(/\s+(?:\(((?:19|20)\d{2})\)|((?:19|20)\d{2}))$/u)
  if (year) text = text.slice(0,year.index)
  text = text.replace(/\bplus\b/gu,'+').replace(/\+/gu,' + ')
    .replace(/(\d{1,2})\s*[×x]\s*(\d{1,2})\b/gu,'$1x$2')
    .replace(/\((\d{1,2}x\d{1,2})\)/gu,' $1 ')
    .replace(/\b(\d{1,2})(?:st|nd|rd|th) gen(?:eration)?\b/gu,'gen$1')
    .replace(/\bgeneration\s*(\d+)\b/gu,'gen$1')
    .replace(/\b(gen|v)\s+(\d+)\b/gu,'$1$2')
    .replace(/\(((?:gen|v)\d+)\)/gu,' $1 ')
    .replace(/\s+/gu,' ').trim()
  const gen = text.match(/ (gen\d+|v\d+(?:\.\d+)?)$/u)
  if (gen) text = text.slice(0,gen.index)
  // Keep decimals, variant letters, plus signs and all numbers. Equate SX300 and SX 300.
  const base = text.replace(/[\s-]+/gu,'')
  return {brand:brandKey(brand),base,generation:gen?.[1] ?? null,
    year:year ? Number(year[1] ?? year[2]) : null}
}

type Name = ReturnType<typeof normaliseName>
const key = (name:Name) => JSON.stringify([name.brand,name.base])
type Target = {edition:Edition, name:Name, via:'model'|'alias', finish:string | null}

function compare(input:Candidate, name:Name, target:Target) {
  const {edition:e,via,finish} = target
  const agreements:string[] = []
  const conflicts:string[] = []
  const differences:Record<string,{observed:number|string, expected:number|string}> = {}
  function disagree(field:string, observed:number|string, expected:number|string) {
    conflicts.push(field)
    differences[field] = {observed, expected}
  }
  const warnings:string[] = []
  const year = input.modelYear ?? name.year
  if (name.year && input.modelYear && name.year !== input.modelYear) disagree('source-year',name.year,input.modelYear)
  if (!year || !e.releaseYear) warnings.push('year-unknown')
  else if (year !== e.releaseYear) disagree('year',year,e.releaseYear)
  else agreements.push('year')

  const generation = normaliseName(e.brand,e.model).generation ?? target.name.generation
  if (generation && name.generation) {
    if (generation !== name.generation) disagree('generation',name.generation,generation)
    else agreements.push('generation')
  } else if (generation || name.generation) warnings.push('generation-unknown')
  if (finish) agreements.push('finish-label')
  else if (e.limitedStatus === 'limited' || e.editionName) warnings.push('special-edition-unconfirmed')

  let corroborating = 0
  function check(field:string, observed:number|string, expected:number|string) {
    if (observed !== expected) disagree(field,observed,expected)
    else {
      agreements.push(field)
      corroborating++
    }
  }
  if (input.pattern && e.patternUnderReview) warnings.push('pattern-under-review')
  else if (input.pattern && e.pattern) check('pattern',input.pattern,e.pattern.mains+'x'+e.pattern.crosses)
  for (const [field,value] of [['head_size',input.head],['length',input.length],['weight',input.weight]] as const) {
    if (value == null) continue
    const readings = e.measurements.filter(m=>m.field===field && (field!=='weight'||m.condition==='unstrung'))
    const first = readings[0]
    if (!first) continue
    const unit = field==='weight' ? 'g' : field==='length' ? 'in' : 'in²'
    if (first.value === null || readings.some(m=>m.status!=='verified'||m.unit!==unit||m.value!==first.value)) {
      warnings.push(field+'-under-review')
    } else check(field,value,first.value)
  }
  if (corroborating < 2) warnings.push('limited-spec-evidence')
  return {editionId:e.editionId, model:e.model, releaseYear:e.releaseYear, color:e.color,
    editionName:e.editionName, via, finish, agreements, conflicts, differences, warnings}
}

export function createMatcher(editions:readonly Edition[]) {
  const index = new Map<string,Map<string,Target>>()
  for (const edition of editions) {
    const {editionId,brand,model,aliases,color,editionName} = edition
    for (const label of [model,...aliases]) {
      const name = normaliseName(brand,label)
      for (const finish of [null,color==='Unknown' ? null : color,editionName]) {
        const lookup = finish ? normaliseName(brand,label+' '+finish) : name
        const k = key(lookup)
        if (!index.has(k)) index.set(k,new Map())
        const bucket = index.get(k)!
        if (!bucket.has(editionId)) bucket.set(editionId,{edition,name,via:label===model?'model':'alias',finish})
      }
    }
  }

  return (input:Candidate) => {
    const name = normaliseName(input.brand,input.model)
    const targets = index.get(key(name))
    const comparisons = Array.from(targets?.values() ?? [],target=>compare(input,name,target))
    const viable = comparisons.filter(c=>!c.conflicts.length)
    const only = viable.length === 1 ? viable[0] : undefined
    const status = !comparisons.length ? 'unmatched' : !viable.length ? 'conflict' :
      !only ? 'ambiguous' : only.warnings.length ? 'review' : 'supported'
    return {input,normalised:name,status,proposedEditionId:only?.editionId ?? null,comparisons} as const
  }
}
