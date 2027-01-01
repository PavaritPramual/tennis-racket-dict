import type { Edition } from '../../src/lib/catalog/search.ts'
import { aggregateSwingweight, swingweightReviews } from '../../src/lib/catalog/swingweight.ts'

// Deliberately fictitious. These examples never enter the intake or approval workflow.
const models = [
  ['Alder','Arc 97',97,310,16,19,'Olive Green','Midnight Navy'],
  ['Alder','Arc 100 D',100,305,18,19,'Midnight Navy','Olive Green'],
  ['Alder','Arc 100 L',100,280,16,19,'Clay Red','Slate Blue'],
  ['Brava','Pace 98',98,305,16,19,'Cobalt Blue','Lemon'],
  ['Brava','Pace 100',100,300,16,19,'Coral','Cobalt Blue'],
  ['Canto','Line 97 Pro',97,320,18,20,'Graphite','Burgundy'],
  ['Canto','Line 104',104,290,16,19,'Olive Green','Ivory'],
  ['Dune','Drift 100',100,300,16,20,'Sand','Midnight Navy'],
  ['Elm','Rail 98+',98,315,18,20,'Graphite','Clay Red'],
  ['Fjord','Rise 105',105,275,16,19,'Burgundy','Slate Blue'],
] as const
const source = {url:'https://example.invalid/fixture',credit:'Synthetic reference'}
const editions:Edition[] = []
function exampleRange(editionId:string,values:number[]):Edition['measurements'][number] {
  const sources = values.map((_,i)=>({url:source.url+'-'+i,credit:'Synthetic reference '+(i+1)}))
  const reports = values.map((value,i)=>({origin:'private-lab-'+i,urls:[sources[i]!.url],value}))
  const reviews = swingweightReviews.parse([{editionId,condition:'strung',reports,
    reviewer:'Fixture reviewer',reason:'Independent test reports'}])
  const rows = values.map((value,i)=>({edition_id:editionId,condition:'strung',
    raw_value:String(value),url:sources[i]!.url}))
  return {field:'swingweight',unit:'kg·cm²',condition:'strung',sources,...aggregateSwingweight(rows,reviews)}
}
for (const [i,[brand,model,head,weight,mains,crosses,a,b]] of models.entries()) {
  for (const [j,color] of (i===1 ? [a,b,'Ivory'] : [a,b]).entries()) {
    const measure = (field:Edition['measurements'][number]['field'], value:number, unit:string,
      condition:Edition['measurements'][number]['condition']='unknown'): Edition['measurements'][number] =>
      ({field,unit,condition,status:'verified',value,sources:[source]})
    const id = String(90001+editions.length)
    const measurements = [measure('head_size',head,'in²'),measure('weight',weight,'g','unstrung'),
      measure('weight',weight+16,'g','strung'),measure('length',27,'in'),
      measure('balance',315+i,'mm','unstrung'),measure('swingweight',320+i,'kg·cm²','strung'),
      measure('stiffness',62+i,'RA'),measure('beam',22,'mm')]
    if (i===0) {
      measurements[5] = exampleRange(id,j===0 ? [318,320,322,325,321] : [318,325])
      measurements.push(measure('swingweight',290,'kg·cm²','unstrung'))
    }
    if (i===9) {
      measurements.splice(5,1)
      measurements[1]!.condition = 'unknown'
      measurements[0]!.value = null
      measurements[0]!.status = 'under_review'
    }
    editions.push({
      editionId:id,variantId:String(100+i),brand,model,family:model.split(' ')[0]!,color,
      editionName:j===2 ? 'Club Edition' : null,limitedStatus:j===2 ? 'limited' : 'standard',
      releaseYear:j===0 ? 2023 : 2025,productCodes:['RI-'+(101+i)],aliases:[model.replaceAll(' ','')],
      measurements,source,pattern:{mains,crosses},patternUnderReview:false,patternSources:[source],
      images:i===9 ? [] : [{path:'/images/rackets/'+id+'.png',alt:color+' frame illustration',source}],
      price:i===9 ? null : {currency:'USD',cents:19900+i*500,taxBasis:'excluded',label:'US launch MSRP',source},
    })
  }
}
export const preview = {schemaVersion:1,editions}
