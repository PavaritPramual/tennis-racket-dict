import { useRef, useState } from 'react'
import { facets, fields, options, results, type Filters, type Item } from '../lib/catalog/search.ts'

type Props = {items:Item[], filters:Filters, apply:(filters:Filters)=>void}

export function toggle(filters:Filters, key:keyof Filters, value:string) {
  const values = filters[key] ?? []
  return {...filters, [key]:values.includes(value) ? values.filter(v=>v!==value) : [...values,value]}
}

export function Choices({items,filters,apply}:Props) {
  return fields.map(key=>{
    const values = options(items,key)
    if (!values.length) return null
    return <details key={key} open>
      <summary>{facets[key]}</summary>
      <div className="checks">
        {values.map(value=><label key={value}>
          <input type="checkbox" checked={filters[key]?.includes(value) ?? false}
            onChange={()=>apply(toggle(filters,key,value))}/>{value}
        </label>)}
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
