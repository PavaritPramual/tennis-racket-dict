import { readFileSync } from 'node:fs'
import { snapshotSchema } from '../src/lib/catalog/snapshot.ts'
import { facets, project } from '../src/lib/catalog/search.ts'

function readReview(path: string) {
  const data = snapshotSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
  return data.editions.map(project)
}

const current = readReview('private/local-review.json')
const baseline = process.argv[2] ? readReview(process.argv[2]) : []
const byId = new Map(current.map(item => [item.editionId, item]))
const pairs = baseline.map(previous => {
  const next = byId.get(previous.editionId)
  if (!next) throw new Error('Missing baseline edition ' + previous.editionId)
  return {previous, next}
})

const labels = {year: facets.year, color: 'Colour', head: facets.head,
  length: facets.length, pattern: facets.pattern, weight: facets.weight}
const known = (value: string) => value !== 'Unknown' && value !== 'Under review'
console.log('Local review', current.length, 'editions across', new Set(current.map(i => i.brand)).size, 'brands')
if (process.argv[2]) console.log('Comparing', pairs.length, 'existing editions by ID')
console.table((Object.keys(labels) as (keyof typeof labels)[]).map(field => {
  const values = current.map(item => item[field])
  const counts = {
    field: labels[field],
    known: values.filter(known).length,
    unknown: values.filter(value => value === 'Unknown').length,
    underReview: values.filter(value => value === 'Under review').length,
  }
  if (!process.argv[2]) return counts
  return {
    ...counts,
    filled: pairs.filter(({previous, next}) => !known(previous[field]) && known(next[field])).length,
    lost: pairs.filter(({previous, next}) => known(previous[field]) && !known(next[field])).length,
    changed: pairs.filter(({previous, next}) =>
      known(previous[field]) && known(next[field]) && previous[field] !== next[field]).length,
  }
}))
