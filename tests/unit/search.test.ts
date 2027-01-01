import { test } from 'node:test'
import assert from 'node:assert/strict'
import { project, pathFor, racketName, results, options, parseState, encodeState, type Edition } from '../../src/lib/catalog/search.ts'

const item: Edition = {
  editionId:'9',variantId:'1',brand:'Alder',family:'Arc',model:'Arc 100 D',color:'Navy',releaseYear:2024,
  editionName:null,limitedStatus:'standard',productCodes:['AB-02'],aliases:['Test D+'],
  source:{url:'https://example.invalid',credit:null},pattern:{mains:18,crosses:19},
  patternSources:[],patternUnderReview:false,measurements:[],images:[],
  price:{currency:'USD',cents:11100,label:'Launch price',taxBasis:'unknown',source:{url:'https://example.invalid',credit:null}},
}
const a = project(item)
test('combined labels keep an existing brand and distinguish longer words', () => {
  assert.equal(racketName(a),'Alder Arc 100 D')
  assert.equal(racketName({...a,model:'ALDER Classic'}),'ALDER Classic')
  assert.equal(racketName({...a,model:'Alderwood'}),'Alder Alderwood')
  assert.equal(racketName({...a,model:'Alder'}),'Alder')
})
const b = project({...item,editionId:'10',releaseYear:2025,color:'Mint'})
const c = project({...item,editionId:'11',releaseYear:2025,color:'Blue',limitedStatus:'limited'})
test('historical filters support open bounds, decimals, URL state and unresolved data',()=>{
  const all = [{...a,head:'67 in²',year:'Unknown',length:'26.875 in'},
    {...b,head:'90 in²',year:'2003',length:'27 in'},{...c,head:'125 in²',year:'1983'},a]
  const find = (q:string)=>{
    const state=parseState(q,all)
    assert.deepEqual(parseState(encodeState(state),all),state)
    return results(all,'',state.filters,'Brand A–Z')
  }
  assert.equal(find('?headMax=90').length,2)
  assert.equal(find('?headMin=80&headMax=92&yearMax=2005')[0]?.head,'90 in²')
  assert.equal(find('?headMin=110')[0]?.head,'125 in²')
  assert.equal(find('?lengthMax=26.9')[0]?.length,'26.875 in')
  assert.equal(find('?headMax=90&yearMin=1900').length,1)
  assert.equal(find('?headMin=91&headMax=85').length,0)
  assert.equal(find('?headMin=NaN&headMax=-90').length,4)
})
test('shared codes, suffixes, same-year releases and combined filters', () => {
  const all = [a,b,c]
  for (const q of ['AB02','Alder 100D','test d+','Arc 100 D']) assert.equal(results(all,q,{},'Brand A–Z').length,3)
  assert.deepEqual(results(all,'AB-02',{year:['2025'],pattern:['18×19']},'Brand A–Z'),[c,b])
  assert.deepEqual(results(all,'100D+',{},'Model A–Z'),[])
  assert.equal(pathFor(project({...item,releaseYear:2020}).editionId),'/rackets/9/')
  assert.equal('price' in a || 'source' in a,false)
})
test('strung, unresolved and unknown readings cannot enter unstrung filter', () => {
  const measurement = {field:'weight',unit:'g',condition:'strung',status:'verified',value:300,sources:[item.source]} as const
  const rows = (['strung','unknown','unstrung'] as const).map(condition => project({...item,
    measurements:[{...measurement,condition,sources:[item.source]}]}))
  const conflict = project({...item,patternUnderReview:true,
    measurements:[{...measurement,condition:'unstrung',status:'under_review',sources:[item.source]}]})
  assert.deepEqual(options([...rows,conflict],'weight'),['300 g'])
  assert.deepEqual(results([...rows,conflict],'',{weight:['300 g']},'Brand A–Z'),[rows[2]])
  assert.equal(conflict.pattern,'Under review')
})
test('view, query, selection, sort and multi-value filters round-trip through the URL', () => {
  const state = parseState('?q=Arc&pick=10&brand=Alder&year=2024&year=2025&weight=garbage&sort=Newest+first&view=grid&hide=1',[a,b])
  assert.deepEqual(state.filters.weight,[])
  assert.deepEqual(parseState(encodeState(state),[a,b]),state)
})
