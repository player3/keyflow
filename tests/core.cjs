const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const html=fs.readFileSync('index.html','utf8')
const api='mapping,session,metrics,stop,press,release,learn,lesson,profile,corpus,describe,distance,rhythm,observe,hintTimes,medianGap'
const core=Function(html.split('<script id="core">')[1].split('</script>')[0]+';return {'+api+'}')()
module.exports=core
const {mapping,session,metrics,stop,press,release,learn,lesson,profile}=core

// Expected key positions transcribed by row, independent of the app's finger groups.
const matrix=[
 ['\x601234567890-=','~!@#$%^&*()_+','0012336678999'],
 ['qwertyuiop[]\\','QWERTYUIOP{}|','0123366789999'],
 ["asdfghjkl;'",'ASDFGHJKL:"','01233667899'],
 ['zxcvbnm,./','ZXCVBNM<>?','0123366789'],
 [' ','','5']
]
const expected={}
for(const [keys,shifted,fingers] of matrix){
 for(const [i,base] of [...keys].entries()){
  const finger=+fingers[i]
  expected[base]={base,finger,modifier:null}
  if(shifted[i])expected[shifted[i]]={base,finger,modifier:finger<5?9:0}
 }
}
module.exports.expected=expected
if(require.main===module){
test('95 printable ASCII keys, with and without Caps Lock',()=>{
 for(let i=32;i<=126;i++){
  const c=String.fromCharCode(i)
  assert.deepEqual(mapping(c),expected[c])
  assert.deepEqual(mapping(c,true),expected[/[A-Za-z]/.test(c)?String.fromCharCode(i^32):c])
 }
})
test('replay wrong key, overlap, correction, pause, rollback and finish',()=>{
 const s=session(),hit=(key,t)=>press(s,'abcd',key,t,key)
 hit('Backspace',0)
 hit('a',100)
 assert.equal(metrics(s,100).wpm,0)
 hit('b',300)
 release(s,'a',350)
 release(s,'b',400)
 assert.equal(s.hold,350)
 assert.equal(s.interval,200)
 hit('x',500)
 stop(s,600)
 assert.equal(metrics(s,4000).ms,500)
 hit('Backspace',4500)
 hit('b',4600)
 hit('c',4800)
 hit('d',5000)
 assert.equal(s.errors,1)
 assert.equal(s.total,6)
 assert.equal(s.pairs,3)
 const m=metrics(s,5000)
 assert.equal(m.ms,1000)
 assert.equal(m.wpm,36)
 assert.equal(m.accuracy.toFixed(1),'83.3')
})
test('idle cap and unpaired releases never pollute rhythm',()=>{
 const s=session()
 press(s,'abc','a',0,'KeyA')
 press(s,'abc','b',30000,'KeyB')
 release(s,'KeyA',30001)
 assert.equal(s.releases,0)
 assert.equal(s.pairs,0)
 assert.equal(metrics(s,30000).ms,10000)
 press(s,'abc','c',30200,'KeyC')
 assert.equal(s.interval,200)
})
test('training responds to errors and latency, then decays',()=>{
 const timing=profile()
 learn(timing,{c:'e',ok:true,pair:'he',dt:150})
 learn(timing,{c:'e',ok:true,pair:'te',dt:450})
 assert.ok(timing.units.get('te').weight>0)
 const p=profile()
 learn(timing,{c:"q",ok:false,pair:""})
 const mixed=lesson(25,timing,()=>.5)
 assert.ok(mixed.includes("te")&&mixed.includes("q"))
 const miss={c:'q',pair:'',ok:false}
 learn(p,miss)
 assert.ok(p.units.get('#0').weight>0)
 let seed=42
 function random(){seed=(1664525*seed+1013904223)>>>0;return seed/2**32}
 for(const n of [25,50,100]){
  const words=lesson(n,p,random).split(' ')
  assert.equal(new Set(words).size,n)
  assert.ok(words.some(w=>w.includes('q')))
 }
 for(let i=0;i<10;i++)learn(p,{...miss,ok:true})
 assert.ok(p.units.get('q').weight<.05)
})

const {rhythm,observe,hintTimes,medianGap}=core
function feed(r,dt,n=1){
 for(let i=0;i<n;i++)observe(r,{ok:true,pair:'ab',dt})
}
test('calibration, pace, fluency and weak-key precedence',()=>{
 const r=rhythm()
 feed(r,200,4)
 assert.deepEqual(hintTimes(r),[])
 feed(r,200)
 assert.deepEqual(hintTimes(r),[360,660,960])
 feed(r,200,11)
 assert.deepEqual(hintTimes(r),[450,750,1050])
 assert.deepEqual(hintTimes(r,true),[350,650,950])
 observe(r,{ok:false,pair:'ab',dt:90})
 assert.equal(r.fluent,0)
 assert.equal(r.gaps.length,16)
 const slow=rhythm()
 feed(slow,600,5)
 assert.deepEqual(hintTimes(slow),[1080,1800,2520])
})
test('bounded median ignores outliers and follows sustained changes',()=>{
 const r=rhythm()
 feed(r,250,10)
 feed(r,15)
 feed(r,6000)
 observe(r,{ok:true,pair:'',dt:400})
 assert.equal(r.gaps.length,10)
 feed(r,2400)
 assert.equal(medianGap(r),250)
 feed(r,500,11)
 assert.equal(r.gaps.length,21)
 assert.equal(medianGap(r),500)
 feed(r,50,21)
 assert.equal(hintTimes(r)[0],350)
 feed(r,2400,21)
 assert.ok(hintTimes(r)[2]<5000)
})
}
