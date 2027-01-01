// Use a virtual clock to check each boundary without wall-clock sleeps.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const html=fs.readFileSync('index.html','utf8')

async function check(browser,width,beat){
 const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}))
 const epoch=new Date('2026-01-01T00:00:00Z')
 await page.clock.install({time:epoch})
 await page.clock.pauseAt(new Date(+epoch+5000))
 await page.goto('http://localhost:3000')
 await page.evaluate(()=>{target='abcdefGhij klmn';reset()})
 const step=ms=>page.clock.runFor(ms)
 const send=key=>page.evaluate(key=>{
  const code='Key'+key.toUpperCase()
  for(const name of ['keydown','keyup']){
   const e=new KeyboardEvent(name,{key,code,bubbles:true})
   Object.defineProperty(e,'timeStamp',{value:performance.now()})
   document.body.dispatchEvent(e)
  }
 },key)
 const read=()=>page.evaluate(()=>{
  const visible=el=>getComputedStyle(el).visibility==='visible'&&getComputedStyle(el).display!=='none'
  const point=el=>{const {x,y}=el.getBoundingClientRect();return [x,y]}
  return {level:document.querySelector('main').dataset.hint,
   words:point(document.querySelector('#words')),board:point(document.querySelector('#board')),
   keyboard:visible(document.querySelector('#board')),hand:visible(document.querySelector('.hand')),
   guide:document.querySelector('#guide').textContent,keys:document.querySelectorAll('.active').length,
   fingers:document.querySelectorAll('[data-finger]').length}
 })
 const origin=await read()
 async function expectLevel(level){
  const actual=await read()
  assert.equal(actual.level,String(level))
  assert.deepEqual(actual.words,origin.words)
  assert.deepEqual(actual.board,origin.board)
  assert.equal(actual.keyboard,level>=2)
  assert.equal(actual.hand,level===3)
  if(level===0)assert.equal(actual.guide,'')
  return actual
 }
 for(const key of 'abcde'){
  await send(key)
  await expectLevel(3)
  await step(beat)
 }
 await send('f')
 await expectLevel(0)
 const [first,delta]=beat===200?[360,300]:[1080,720]
 await step(first-1)
 await expectLevel(0)
 await step(1)
 const cue=await expectLevel(1)
 assert.match(cue.guide,/右手小指.*左手食指/)
 assert.equal(cue.keys,0)
 await step(delta)
 const keyboard=await expectLevel(2)
 assert.equal(keyboard.keys,2)
 assert.equal(keyboard.fingers,0)
 await step(delta)
 assert.equal((await expectLevel(3)).fingers,2)
 await send('G')
 await expectLevel(0)
 await step(first-10)
 await send('h')
 await step(20)
 await expectLevel(0)
 await send('x')
 assert.match((await expectLevel(3)).guide,/重试/)
 await step(3000)
 await expectLevel(3)
 await send('i')
 await expectLevel(0)
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await step(4000)
 await expectLevel(0)
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await step(first)
 await expectLevel(1)
 await page.evaluate(()=>document.getElementById('settings').click())
 await step(4000)
 await expectLevel(0)
 await page.evaluate(()=>document.querySelector('dialog').close())
 await step(30)
 await send('j')
 await step(60)
 await page.keyboard.press('Escape')
 await step(4000)
 await expectLevel(3)
 assert.equal(await page.locator('.current').textContent(),'a')
 // The on-screen keyboard must remain operable, even with a calibrated profile.
 await page.evaluate(()=>document.querySelector('[aria-label="A"]').click())
 await expectLevel(3)
 await step(5000)
 await expectLevel(3)
 assert.equal(await page.evaluate(()=>cadence.gaps.length),beat===200?7:6)
 await send('b')
 await expectLevel(0)
 await page.evaluate(()=>{target='xy';reset()})
 await send('x')
 await send('y')
 await step(5000)
 await expectLevel(0)
 assert.equal(await page.locator('h2').textContent(),'练习完成')
 assert.deepEqual(errors,[])
 await page.close()
 console.log(width,beat,'passed')
}
chromium.launch({executablePath:process.env.CHROMIUM||undefined}).then(async browser=>{
 try{
  await check(browser,1280,200)
  await check(browser,390,600)
 }finally{await browser.close()}
}).catch(e=>{console.error(e);process.exitCode=1})
