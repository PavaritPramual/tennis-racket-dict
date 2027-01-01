import JSON5 from 'json5'
import { z } from 'zod'
import { label, units, type Claim } from './input.ts'

const positive = z.number().positive()
const identity = z.object({id:label.max(220), brand:label, model:label, year:z.int().min(1000).max(9999).nullish()})
const count = z.int().min(1).max(99)
const specs = z.object({
  headSizeSqIn:positive, lengthIn:positive, stringPattern:z.tuple([count,count]),
  unstrungWeightG:positive.nullish(), balanceMm:positive.nullish(), strungWeightG:positive.nullish(),
  strungBalanceMm:positive.nullish(), swingweight:positive.nullish(), stiffnessRa:positive.nullish(),
  beamMm:z.tuple([positive,positive,positive]).nullish(),
})
const stringbed = z.object({
  version:z.literal(1), racquets:z.array(identity.extend({specs})).min(1),
})
const pjCup = z.array(identity.extend({
  headSize:positive, length:positive, pattern:z.string().regex(/^[1-9]\d?x[1-9]\d?$/),
  weight:positive.nullable(), balance:positive.nullable(), swingweight:positive.nullable(),
  swingweightType:z.literal('strung'), stiffness:positive.nullable(),
  beam:z.string().regex(/^\d+(?:\.\d+)?(?:[\/→]\d+(?:\.\d+)?)*$/).nullable(),
})).min(1)

function readPjCup(text:string) {
  // Only parse a data literal. Never execute a downloaded script.
  const match = /^(?:\s*\/\/[^\r\n]*[\r\n]+)*\s*window\.RACKETS\s*=\s*(\[[\s\S]*\])\s*;\s*$/.exec(text)
  if (!match) throw new Error('Unexpected PJ Cup data wrapper')
  return pjCup.parse(JSON5.parse(match[1]!)).map(r => {
    const beam = r.beam?.split(/[\/→]/).map(Number)
    const mm = r.balance == null ? null : r.balance * 10
    if (mm !== null && !Number.isInteger(mm)) throw new Error('Unexpected balance precision')
    return {...r, specs:specs.parse({
      headSizeSqIn:r.headSize, lengthIn:r.length, stringPattern:r.pattern.split('x').map(Number),
      unstrungWeightG:r.weight, balanceMm:mm, swingweight:r.swingweight, stiffnessRa:r.stiffness,
      beamMm:beam?.length === 1 ? [beam[0],beam[0],beam[0]] : beam?.length === 3 ? beam : null,
    }), beamProfile:r.beam}
  })
}

type Observation = Extract<Claim,{unit:string}>
function measurements(id:string, s:z.infer<typeof specs>) {
  const claims:(Observation | Extract<Claim,{field:'mains'|'crosses'}>)[] = [
    {item:id, field:'mains',value:s.stringPattern[0]},
    {item:id, field:'crosses',value:s.stringPattern[1]},
  ]
  function add(field:Observation['field'], value:number | null | undefined,
    condition:Observation['condition'] = 'unknown') {
    if (value == null) return
    const item = condition === 'strung' ? id + ':strung' : id
    claims.push({item,field,value:String(value),unit:units[field],condition})
  }
  add('head_size',s.headSizeSqIn)
  add('length',s.lengthIn)
  add('weight',s.unstrungWeightG,'unstrung')
  add('weight',s.strungWeightG,'strung')
  add('balance',s.balanceMm,'unstrung')
  add('balance',s.strungBalanceMm,'strung')
  add('swingweight',s.swingweight,'strung')
  add('stiffness',s.stiffnessRa)
  const beam = s.beamMm
  if (beam && beam.every(width => width === beam[0])) add('beam',beam[0])
  return claims
}

export type Collector = 'stringbed' | 'pj-cup'

export function collectSpecs(key:Collector, bytes:Uint8Array) {
  const text = new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  const data = key === 'pj-cup' ? readPjCup(text) : stringbed.parse(JSON.parse(text)).racquets
  const seen = new Set<string>()
  return data.map(r => {
    const {id,brand,model,year,specs:s} = r
    if (seen.has(id)) throw new Error('Repeated source record ID ' + id)
    seen.add(id)
    const claims = measurements(id,s)
    const beamProfile = 'beamProfile' in r ? r.beamProfile : s.beamMm
    return {
      id,brand,model,modelYear:year ?? null,
      variableBeamMm:claims.some(c=>c.field==='beam') ? null : beamProfile ?? null,
      claims,
    }
  })
}
