import sharp from 'sharp'
import { swatches } from '../../src/components/Frame.tsx'

// Original vector artwork for the isolated preview. No product photos or brand marks.
export async function illustration(color:string, pattern:{mains:number,crosses:number}) {
  const paint = swatches.get(color) ?? '#576973'
  const strings = (count:number, radius:number, vertical:boolean) =>
    Array.from({length:count},(_,i)=>{
      const offset = radius*((i+0.5)*2/count-1)
      return vertical ? 'M'+offset+' -240v250' : 'M-100 '+(offset-110)+'h200'
    }).join('')
  const bed = strings(pattern.mains,79,true)+strings(pattern.crosses,104,false)
  const outline = 'M-6 96Q-5 44 -54 -25M6 96Q5 44 54 -25'
  const hoop = 'M0 -222C116 -222 108 -16 0 -4C-108 -16 -116 -222 0 -222Z'
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1000" viewBox="0 0 360 500">
    <defs>
      <clipPath id="head"><path d="${hoop}"/></clipPath>
      <linearGradient id="lacquer" x2="0.3" y2="1">
        <stop stop-color="#101b22"/><stop offset=".18" stop-color="${paint}"/>
        <stop offset=".37" stop-color="#fff" stop-opacity=".34"/>
        <stop offset=".54" stop-color="${paint}"/><stop offset="1" stop-color="#000" stop-opacity=".35"/>
      </linearGradient>
      <linearGradient id="rubber">
        <stop stop-color="#0b0c12"/><stop offset=".27" stop-color="#46454a"/>
        <stop offset=".62" stop-color="#24232a"/><stop offset="1" stop-color="#090a0b"/>
      </linearGradient>
      <radialGradient id="shadow"><stop stop-opacity=".23"/><stop offset="1" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse fill="url(#shadow)" cx="146" cy="475" rx="68" ry="5"/>
    <g transform="translate(180 243) rotate(18)">
      <g clip-path="url(#head)" fill="none">
        <path d="${bed}" stroke="#626972" stroke-width=".65" opacity=".7"/>
        <path d="M-39 -87L-7 -144H7L39 -87H24L0 -129L-23 -87ZM-9 -89L0 -108L10 -89Z" fill="#bc3124" opacity=".55"/>
      </g>
      <g fill="none" stroke-linejoin="round">
        <path d="${outline} ${hoop}" stroke="#171923" stroke-width="10" transform="translate(-1.7,1.4)"/>
        <path d="${outline} ${hoop}" stroke="${paint}" stroke-width="9"/>
        <path d="${outline} ${hoop}" stroke="url(#lacquer)" stroke-width="6"/>
        <path d="M-78 -161Q-61 -227 0 -227Q61 -227 78 -161" stroke="#20212a" stroke-width="3"/>
        <path d="${hoop}" stroke="#121419" stroke-width="2.5" stroke-dasharray="2 8" opacity=".84"/>
        <path d="M-49 -9L-36 12M49 -9L36 12" stroke="#e9f4cf" stroke-width="4"/>
      </g>
      <path d="M-10 83L-14 103V216L-17 232V239H17V232L14 216V103L10 83Z" fill="url(#rubber)"/>
      <path d="${Array.from({length:10},(_,i)=>'M-14 '+(104+i*12)+'l28 7').join('')}" stroke="#000" stroke-opacity=".52" stroke-width="2"/>
      <path d="M-12 94H12M-16 231H16" stroke="${paint}" stroke-width="4"/>
    </g>
  </svg>`
  return new Uint8Array(await sharp(Buffer.from(xml)).png().toBuffer())
}
