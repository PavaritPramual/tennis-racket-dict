import { project, type Edition } from './search.ts'
import { units } from './input.ts'

type Reading = Edition['measurements'][number]
const separated = ['weight','balance','swingweight'] as const

function display(readings:Reading[]) {
  if (!readings.length) return 'Unknown'
  const values = new Set(readings.map(m=>{
    if (m.status!=='verified' || m.unit!==units[m.field]) return 'Under review'
    if (m.range) {
      const {min,max,reports,median} = m.range
      return min+'–'+max+' ('+reports+' reports'+(median===null?'':', median '+median)+')'
    }
    return m.value===null ? 'Under review' : String(m.value)
  }))
  return values.size===1 ? [...values][0]! : 'Under review'
}

function inspect(e:Edition) {
  const {editionId,brand,model,year,color,head,length,pattern} = project(e)
  const facts:Record<string,string> = {year,color,head_size:head,length,pattern}
  const unknownCondition:string[] = []
  for (const field of separated) {
    const rows = e.measurements.filter(m=>m.field===field)
    for (const condition of ['strung','unstrung']) {
      facts[field+':'+condition] = display(rows.filter(m=>m.condition===condition))
    }
    if (rows.some(m=>m.condition==='unknown')) unknownCondition.push(field)
  }
  for (const field of ['beam','stiffness']) {
    facts[field] = display(e.measurements.filter(m=>m.field===field))
  }
  const missing = Object.keys(facts).filter(k=>facts[k]==='Unknown')
  const underReview = Object.keys(facts).filter(k=>facts[k]==='Under review')
  const otherReviews = e.measurements.filter(m=>m.status==='under_review' &&
    m.condition==='unknown' && unknownCondition.includes(m.field))
  for (const m of otherReviews) underReview.push(m.field+':unknown')
  return {editionId,brand,model,facts,missing,underReview,unknownCondition}
}

export function qualityReport(editions:Edition[]) {
  const rows = editions.map(inspect)
  const fields = Object.keys(rows[0]?.facts ?? {}).map(field=>{
    const missing = rows.filter(row=>row.missing.includes(field)).length
    const underReview = rows.filter(row=>row.underReview.includes(field)).length
    return {field,known:rows.length-missing-underReview,missing,underReview}
  })
  const summary = {
    editions:rows.length,
    brands:new Set(rows.map(row=>row.brand)).size,
    withMissing:rows.filter(row=>row.missing.length).length,
    withReview:rows.filter(row=>row.underReview.length).length,
    unknownCondition:Object.fromEntries(separated.map(f=>[f,rows.filter(r=>r.unknownCondition.includes(f)).length])),
    withoutSwingweight:editions.filter(e=>!e.measurements.some(m=>m.field==='swingweight')).length,
    withSwingweightRange:editions.filter(e=>e.measurements.some(m=>m.range)).length,
  }
  return {summary,fields,rows}
}
