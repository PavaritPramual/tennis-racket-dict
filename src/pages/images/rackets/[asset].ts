import { readFileSync } from 'node:fs'
import { demo, editions } from '../../../site/data.ts'

export function getStaticPaths() {
  const files = new Set(editions.flatMap(e => e.images.map(i => i.path)))
  return [...files].map(path => ({params:{asset:path.split('/').at(-1)!},props:{path}}))
}

export async function GET({props:{path}}:{props:{path:string}}) {
  if (demo) {
    const e = editions.find(entry => entry.images[0]?.path === path)!
    const { illustration } = await import('../../../../tests/fixtures/racket.ts')
    return new Response(await illustration(e.color,e.pattern!))
  }
  return new Response(readFileSync('data/approved'+path))
}
