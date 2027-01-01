// Deterministic comparison with the complete raw text, including rare words.
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const {lesson,profile,learn,corpus,release,session}=require('./core.cjs')
const baseline=execFileSync('git',['show','0d07d86:index.html'],{encoding:'utf8'})
const pool=baseline.match(/const pool='([^']+)'/)[1].split(' ')
const raw=fs.readFileSync(process.argv[2],'utf8').toLowerCase().match(/[a-z]+/g)
const table=execFileSync('python3',['tests/corpus.py',process.argv[2]],{encoding:'utf8'}).trim()
assert.equal(corpus.map(w=>w.word+w.n).join(' '),table)
function features(words){
 const letters={},pairs={}
 let left=0,n=0,m=0
 for(const word of words){
  let prev=''
  for(const c of word){
   letters[c]=(letters[c]||0)+1
   n++
   if(prev){
    pairs[prev+c]=(pairs[prev+c]||0)+1
    if(/[qwertasdfgzxcvb]/.test(prev)!==/[qwertasdfgzxcvb]/.test(c))left++
    m++
   }
   prev=c
  }
 }
 for(const k in letters)letters[k]/=n
 for(const k in pairs)pairs[k]/=m
 return {letters,pairs,alt:left/m}
}
const ref=features(raw)
function tv(a,b){
 return [...new Set([...Object.keys(a),...Object.keys(b)])]
  .reduce((sum,k)=>sum+Math.abs((a[k]||0)-(b[k]||0)),0)/2
}
const weak=profile()
learn(weak,{c:'q',ok:false,pair:''})
console.log('tokens',raw.length,'vocabulary',corpus.length,'reference alternation',ref.alt)
for(const name of ['baseline','new','q-error']){
 let seed=12345,letter=0,pair=0,alt=0,q=0
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 for(let j=0;j<100;j++){
  let words
  if(name==='baseline'){
   const a=pool.slice()
   for(let i=a.length-1;i>0;i--){
    const k=Math.floor(random()*(i+1))
    ;[a[k],a[i]]=[a[i],a[k]]
   }
   words=a.slice(0,25)
  }else words=lesson(25,name==='new'?profile():weak,random).split(' ')
  const f=features(words)
  letter+=tv(f.letters,ref.letters)
  pair+=tv(f.pairs,ref.pairs)
  alt+=Math.abs(f.alt-ref.alt)
  q+=words.filter(w=>w.includes('q')).length
 }
 console.log(name,[letter,pair,alt,q].map(n=>(n/100).toFixed(4)))
}
if(process.argv[3]){
 const rows=fs.readFileSync(process.argv[3],'utf8').trim().split(/\r?\n/).slice(1).map(line=>line.split('\t'))
 const holds=[],intervals=[]
 let overlap=0
 const s=session()
 rows.forEach((r,i)=>{
  const a=+r[5],b=+r[6],prev=rows[i-1]
  holds.push(b-a)
  s.down.set(r[4],a)
  release(s,r[4],b)
  if(prev&&prev[1]===r[1]){
   intervals.push(a-Number(prev[5]))
   if(a<Number(prev[6]))overlap++
  }
 })
 function median(a){
  a.sort((x,y)=>x-y)
  return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2
 }
 assert.equal(s.hold,holds.filter(t=>t>0&&t<=10000).reduce((x,y)=>x+y,0))
 console.log(holds.length,median(holds),intervals.length,median(intervals),overlap)
}
