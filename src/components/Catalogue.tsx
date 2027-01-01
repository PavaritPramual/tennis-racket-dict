import { useEffect, useState } from 'react'
import { encodeState, fields, orders, parseState, pathFor, racketName, results, facets, numeric, setRange, units, type Item, type Sort } from '../lib/catalog/search.ts'
import { Logo } from './Logo.tsx'
import { Facts, Paint, Photo } from './Frame.tsx'
import { Choices, Drawer, toggle } from './Filters.tsx'

type State = ReturnType<typeof parseState>

function remember(id:string) {
  try {
    sessionStorage.setItem('results',JSON.stringify({search:location.search, y:scrollY, id}))
  } catch { /* Storage is optional. The URL still contains the catalogue state. */ }
}

function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('results') ?? 'null')
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    if (saved?.search !== location.search || (navigation?.type !== 'back_forward' && location.hash !== '#return')) return
    const row = document.querySelector<HTMLButtonElement>('[data-edition="'+CSS.escape(saved.id)+'"]')
    if (!row) return
    row.focus({preventScroll:true})
    window.scrollTo(0,saved.y)
    const rect = row.getBoundingClientRect()
    if (rect.bottom < 44 || rect.top > innerHeight-44) row.scrollIntoView({block:'center'})
  } catch { /* Ignore stale or unavailable storage. */ }
}

function Top({state,update}:{state:State,update:(patch:Partial<State>)=>void}) {
  return <header><div className="mast">
    <Logo/>
    <label className="search">
      <svg width="22" height="22" aria-hidden="true" stroke="currentColor" strokeWidth="1.7" fill="none">
        <circle cx="9" cy="9" r="7"/><path d="M14 14l6 6"/>
      </svg>
      <input type="search" placeholder="Search rackets by name or code" aria-label="Search rackets"
        value={state.query} onChange={e=>update({query:e.target.value})}/>
    </label>
    <div className="views" role="group" aria-label="Catalogue view">
      {[false,true].map(grid=><button key={String(grid)} aria-pressed={grid===state.grid} onClick={()=>update({grid})}>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
          <path d={grid?'M1 1h7v7H1zM10 1h7v7h-7zM1 10h7v7H1zM10 10h7v7h-7z':'M1 2h16v2H1zM1 8h16v2H1zM1 14h16v2H1z'}/>
        </svg>{grid?'Grid':'List'}
      </button>)}
    </div>
  </div></header>
}

function Preview({item}:{item:Item}) {
  return <aside className="preview" aria-label="Selected racket">
    <div className="byline"><b>{item.brand}</b><span>{item.year}</span></div>
    <h2>{item.model}</h2>
    <Paint item={item}/>
    {item.image ? <Photo item={item}/> :
      <dl className="overview">
        <div><dt>Family</dt><dd>{item.family}</dd></div>
        <div><dt>Length</dt><dd>{item.length}</dd></div>
        {!!item.productCodes.length && <div><dt>Product code</dt><dd>{item.productCodes.join(', ')}</dd></div>}
      </dl>}
    <Facts item={item}/>
    <a className="primary" href={pathFor(item.editionId)} onClick={()=>remember(item.editionId)}>
      View details <span aria-hidden="true">→</span>
    </a>
  </aside>
}

function Empty({error=false}:{error?:boolean}) {
  return <main id="main" className="empty">
    <svg viewBox="0 0 220 146" width="220" aria-hidden="true">
      <g transform="translate(110 76) skewX(-24) scale(1 .78) translate(-110 -76)">
        <rect x="24" y="13" width="172" height="126" rx="3" fill="#def0e6"/>
        <path d="M36 24H184V128H36ZM36 37H184M36 115H184M110 24V128M65 37V115M155 37V115M65 76H155" fill="none" stroke="#35795f" strokeWidth="2.5"/>
      </g>
      <ellipse cx="146" cy="104" rx="22" ry="6" fill="#093d31" opacity=".2"/>
      <circle cx="146" cy="76" r="21" fill="#ddf477" stroke="#174635" strokeWidth="2"/>
      <path d="M126 70Q153 68 151 96M141 56Q146 80 166 80" fill="none" stroke="#174635" strokeWidth="2"/>
    </svg>
    <h1>{error?'Couldn’t load the catalogue':'No approved editions yet'}</h1>
    <p>{error?'Check your connection and try again.':'Rackets will appear here once their release details and sources have been verified.'}</p>
    {error && <button className="primary" onClick={()=>location.reload()}>Try again</button>}
  </main>
}

