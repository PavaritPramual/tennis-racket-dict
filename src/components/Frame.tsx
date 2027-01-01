import { racketName, type Item } from '../lib/catalog/search.ts'

export const swatches = new Map(Object.entries({
  'Olive Green':'#719982', 'Midnight Navy':'#293755', 'Clay Red':'#c84128',
  'Slate Blue':'#567592', 'Cobalt Blue':'#1c53aa', Lemon:'#d3df32', Coral:'#ed6857',
  Graphite:'#393a40', Burgundy:'#87203d', Ivory:'#e6dfc9', Sand:'#bc9467',
  'Metallic blue/Midnight blue':'#244d82', 'Blast Blue':'#3985c4',
  'Grayish Blue':'#839aaf', 'Grayish White':'#dedfdc',
}))

export function Paint({item}:{item:Item}) {
  const color = swatches.get(item.color)
  if (item.color==='Unknown') return <span className="paint">{item.editionName ?? item.family+' series'}</span>
  return <span className="paint">
    {color && <i style={{backgroundColor:color}}/>}
    {item.color}{item.editionName ? ' — '+item.editionName : item.limited ? ' (Limited)' : ''}
  </span>
}

export function Photo({item}:{item:Item}) {
  return <span className="photo">{item.image ?
    <img src={item.image} alt={racketName(item)+' in '+item.color} loading="lazy"/> :
    'Photo unavailable'}</span>
}

export function Facts({item}:{item:Item}) {
  return <span className="facts">
    <span>Head size<strong>{item.head}</strong></span>
    <span>Unstrung wt.<strong>{item.weight}</strong></span>
    <span>Pattern<strong>{item.pattern}</strong></span>
  </span>
}
