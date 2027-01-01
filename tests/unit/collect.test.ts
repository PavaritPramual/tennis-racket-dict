import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectSpecs } from '../../src/lib/catalog/collect.ts'
import { parseBatch } from '../../src/lib/catalog/input.ts'

const frame = {id:'arc-100',brand:'Alder',model:'Arc 100',year:2021}
const specs = {headSizeSqIn:100,lengthIn:27.5,stringPattern:[16,19],beamMm:[21,22,21],
  unstrungWeightG:300,strungWeightG:318,balanceMm:315,strungBalanceMm:325}
const input = (racquets:unknown[]) => Buffer.from(JSON.stringify({version:1,racquets}))
const pj = `// Example feed
window.RACKETS = [{id:'arc', brand:'Alder', model:'Arc', headSize:98, length:27, pattern:'18x20',
  beam:'21.5', weight:305, balance:32.1, swingweight:322, swingweightType:'strung', stiffness:null,}];`

test('Stringbed keeps both conditions and only emits supported measurement claims', () => {
  const [r] = collectSpecs('stringbed',input([{...frame,specs,price:99,image:'x',colourways:['Red']}]))
  assert(r)
  assert.deepEqual(r.variableBeamMm,[21,22,21])
  assert.equal(r.modelYear,2021)
  assert.deepEqual(r.claims.filter(c=>'unit' in c).filter(c=>c.field==='weight'||c.field==='balance')
    .map(c=>[c.field,c.value,c.unit,c.condition]),[
    ['weight','300','g','unstrung'],['weight','318','g','strung'],
    ['balance','315','mm','unstrung'],['balance','325','mm','strung']])
  assert.deepEqual(r.claims.slice(0,4).map(c=>c.field),['mains','crosses','head_size','length'])
  assert.equal(r.claims.length,8)
  parseBatch({schemaVersion:1,source:{key:'demo',kind:'other',url:'https://example.invalid/specs',
    publisher:'Example',version:'1',usage:'candidate'},rows:[{locator:r.id,claims:r.claims}]})
})

test('PJ Cup converts centimetres to mm and leaves tapered profiles outside scalar claims', () => {
  const [r] = collectSpecs('pj-cup',Buffer.from(pj))
  assert(r)
  assert.equal(r.claims.find(c=>c.field==='balance')?.value,'321')
  assert.equal(r.claims.find(c=>c.field==='beam')?.value,'21.5')
  assert(!r.claims.some(c=>c.field==='stiffness'))
  assert.deepEqual(r.claims.find(c=>c.field==='swingweight'),
    {item:'arc:strung',field:'swingweight',value:'322',unit:'kg·cm²',condition:'strung'})
  for (const profile of ['21/23/21','21.5→20.5']) {
    const [taper] = collectSpecs('pj-cup',Buffer.from(pj.replace('21.5',profile)))
    assert.equal(taper?.variableBeamMm,profile)
    assert(!taper?.claims.some(c=>c.field==='beam'))
  }
})

test('reject duplicate IDs, invalid measurements, changed contracts and executable content', () => {
  const r = {...frame,specs}
  assert.throws(()=>collectSpecs('stringbed',input([r,r])),/Repeated source/)
  for (const patch of [{lengthIn:0},{stringPattern:[16]},{balanceMm:'320'},{headSizeSqIn:-10}]) {
    assert.throws(()=>collectSpecs('stringbed',input([{...frame,specs:{...specs,...patch}}])))
  }
  for (const text of [pj.replace('strung','unstrung'),pj.replace('18x20','18x0'),
    pj.replace('322','Math.round(322)'),pj+' extraCode()',pj.replace('window.RACKETS','another')]) {
    assert.throws(()=>collectSpecs('pj-cup',Buffer.from(text)))
  }
})
