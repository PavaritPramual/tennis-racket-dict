import { readFileSync } from 'node:fs'
import { project, results, type Edition } from '../lib/catalog/search.ts'

export const demo = process.env.RACKET_MODE === 'fixture'
export const local = process.env.RACKET_MODE === 'local'
const input = '.catalogue/' + (demo ? 'fixture' : local ? 'local' : 'approved') + '.json'
export const editions:Edition[] = JSON.parse(readFileSync(input,'utf8')).editions
export const index = results(editions.map(project),'',{},'Brand A–Z')
