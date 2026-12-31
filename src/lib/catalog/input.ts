import { createHash } from 'node:crypto'
import { z } from 'zod'

export const label = z.string().trim().min(1).max(256).regex(/^[^\u0000-\u001f\u007f]+$/)
const key = label.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
const year = z.int().min(1000).max(9999)
const decimal = z.string().regex(/^\d{1,15}(\.\d{1,12})?$/).refine(v => Number(v) > 0)
const country = z.string().regex(/^[A-Z]{2}$/)
const currency = z.string().regex(/^[A-Z]{3}$/)
export const citation = z.url({ protocol: /^https?$/ }).refine(value => {
  const url = new URL(value)
  return !url.username && !url.password && !url.search
}, 'Use a public citation without credentials or query parameters')

export const identity = z.strictObject({
  brandSlug: key, brand: label, family: label, generation: label,
  variantKey: key, model: label, color: label,
  releaseYear: year.nullable(), editionName: label.nullable(),
  limitedStatus: z.enum(['unknown', 'standard', 'limited']),
})

export const units = {
  head_size: 'in²', weight: 'g', balance: 'mm', length: 'in',
  swingweight: 'kg·cm²', stiffness: 'RA', beam: 'mm',
} as const
const observation = z.strictObject({
  item: label, field: z.enum(Object.keys(units) as (keyof typeof units)[]),
  value: decimal, unit: label, condition: z.enum(['unknown', 'strung', 'unstrung']),
  statistic: label.optional(), method: label.optional(), sample: label.optional(),
}).refine(v => units[v.field] === v.unit, 'Unexpected measurement unit')
const claim = z.union([
  observation,
  z.strictObject({ item: label, field: z.literal('identity'), value: identity }),
  z.strictObject({ item: label, field: z.enum(['product_code', 'alias']), value: label }),
  z.strictObject({ item: label, field: z.enum(['mains', 'crosses']), value: z.int().positive().max(99) }),
  z.strictObject({
    item: label, field: z.literal('launch_price'), country, currency, amount: decimal,
    priceType: z.enum(['msrp', 'launch']), priceYear: year, taxBasis: z.enum(['included','excluded','unknown']),
  }),
  z.strictObject({ item: label, field: z.literal('launch_date'), country, date: z.iso.date() }),
  z.strictObject({
    item: label, field: z.literal('fx_rate'), currency, quoteCurrency: currency, date: z.iso.date(),
    amount: decimal, quantity: decimal,
  }).refine(v => v.currency !== v.quoteCurrency),
])

const batch = z.strictObject({
  schemaVersion: z.literal(1),
  source: z.strictObject({
    key, usage: z.enum(['internal_demo','candidate']), publisher: label,
    kind: z.enum(['manufacturer','rate_provider','other']), url: citation, version: label, credit: label.optional(),
  }),
  rows: z.array(z.strictObject({
    locator: label, claims: z.array(claim).min(1),
  })).min(1),
}).superRefine(({source, rows}, ctx) => {
  const locators = new Set<string>()
  for (const [i, row] of rows.entries()) {
    if (locators.has(row.locator)) ctx.addIssue({ code:'custom', path:['rows',i], message:'Repeated locator' })
    locators.add(row.locator)
    const seen = new Set<string>()
    for (const [j, c] of row.claims.entries()) {
      const path = ['rows',i,'claims',j]
      const id = c.item + '\0' + c.field
      if (seen.has(id)) ctx.addIssue({ code:'custom', path, message:'Repeated item and field' })
      seen.add(id)
      if ((c.field === 'launch_price' && source.kind !== 'manufacturer') ||
          (c.field === 'fx_rate' && source.kind !== 'rate_provider')) {
        ctx.addIssue({ code:'custom', path, message:'Wrong source kind for this claim' })
      }
    }
  }
})

export type Batch = z.infer<typeof batch>
export type Claim = Batch['rows'][number]['claims'][number]

// The schema fixes object key order. Array ordering has no evidentiary meaning.
export function parseBatch(input: unknown) {
  const result = batch.safeParse(input)
  if (!result.success) {
    const issues = result.error.issues.slice(0, 5).map(i => i.path.join('.') || 'root')
    throw new Error('Invalid intake fields at ' + issues.join(', '))
  }
  const data = result.data
  const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
  data.rows.sort((a,b) => compare(a.locator,b.locator))
  for (const row of data.rows) row.claims.sort((a,b) => compare(a.item,b.item) || compare(a.field,b.field))
  const hash = createHash('sha256').update(JSON.stringify(data.rows)).digest('hex')
  return { ...data, hash }
}
