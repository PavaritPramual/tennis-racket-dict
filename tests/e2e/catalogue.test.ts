import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright'
import { verifySite } from '../../scripts/verify-site.ts'
import { preview } from '../fixtures/preview.ts'

const types:Record<string,string> = {'.css':'text/css','.html':'text/html','.js':'text/javascript',
  '.png':'image/png','.json':'application/json'}
const root = '.catalogue/fixture-site'
const server = createServer((req,res)=>{
  let path = new URL(req.url!,'http://localhost').pathname
  if (path.endsWith('/')) path+='index.html'
  try {
    const body = readFileSync(root+path)
    res.setHeader('Content-Type',(types[extname(path)] ?? 'application/octet-stream')+'; charset=utf-8')
    res.end(body)
  } catch {
    res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'})
    res.end(readFileSync(root+'/404.html'))
  }
})
let browser:Browser
let url:string
before(async ()=>{
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL ?? 'chrome'})
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  const address = server.address()
  assert(address && typeof address!=='string')
  url = 'http://127.0.0.1:'+address.port
})
after(async ()=>{
  await browser?.close()
  server.close()
})

async function visit(width:number, path='/') {
  const page = await browser.newPage({viewport:{width,height:844}})
  page.setDefaultTimeout(4000)
  await page.goto(url+path)
  if (path.startsWith('/?') || path==='/') await page.getByRole('searchbox').waitFor()
  return page
}