function Browse({items}:{items:Item[]}) {
  const [state,setState] = useState(()=>{
    const initial = parseState(location.search,items)
    if (!location.search && matchMedia('(min-width: 960px)').matches) initial.selected = items[0]?.editionId ?? ''
    return initial
  })
  const {filters,grid,query,order,hidden} = state
  const matches = results(items,query,filters,order)
  const selected = matches.find(item=>item.editionId===state.selected)
  const active = fields.flatMap(key=>(filters[key] ?? []).map(value=>({key,value})))
  const ranges = numeric.filter(key=>filters.ranges?.[key])
  function update(patch:Partial<State>) {
    const next = {...state,...patch}
    if (next.selected && !results(items,next.query,next.filters,next.order).some(i=>i.editionId===next.selected)) {
      next.selected = ''
    }
    history.replaceState(null,'','/'+encodeState(next))
    setState(next)
  }

  useEffect(()=>{
    if (state.selected && !location.search) history.replaceState(null,'','/'+encodeState(state))
    restore()
    window.addEventListener('pageshow',restore)
    return ()=>window.removeEventListener('pageshow',restore)
  },[])

  const apply = (filters:State['filters'])=>update({filters})
  return <>
    <Top state={state} update={update}/>
    {!items.length ? <Empty/> :
    <main id="main" className={'layout'+(hidden?' wide':'')+(selected?' picked':'')}>
      {!hidden && <aside className="sidebar" aria-label="Filters">
        <div className="bar"><h2>Filters</h2><button onClick={()=>update({hidden:true})}>Hide</button></div>
        <Choices items={items} filters={filters} apply={apply}/>
      </aside>}
      <section className="catalogue">
        <div className="bar tools">
          {hidden && <button className="show" onClick={()=>update({hidden:false})}>Show filters</button>}
          <Drawer items={items} query={query} filters={filters} apply={apply}/>
          <h1 aria-live="polite">{matches.length} {matches.length===1?'result':'results'}</h1>
          <select aria-label="Sort by" value={order} onChange={e=>update({order:e.target.value as Sort})}>
            {orders.map(o=><option key={o}>{o}</option>)}
          </select>
        </div>
        {!!(active.length+ranges.length) && <div className="chips">
          {ranges.map(key=>{
            const {min,max}=filters.ranges![key]!
            return <button key={key} onClick={()=>apply(setRange(filters,key,'',''))}>
              {facets[key]} {min && max ? min+'–'+max : min ? '≥ '+min : '≤ '+max} {units[key]} <span aria-hidden="true">×</span>
            </button>
          })}
          {active.map(({key,value})=><button key={key+value} onClick={()=>apply(toggle(filters,key,value))}>
            {value} <span aria-hidden="true">×</span>
          </button>)}
          <button onClick={()=>apply({})}>Clear filters</button>
        </div>}
        {!matches.length ? <div className="empty">
          <h2>No matching rackets</h2><p>Try another name or remove a filter.</p>
          <button className="primary" onClick={()=>update({query:'',filters:{}})}>Clear search and filters</button>
        </div> : <div className={grid?'grid':'list'}>
          {!grid && <div className="columns" aria-hidden="true">
            <span>Model</span><span>Year</span><span>Head size</span><span>Unstrung wt.</span><span>Pattern</span>
          </div>}
          {matches.map(item=>{
            const picked = item===selected
            return <div className="entry" key={item.editionId}>
              <button className="row" data-edition={item.editionId} aria-pressed={picked}
                onClick={()=>update({selected:picked?'':item.editionId})}>
                {picked && <span className="tick" aria-hidden="true">✓</span>}
                {grid && item.image && <Photo item={item}/>}
                <span className="name"><b>{racketName(item)}</b><Paint item={item}/></span>
                <span className="year">{item.year}</span>
                {grid ? <Facts item={item}/> : <>
                  <span><span className="sr">Head size </span>{item.head}</span>
                  <span><span className="sr">Unstrung weight </span>{item.weight}</span>
                  <span><span className="sr">Pattern </span>{item.pattern}</span>
                </>}
              </button>
              {picked && <>
                <a href={pathFor(item.editionId)} className="direct primary"
                  onClick={()=>remember(item.editionId)}>Open profile</a>
                <Preview item={item}/>
              </>}
            </div>
          })}
        </div>}
      </section>
      {selected && <Preview item={selected}/>}
    </main>}
  </>
}

export default function Catalogue() {
  const [items,setItems] = useState<Item[]>()
  const [failed,setFailed] = useState(false)
  useEffect(()=>{
    fetch('/data/v1/rackets.json').then(async response=>{
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error()
      setItems(data)
    }).catch(()=>setFailed(true))
  },[])
  if (items) return <Browse items={items}/>
  return <><header><div className="mast"><Logo/></div></header>
    {failed ? <Empty error/> : <main id="main" className="empty" role="status">Loading rackets…</main>}</>
}
