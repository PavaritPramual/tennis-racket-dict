import test from 'node:test'
import assert from 'node:assert/strict'
import { discover } from '../../src/lib/catalog/discovery.ts'

const header = 'racquet_brands,racquet_models'
const csv = (...rows:string[]) => Buffer.from('\uFEFF' + [header,...rows].join('\r\n') + '\r\n')
const frame = {brand:'Alder',model:'Arc 100',editionId:'7',aliases:['ARC 100','A100']}

test('UTF-8 CSV keeps quoted punctuation and all repeated record references', () => {
  const input = csv('Arc,"Blade, ""Pro"""','Völk,Delta 98',' VO\u0308LK , Delta  98 ', '', 'Arc,X')
  const result = discover(input,null)
  assert.deepEqual(result.summary,{rows:4, brands:2, uniqueNames:3, repeatedRows:1, comparedEditions:null,
    uncompared:3, unmatched:0, possible:0, ambiguous:0})
  assert.equal(result.candidates[0]?.model,'Blade, "Pro"')
  assert.deepEqual(result.candidates[1]?.records,[3,4])
  assert.deepEqual(result.candidates[2]?.records,[5])
  assert.deepEqual(discover(input,null),result)
})

test('only compare names within a brand and preserve year, punctuation and variant suffixes', () => {
  const input = csv('Alder,Arc 100','ALDER,A100','Ash,Arc 100','Alder,Arc 100+',
    'Alder,Arc 100 L','Alder,Arc 100 (2020)','Alder,Arc 100 16x19')
  const data = discover(input,[frame,{...frame,editionId:'8',aliases:[]}])
  assert.equal(data.summary.unmatched,5)
  assert.equal(data.summary.possible,1)
  assert.equal(data.summary.ambiguous,1)
  assert.deepEqual(data.candidates[0]?.editionIds,['7','8'])
  assert.deepEqual(data.candidates[1]?.editionIds,['7'])
  assert.equal(discover(input,[]).summary.unmatched,7)
  assert.equal(discover(csv('Alder,Arc 100'),[frame]).summary.possible,1)
})

test('invalid files reject the whole import, including unexpected columns and invalid encoding', () => {
  for (const input of [csv(),csv('Alder,Arc','Ash,'),csv('  ,Arc'),csv(header),
    csv('Alder,"Arc'),csv('Alder,Arc,300'),csv('Alder'),csv('Alder,'+'x'.repeat(257)),
    Buffer.from('brand,model\nAlder,Arc'),Buffer.from([255,254])]) {
    assert.throws(() => discover(input,[]))
  }
})
