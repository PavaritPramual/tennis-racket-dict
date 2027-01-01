import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { runDiscovery } from '../../scripts/discover.ts'

test('private import keeps source versions and rechecks a changed catalogue without appending', async t => {
  const root = mkdtempSync(join(tmpdir(),'racket-discovery-'))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  const csv = join(root,'names.csv')
  const input = 'racquet_brands,racquet_models\nAlder,Arc 100\nAlder,Arc 100\n'
  writeFileSync(csv,input)
  await assert.rejects(runDiscovery(root,[csv]),/Missing private/)
  const first = await runDiscovery(root,[csv,'--without-catalogue'])
  assert.equal(first.uncompared,1)
  assert.equal(first.repeatedRows,1)
  assert.equal(first.output,join(root,'private/discovery/report.json'))
  const archive = join(root,'private/discovery/sources')
  const original = join(archive,first.sha256 + '.csv')
  assert.equal(readFileSync(original,'utf8'),input)
  assert.equal((await runDiscovery(root,[csv,'--without-catalogue'])).changed,false)

  const snapshot = join(root,'private/local-review.json')
  const empty = JSON.stringify({schemaVersion:1,editions:[]})
  writeFileSync(snapshot,empty)
  const second = await runDiscovery(root,[csv])
  assert.equal(second.changed,true)
  assert.equal(second.unmatched,1)
  assert.equal(second.uncompared,0)
  writeFileSync(csv,input + 'Alder,Arc 100+\n')
  assert.equal((await runDiscovery(root,[csv])).uniqueNames,2)
  assert.equal(readFileSync(snapshot,'utf8'),empty)
  assert.equal(readFileSync(original,'utf8'),input)
  assert.equal(readdirSync(archive).length,2)
  assert.deepEqual(readdirSync(root).sort(),['names.csv','private'])
})

test('failed input, corrupt archives and invalid snapshots preserve the last good report', async t => {
  const root = mkdtempSync(join(tmpdir(),'racket-discovery-'))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  const csv = join(root,'names.csv')
  mkdirSync(join(root,'private'))
  const snapshot = join(root,'private/local-review.json')
  writeFileSync(snapshot,JSON.stringify({schemaVersion:1,editions:[]}))
  const input = 'racquet_brands,racquet_models\nAlder,Arc 100'
  writeFileSync(csv,input)
  const {output,sha256} = await runDiscovery(root,[csv])
  const good = readFileSync(output)
  writeFileSync(csv,input + '\nAsh,')
  await assert.rejects(runDiscovery(root,[csv]),/record 3/)
  writeFileSync(csv,input)
  writeFileSync(join(root,'private/discovery/sources',sha256 + '.csv'),'bad cache')
  await assert.rejects(runDiscovery(root,[csv]),/Cached CSV/)
  writeFileSync(snapshot,'{}')
  await assert.rejects(runDiscovery(root,[csv]),{name:'ZodError'})
  assert.deepEqual(readFileSync(output),good)
})
