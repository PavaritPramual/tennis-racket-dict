import test from 'node:test'
import assert from 'node:assert/strict'
import { qualityReport } from '../../src/lib/catalog/quality.ts'
import type { Edition } from '../../src/lib/catalog/search.ts'

const source = {url:'https://example.invalid/',credit:null}
const edition:Edition = {
  editionId:'1',variantId:'1',brand:'Alder',family:'Arc',model:'Arc',color:'Unknown',
  limitedStatus:'unknown',releaseYear:null,editionName:null,source,productCodes:[],aliases:[],
  pattern:null,patternUnderReview:true,patternSources:[source],images:[],price:null,
  measurements:[
    {field:'weight',unit:'g',condition:'strung',value:315,status:'verified',sources:[source]},
    {field:'weight',unit:'g',condition:'unknown',value:303,status:'verified',sources:[source]},
    {field:'balance',unit:'mm',condition:'unknown',value:null,status:'under_review',sources:[source]},
    {field:'swingweight',unit:'kg·cm²',condition:'strung',value:null,status:'verified',
      range:{min:310,max:315,reports:2,median:null},sources:[source,{...source,url:'https://example.invalid/b'}]},
  ],
}

test('coverage distinguishes unknown conditions, gaps, conflicts and reviewed ranges',()=>{
  const {fields,rows,summary} = qualityReport([edition,{...edition,editionId:'2',measurements:[]}])
  assert.deepEqual(rows[0]?.unknownCondition,['weight','balance'])
  assert.deepEqual(rows[0]?.underReview,['pattern','balance:unknown'])
  assert.ok(rows[0]?.missing.includes('weight:unstrung'))
  assert.ok(!rows[0]?.missing.includes('weight:strung'))
  assert.ok(rows[0]?.missing.includes('color'))
  assert.equal(summary.withoutSwingweight,1)
  assert.equal(summary.withSwingweightRange,1)
  assert.equal(fields.find(f=>f.field==='swingweight:strung')?.known,1)
  assert.equal(fields.find(f=>f.field==='pattern')?.underReview,2)
  for (const f of fields) assert.equal(f.known+f.underReview+f.missing,2)
})

test('an empty catalogue has no invented gaps or readings',()=>{
  const report = qualityReport([])
  assert.equal(report.summary.withMissing,0)
  assert.deepEqual(report.rows,[])
})
