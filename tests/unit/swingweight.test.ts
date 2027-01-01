import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregateSwingweight, observedRange, swingweightReviews } from '../../src/lib/catalog/swingweight.ts'
import { specs } from '../../src/lib/catalog/snapshot.ts'

const reading = (id:string, value:number, condition='strung') => ({
  field:'swingweight',edition_id:'9',condition,raw_value:String(value),raw_unit:'kg·cm²',
  url:'https://example.invalid/'+id,credit:null,
})
const review = (values:number[]) => ({
  editionId:'9',condition:'strung',reviewer:'Reviewer',reason:'Independent comparable measurements',
  reports:values.map((value,i)=>({value,urls:[reading(String(i),value).url],origin:'experiment-'+i})),
})
const calculate = (values:number[]) => aggregateSwingweight(
  values.map((v,i)=>reading(String(i),v)),swingweightReviews.parse([review(values)]))

test('one report is scalar, two give bounds, three or more include the median',()=>{
  assert.deepEqual(calculate([319]),{value:319,status:'verified'})
  assert.deepEqual(calculate([325,318]).range,{reports:2,min:318,max:325,median:null})
  assert.deepEqual(calculate([318,320,322,325,321]).range,{reports:5,min:318,max:325,median:321})
  assert.deepEqual(calculate([325,320,318,321]).range,{reports:4,min:318,max:325,median:320.5})
  assert.deepEqual(calculate([320,320,320]).range,{reports:3,min:320,max:320,median:320})
  assert.equal(calculate([319,322,410]).status,'under_review')
})

test('group copies by reviewed origin and preserve equal independent values',()=>{
  const decision = review([318,320,320])
  decision.reports[0]!.urls.push(reading('copy',318).url)
  const reviews = swingweightReviews.parse([decision])
  const facts = [reading('0',318),reading('copy',318),reading('1',320),reading('2',320),reading('0',318)]
  const result = aggregateSwingweight(facts,reviews)
  assert.deepEqual(result.range,{reports:3,min:318,max:320,median:320})
  assert.deepEqual(aggregateSwingweight(facts.reverse(),reviews),result)
  assert.equal(aggregateSwingweight([...facts,reading('3',320)],reviews).status,'under_review')
  assert.equal(aggregateSwingweight([reading('0',319),reading('1',320)],reviews).status,'under_review')
  assert.equal(aggregateSwingweight([reading('0',319),reading('0',320)],reviews).status,'under_review')
  assert.equal(aggregateSwingweight(facts,[]).status,'under_review')
  assert.deepEqual(aggregateSwingweight([reading('0',318),reading('copy',318)],[]),
    {value:318,status:'verified'})
})

test('conditions, units, edition boundaries and non-swingweight conflicts stay isolated',()=>{
  const reviews = swingweightReviews.parse([review([320,322])])
  const group = [reading('0',320),reading('1',322)]
  const result = specs([...group,reading('0',290,'unstrung'),reading('0',300,'unknown'),
    reading('1',303,'unknown'),...group.map(f=>({...f,field:'weight',raw_unit:'g'}))],reviews)
  assert.equal(result.measurements.length,4)
  assert.equal(result.measurements[0]!.status,'verified')
  assert.equal(result.measurements[1]!.value,290)
  assert.equal(result.measurements[2]!.status,'under_review')
  assert.equal(result.measurements[3]!.status,'under_review')
  assert.throws(()=>specs([{...group[0]!,raw_unit:'g'}],reviews))
  assert.throws(()=>aggregateSwingweight([...group,reading('0',280,'unstrung')],reviews))
  assert.throws(()=>aggregateSwingweight([...group,{...group[0]!,edition_id:'10'}],reviews))
})

test('reject ambiguous origin assignments and invalid range metadata',()=>{
  const r = review([318,325])
  assert.throws(()=>swingweightReviews.parse([r,r]))
  assert.throws(()=>swingweightReviews.parse([{...r,condition:'unknown'}]))
  assert.throws(()=>swingweightReviews.parse([{...r,reports:[r.reports[0],r.reports[0]]}]))
  assert.throws(()=>swingweightReviews.parse([{...r,reports:[r.reports[0],{...r.reports[1],origin:'experiment-0'}]}]))
  for(const [reports,min,max,median] of [[1,300,325,null],[2,300,325,311],[3,300,325,null],
    [3,325,300,310],[3,300,325,400]]) {
    assert.throws(()=>observedRange.parse({reports,min,max,median}))
  }
})
