import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { saveSnapshot } from '../../src/lib/catalog/snapshot.ts'

test('invalid output cannot replace the last validated snapshot', t => {
  const dir = mkdtempSync(join(tmpdir(),'racket-snapshot-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const path = join(dir,'snapshot.json')
  const empty = {schemaVersion:1,editions:[]}
  assert.equal(saveSnapshot(path,empty),0)
  const prior = readFileSync(path,'utf8')
  assert.throws(() => saveSnapshot(path,{...empty,raw_record:'private'}))
  assert.throws(() => saveSnapshot(path,{...empty,editions:[{reviewer:'private'}]}))
  assert.equal(readFileSync(path,'utf8'),prior)
  assert.deepEqual(readdirSync(dir),['snapshot.json'])
})
