import assert from 'node:assert/strict'
import test from 'node:test'
import { createMatcher, normaliseName } from '../../src/lib/catalog/matching.ts'
import type { Edition } from '../../src/lib/catalog/search.ts'

const base:Edition = {
  editionId:'1',variantId:'10',brand:'Alder',family:'Arc',model:'Arc 100+ Gen8',
  aliases:['Arc Pro Plus'],color:'Navy',releaseYear:2024,editionName:null,limitedStatus:'standard',
  productCodes:['SHARED'],pattern:{mains:16,crosses:19},patternSources:[],patternUnderReview:false,
  source:{url:'https://example.invalid',credit:null},price:null,images:[],
  measurements:[
    {field:'head_size',value:100,unit:'in²',status:'verified',condition:'unknown',sources:[]},
    {field:'weight',value:318,unit:'g',status:'verified',condition:'strung',sources:[]},
  ],
}
const item = {brand:'ALDER',model:'Alder Arc100 Plus (8th gen)',modelYear:2024,pattern:'16x19',head:100,weight:300}
const match = createMatcher([base])

test('normalises typography, verified aliases and explicit generation labels',()=>{
  assert.equal(match(item).status,'supported')
  assert.equal(match({...item,model:'Arc Pro + Gen 8'}).comparisons[0]?.via,'alias')
  assert.deepEqual(normaliseName('Völkl','S–X 300 (16 × 19) V 3 (2025)'),
    normaliseName('Volkl','SX300 16x19 V3 2025'))
  assert.equal(normaliseName('Alder','V1 Classic').base,'v1classic')
  assert.equal(normaliseName('Alder','Max 200G').year,null)
  assert.notDeepEqual(normaliseName('Alder','Arc 2.0'),normaliseName('Alder','Arc 20'))
})

test('never match on a shared code, different brand, size or suffix alone',()=>{
  for (const model of ['Arc 100','Arc 100L','Arc 100 D','Arc 100 Tour','Arc 100+ Junior','Arc 98+','SHARED']) {
    assert.equal(match({...item,model}).status,'unmatched')
  }
  assert.equal(match({...item,brand:'Other',model:base.model}).status,'unmatched')
  assert.equal(match({...item,model:'Arc 100+ Gen7'}).status,'conflict')
  assert.equal(match({...item,model:'Arc 100+ Gen8 2023'}).status,'conflict')
  assert.equal(match({...item,modelYear:2025}).proposedEditionId,null)
  assert.equal(match({...item,pattern:'18x20'}).status,'conflict')
  assert.equal(match({...item,head:98}).status,'conflict')
})

test('preserve colourways and separate reissues without guessing on ties',()=>{
  const lookup = createMatcher([base,{...base,editionId:'2',color:'Red',limitedStatus:'limited'},
    {...base,editionId:'3',releaseYear:2022}])
  assert.equal(lookup(item).status,'ambiguous')
  assert.equal(lookup(item).proposedEditionId,null)
  assert.equal(lookup({...item,model:base.model+' Red'}).proposedEditionId,'2')
  assert.equal(lookup({...item,modelYear:2022}).proposedEditionId,'3')
  assert.equal(lookup({...item,modelYear:null}).status,'ambiguous')
  assert.equal(lookup({...item,model:base.model+' Blue'}).status,'unmatched')
})

test('missing context or disputed values require review, strung weight never conflicts with unstrung',()=>{
  assert.equal(match({...item,modelYear:null}).status,'review')
  assert.equal(match({...item,model:'Arc 100+'}).status,'review')
  assert.equal(match({...item,pattern:undefined}).status,'review')
  assert.equal(createMatcher([{...base,editionName:'Player specimen'}])(item).status,'review')
  assert.equal(createMatcher([{...base,patternUnderReview:true}])(item).status,'review')
  const withWeight = createMatcher([{...base,measurements:[...base.measurements,
    {field:'weight',value:305,unit:'g',status:'verified',condition:'unstrung',sources:[]}]}])
  assert.deepEqual(withWeight(item).comparisons[0]?.conflicts,['weight'])
  assert.equal(withWeight({...item,weight:305}).status,'supported')
})
