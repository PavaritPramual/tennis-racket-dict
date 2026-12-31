import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseBatch } from '../../src/lib/catalog/input.ts'

const example = () => JSON.parse(readFileSync(new URL('../fixtures/intake.json',import.meta.url),'utf8'))

test('input hash ignores ordering and changes with evidence', () => {
  const a = example()
  const {hash} = parseBatch(a)
  a.rows[0].claims.reverse()
  a.rows.reverse()
  assert.equal(parseBatch(a).hash,hash)
  a.rows[0].claims[0].amount = '200'
  assert.notEqual(parseBatch(a).hash,hash)
})

test('rejects invalid units, implicit conditions and attempts to grant export rights', () => {
  for (const changes of [{unit:'oz'}, {value:'NaN'}, {value:'0'}, {condition:undefined}, {publicExport:true}]) {
    const a = example()
    Object.assign(a.rows[0].claims[3],changes)
    assert.throws(() => parseBatch(a), /rows.0.claims.3/)
  }
})

test('refuses duplicate locations, assertions, invalid sources and private URLs', () => {
  const a = example()
  assert.throws(() => parseBatch({...a, rows:[...a.rows,a.rows[0]]}))
  for (const changes of [{kind:'other'},{rights:'allowed'},{url:'https://example.invalid/?token=private'}]) {
    assert.throws(() => parseBatch({...a, source:{...a.source,...changes}}))
  }
  a.rows[0].claims.push(a.rows[0].claims[0])
  assert.throws(() => parseBatch(a))
})