async function fits(page:Page) {
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow')
}
const button = (page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const details = (page:Page)=>page.getByRole('link',{name:'View details'})
const rows = (page:Page)=>page.locator('[data-edition]')

test('output gate rejects extra pages and preview data in approved output',()=>{
  verifySite(root,preview.editions,true)
  assert.throws(()=>verifySite(root,preview.editions.slice(1),true),/Unexpected output/)
  assert.throws(()=>verifySite(root,preview.editions,false),/Preview content/)
})

test('typed ranges replace exact filters, survive reload and support a single bound',async()=>{
  const page = await visit(1440)
  const head = page.getByRole('spinbutton',{name:'Head size max'})
  await head.fill('97')
  assert.equal(await rows(page).count(),4)
  await page.getByRole('spinbutton',{name:'Release year min'}).fill('2025')
  assert.equal(await rows(page).count(),2)
  await page.reload()
  await head.waitFor()
  assert.equal(await head.inputValue(),'97')
  assert.equal(await rows(page).count(),2)
  await page.getByRole('checkbox',{name:'104 in²'}).check()
  assert.equal(await head.inputValue(),'')
  assert.equal(await rows(page).count(),1)
  await button(page,'Clear filters').click()
  assert.equal(await rows(page).count(),21)
  await page.close()
})

test('shared code, filters, selection, reset and limited colourway',async()=>{
  const page = await visit(1440)
  const search = page.getByRole('searchbox')
  await search.fill('RI-101')
  assert.equal(await rows(page).count(),2)
  await page.getByRole('checkbox',{name:'2025'}).check()
  assert.equal(await rows(page).count(),1)
  assert.equal(await details(page).count(),0)
  await rows(page).first().click()
  await button(page,'Grid').click()
  assert.equal(await details(page).getAttribute('href'),'/rackets/90002/')
  await search.fill('RI-102')
  assert.equal(await rows(page).count(),2)
  assert.match(await page.locator('.grid').innerText(),/Club Edition/)
  const weights = page.locator('.sidebar details').filter({hasText:'Unstrung weight'})
  await weights.locator('summary').click()
  await weights.getByRole('button',{name:/Show all/}).click()
  await page.getByRole('checkbox',{name:'320 g'}).check()
  assert.equal(await rows(page).count(),0)
  await button(page,'Clear filters').click()
  assert.equal(await rows(page).count(),3)
  await search.fill('missing')
  await button(page,'Clear search and filters').click()
  assert.equal(await rows(page).count(),21)
  await page.close()
})

for (const width of [348,390,1440]) {
  test('keyboard, draft filters, list and grid return at '+width+'px',async()=>{
    const page = await visit(width,'/?q=RI')
    if (width<960) {
      await button(page,'Filters').click()
      await page.getByRole('checkbox',{name:'2025'}).check()
      await button(page,'Show 11 results').waitFor()
      await button(page,'Cancel').click()
      assert.equal(await rows(page).count(),21)
      await button(page,'Filters').click()
      await page.getByRole('checkbox',{name:'2025'}).check()
      await button(page,'Show 11 results').click()
    } else await page.getByRole('checkbox',{name:'2025'}).check()
    assert.equal(await rows(page).count(),11)
    await page.getByRole('combobox').selectOption('Model A–Z')
    for (const view of ['List','Grid']) {
      await button(page,view).click()
      const row = rows(page).nth(view==='Grid'?8:7)
      await row.focus()
      await page.keyboard.press('Enter')
      const id = await row.getAttribute('data-edition')
      await fits(page)
      await row.evaluate(el=>el.parentElement!.scrollIntoView({block:'center'}))
      await page.keyboard.press('Tab')
      assert.equal(await page.locator(':focus').getAttribute('href'),'/rackets/'+id+'/')
      const y = await page.evaluate(()=>scrollY)
      const search = new URL(page.url()).search
      await page.keyboard.press('Enter')
      await page.waitForURL(url+'/rackets/'+id+'/')
      await fits(page)
      if (view==='List') await page.getByRole('link',{name:'Back to results'}).click()
      else await page.goBack()
      await page.locator('[data-edition]:focus').waitFor()
      assert.equal(new URL(page.url()).search,search)
      assert.equal(await page.locator(':focus').getAttribute('data-edition'),id)
      assert.equal(await button(page,view).getAttribute('aria-pressed'),'true')
      assert.equal(await rows(page).count(),11)
      assert(await row.evaluate(el=>el.getBoundingClientRect().top<innerHeight && el.getBoundingClientRect().bottom>0))
      const afterY = await page.evaluate(()=>scrollY)
      assert(Math.abs(afterY-y)<4,view+' before '+y+' after '+afterY)
    }
    await page.close()
  })
}

test('swingweight ranges, median, references and conditions stay separate at mobile and desktop widths',async()=>{
  for (const width of [348,1440]) {
    const page = await visit(width,'/rackets/90001/')
    const range = page.locator('.swingweight.has-range')
    const text = await range.innerText()
    assert.match(text,/Strung/)
    assert.match(text,/5 independent reports/)
    assert.match(text,/318–325 kg·cm²/)
    assert.match(text,/Median 321 kg·cm²/)
    assert.match(await page.locator('.range-note').innerText(),/estimate/)
    assert.equal(await range.getByRole('link').count(),5)
    assert.doesNotMatch(await page.content(),/private-lab-|Fixture reviewer/)
    const single = page.locator('.swingweight:not(.has-range)')
    assert.match(await single.innerText(),/Unstrung/)
    assert.match(await single.innerText(),/290 kg·cm²/)
    await fits(page)
    await range.getByRole('link').first().click()
    await page.locator('li:target').waitFor()
    await page.goto(url+'/rackets/90002/')
    assert.match(await range.innerText(),/2 independent reports/)
    assert.doesNotMatch(await range.innerText(),/Median/)
    await page.goto(url+'/rackets/90020/')
    assert.match(await single.innerText(),/Unknown/)
    await page.close()
  }
})

test('direct profile, missing evidence, other releases, price, 404 and index retry',async()=>{
  const page = await visit(348,'/rackets/90020/')
  const profile = page.locator('main')
  for (const text of ['Photo unavailable','Price unavailable','Under review','Unknown']) {
    assert((await profile.innerText()).includes(text))
  }
  await fits(page)
  await page.locator('.release').click()
  assert.equal(page.url(),url+'/rackets/90021/')
  await page.goto(url+'/rackets/90001/')
  assert.match(await profile.innerText(),/USD \$199.00/)
  assert.equal((await page.goto(url+'/missing/'))?.status(),404)
  await page.getByText('Page not found',{exact:true}).waitFor()
  await page.route('**/data/v1/rackets.json',route=>route.abort(),{times:1})
  await page.goto(url)
  await button(page,'Try again').click()
  await page.getByRole('searchbox').waitFor()
  assert.equal(await rows(page).count(),21)
  await page.close()
})
