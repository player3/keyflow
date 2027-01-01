const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const {expected}=require('./core.cjs')
const source=fs.readFileSync('index.html','utf8')
const base=execFileSync('git',['show','0d07d86:index.html'],{encoding:'utf8'})
const axe=process.env.AXE||require.resolve('axe-core/axe.min.js')

async function benchmark(page,html){
 await page.goto('http://localhost:3000/')
 await page.evaluate(()=>localStorage.clear())
 await page.setContent(html)
 return page.evaluate(()=>{
  const send=(key,repeat=false)=>document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key,code:'Key'+key.toUpperCase(),repeat}))
  target='a'.repeat(25)
  reset()
  send('a')
  const first=document.getElementById('speed').textContent
  send('a',true)
  const repeat=document.querySelector('#count b').textContent
  target='abcdefghijklmnopqrstuvwxyz '.repeat(100)
  reset()
  const times=[]
  for(let i=0;i<550;i++){
   const t=performance.now()
   send(target[i])
   if(i>=50)times.push(performance.now()-t)
  }
  if(document.querySelector('#count b').textContent!=='550')throw Error('Invalid benchmark')
  times.sort((a,b)=>a-b)
  return {first,repeat,p50:times[249],p95:times[474]}
 })
}
async function run(browser){
 const p=await browser.newPage({hasTouch:true})
 p.setDefaultTimeout(4000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 // Isolated origin. Every document is fulfilled from memory.
 await p.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>test</title>'}))
 for(const [version,html] of Object.entries({base,source})){
  console.log(version,await benchmark(p,html))
 }
 await p.unrouteAll()
 await p.route('**/*',route=>route.fulfill({contentType:'text/html',body:source}))
 await p.goto('http://localhost:3000/')
 const custom=async text=>{
  await p.getByText('自定义',{exact:true}).click()
  await p.locator('textarea').fill(text)
  await p.click('#begin')
 }
 const count=async()=>Number(await p.textContent('#count b'))
 const scan=async()=>{
  await p.addScriptTag({path:axe})
  const issues=await p.evaluate(async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target]))
  assert.deepEqual(issues,[])
 }
 await scan()
 const text=Object.keys(expected).join('')
 await custom('a'+text+'z')
 await p.keyboard.press('a')
 for(const c of text){
  const {finger,base,modifier}=expected[c]
  const actual=await p.evaluate(()=>({
   highlights:[...document.querySelectorAll('.active')].map(el=>el.getAttribute('aria-label')).sort(),
   fingers:[...document.querySelectorAll('[data-finger]')].map(el=>+el.dataset.finger).sort(),
   cursor:document.querySelector('.current').textContent
  }))
  const highlights=[base===' '?'Space':base.toUpperCase()],fingers=[finger]
  if(modifier!==null){highlights.push(modifier?'右 Shift':'左 Shift');fingers.push(modifier)}
  assert.deepEqual(actual,{highlights:highlights.sort(),fingers:fingers.sort(),cursor:c})
  await p.keyboard.press(c)
 }
 await p.keyboard.press('z')
 assert.equal(await p.textContent('#accuracy'),'100%')
 assert.equal(await p.textContent('h2'),'练习完成')
 await p.click('#again')
 await p.keyboard.down('a')
 await p.keyboard.down('a')
 await p.keyboard.up('a')
 assert.equal(await count(),1)
 assert.equal(await p.textContent('#accuracy'),'100%')
 await p.keyboard.press('Control+b')
 await p.evaluate(()=>{
  for(const opts of [{isComposing:true},{keyCode:229},{metaKey:true},{altKey:true}]){
   document.dispatchEvent(new KeyboardEvent('keydown',{key:'b',...opts}))
  }
  document.dispatchEvent(new CompositionEvent('compositionstart'))
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'a'}))
  document.dispatchEvent(new CompositionEvent('compositionend'))
 })
 assert.equal(await count(),1)
 assert.equal(await p.textContent('#accuracy'),'100%')
 await p.keyboard.press('Backspace')
 assert.equal(await count(),0)
 await p.keyboard.press('x')
 assert.equal(await p.locator('.current.error').count(),1)
 await p.keyboard.press('a')
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 assert.equal(await p.evaluate(()=>state.last),null)
 await p.keyboard.press('Escape')
 assert.equal(await count(),0)
 await p.click('#settings')
 await scan()
 await p.click('input[name=hands]')
 await p.click('input[name=board]')
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('.diagram').isVisible(),false)
 await p.reload()
 assert.equal(await p.locator('.diagram').isVisible(),false)
 await p.click('#settings')
 await p.click('input[name=hands]')
 await p.click('input[name=board]')
 await p.keyboard.press('Escape')
 await p.getByText('文章练习').click()
 await p.keyboard.type('The morning sun rose over the hills, turning the quiet lake to gold. A small boat drifted near the shore, and the first birds began to sing.')
 assert.equal(await p.textContent('h2'),'练习完成')
 await p.click('#next')
 await p.evaluate(()=>{target='aaaaaa';reset()})
 await p.keyboard.type('aaaa')
 assert.equal(await p.locator('.active').count(),0)
 await p.locator('.active').waitFor({timeout:1800})
 await p.keyboard.press('a')
 await p.keyboard.press('b')
 assert.equal(await p.locator('.active').count(),1)
 await custom('T! a')
 await p.keyboard.down('ShiftRight')
 assert.equal(await p.locator('.key[aria-pressed=true]').getAttribute('aria-label'),'右 Shift')
 await p.keyboard.up('ShiftRight')
 assert.equal(await p.locator('.key[aria-pressed=true]').count(),0)
 for(const [width,height] of [[320,740],[390,844],[768,1024],[1024,768],[1366,768],[1440,900]]){
  await p.setViewportSize({width,height})
  assert.ok(await p.evaluate(()=>{
   const rect=el=>el.getBoundingClientRect()
   const board=rect(document.querySelector('#board'))
   const keys=[...document.querySelectorAll('.key')]
   return document.documentElement.scrollWidth<=innerWidth&&board.bottom<=innerHeight&&
    keys.every(k=>rect(k).left>=board.left&&rect(k).right<=board.right)
  }),String(width))
  if(width===390)await scan()
 }
 await p.setViewportSize({width:390,height:844})
 for(const name of ['右 Shift','T','右 Shift','!','Space','A']){
  await p.getByRole('button',{name,exact:true}).tap()
 }
 assert.equal(await p.textContent('h2'),'练习完成')
 await p.keyboard.press('Escape')
 await custom('Aa')
 for(const name of ['Caps','A','左 Shift','A']){
  await p.getByRole('button',{name,exact:true}).tap()
 }
 assert.equal(await p.textContent('h2'),'练习完成')
 await p.keyboard.press('Escape')
 await p.reload()
 await p.click('#history')
 assert.match(await p.textContent('#content'),/自定义/)
 await p.keyboard.press('Escape')
 await custom('a'.repeat(3000))
 await p.keyboard.type('a'.repeat(180))
 assert.equal(await p.evaluate(()=>training.units.size),0)
 assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('a'.repeat(20))),false)
 assert.ok(await p.evaluate(()=>{
  const c=document.querySelector('.current').getBoundingClientRect()
  const b=document.querySelector('#words').getBoundingClientRect()
  return c.top>=b.top&&c.bottom<=b.bottom
 }))
 assert.deepEqual(errors,[])
 console.log('Browser checks passed')
}
chromium.launch({executablePath:process.env.CHROMIUM||undefined}).then(async b=>{
 try{await run(b)}finally{await b.close()}
}).catch(e=>{console.error(e);process.exitCode=1})
