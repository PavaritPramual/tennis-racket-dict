import { deepStrictEqual, ok } from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathFor, project, results, type Edition } from '../src/lib/catalog/search.ts'

export function verifySite(root:string, editions:Edition[], demo:boolean) {
  const index = 'data/v1/rackets.json'
  const expected = new Set(['index.html','404.html',index])
  for (const edition of editions) {
    expected.add(pathFor(edition.editionId).slice(1)+'index.html')
    for (const image of edition.images) expected.add(image.path.slice(1))
  }
  const files = new Set<string>()
  for (const file of readdirSync(root,{recursive:true,withFileTypes:true})) {
    if (file.isDirectory()) continue
    const name = relative(root,join(file.parentPath,file.name)).split(sep).join('/')
    ok(file.isFile() && (expected.has(name) || /^_astro\/[\w.-]+\.(css|js)$/.test(name)),
      'Unexpected output: '+name)
    files.add(name)
  }
  for (const path of expected) ok(files.has(path),'Missing output: '+path)
  const read = (name:string)=>readFileSync(join(root,name),'utf8')
  deepStrictEqual(JSON.parse(read(index)),results(editions.map(project),'',{},'Brand A–Z'))
  for (const file of files) {
    if (file.startsWith('images/')) continue
    const text = read(file)
    ok(!/POSTGRES_PASSWORD=|postgres(ql)?:\/\/|BEGIN [A-Z ]*PRIVATE KEY|data\/staging\/|data\/raw\//i.test(text),
      'Possible private content: '+file)
    if (!demo) ok(!/example\.invalid\/fixture|Design preview — fictional|Synthetic reference/.test(text),
      'Preview content: '+file)
    if (!file.endsWith('.html')) continue
    for (const [,path] of text.matchAll(/(?:href|src|component-url|renderer-url)="\/([^"?#]*)/g)) {
      const target = path && !path.endsWith('/') ? path : (path ?? '')+'index.html'
      ok(files.has(target),'Missing target '+target+' in '+file)
    }
  }
}
