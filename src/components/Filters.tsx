import { useRef, useState } from 'react'
import { facets, fields, options, results, setRange, units, type Field, type Numeric, type Filters, type Item } from '../lib/catalog/search.ts'

type Props = {items:Item[], filters:Filters, apply:(filters:Filters)=>void}

export function toggle(filters:Filters, key:Field, value:string) {
  const values = filters[key] ?? []
  const ranges = {...filters.ranges}
  if (key in units) delete ranges[key as Numeric]
  return {...filters,ranges, [key]:values.includes(value) ? values.filter(v=>v!==value) : [...values,value]}
}

function Bounds({name,filters,apply,values}:Omit<Props,'items'> & {name:Numeric,values:string[]}) {
  const {min,max}=filters.ranges?.[name] ?? {min:'',max:''}
  return <>
    <div className="bounds">
      {(['min','max'] as const).map(side=>{
        const first = side==='min'
        const hint = parseFloat(first ? values[0]! : values.at(-1)!)
        return <label key={side}>{first?'Min':'Max'} {units[name]}
          <input type="number" min="0" step={name==='year'?1:'any'} inputMode={name==='year'?'numeric':'decimal'}
            aria-label={facets[name]+' '+side} placeholder={String(hint)} value={first?min:max}
            onChange={e=>{
              const value=e.target.value
              if (value && (!Number.isFinite(Number(value)) || Number(value)<0)) return
              apply(setRange(filters,name,first?value:min,first?max:value))
            }}/>
        </label>
      })}
    </div>
    {max && Number(min)>Number(max) && <p role="alert">Min must be at most Max.</p>}
  </>
}

export function Choices({items,filters,apply}:Props) {
  const [expanded,setExpanded] = useState<Partial<Record<Field,boolean>>>({})
  return fields.map(key=>{
    const values = options(items,key)
    if (!values.length) return null
    const visible = expanded[key] ? values : values.filter((value,index)=>index<6 || filters[key]?.includes(value))
    return <details key={key} open={['brand','head','year'].includes(key)}>
      <summary>{facets[key]}</summary>
      {key in units && <Bounds name={key as Numeric} filters={filters} apply={apply} values={values}/>}
      <div className="checks">
        {visible.map(value=><label key={value}>
          <input type="checkbox" checked={filters[key]?.includes(value) ?? false}
            onChange={()=>apply(toggle(filters,key,value))}/>{value}
        </label>)}
        {values.length>6 && <button type="button" aria-expanded={!!expanded[key]}
          onClick={()=>setExpanded({...expanded,[key]:!expanded[key]})}>
          {expanded[key]?'Show fewer':'Show all '+values.length}
        </button>}
      </div>
    </details>
  })
}

export function Drawer({items,filters,apply,query}:Props & {query:string}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft,setDraft] = useState(filters)
  const count = results(items,query,draft,'Brand A–Z').length
  return <>
    <button className="drawer-btn" onClick={()=>{setDraft(filters);dialog.current!.showModal()}}>
      <svg width="19" height="18" viewBox="0 0 20 18" stroke="currentColor" strokeWidth="1.6" fill="white" aria-hidden="true">
        <path d="M1 5h18M1 13h18"/><circle cx="7" cy="5" r="2.6"/><circle cx="14" cy="13" r="2.6"/>
      </svg>Filters
    </button>
    <dialog ref={dialog} aria-labelledby="filter-title">
      <div className="bar"><h2 id="filter-title">Filters</h2>
        <button onClick={()=>dialog.current!.close()}>Cancel</button></div>
      <div className="draft"><Choices items={items} filters={draft} apply={setDraft}/></div>
      <div className="bar">
        <button onClick={()=>setDraft({})}>Clear filters</button>
        <button className="primary" onClick={()=>{apply(draft);dialog.current!.close()}}>
          Show {count} {count===1?'result':'results'}
        </button>
      </div>
    </dialog>
  </>
}
