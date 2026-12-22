import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {encode,decode} from './docs/test/transfer.mjs'
import {project} from './docs/test/flow.mjs'
import {alertsFor} from './docs/test/alerts.mjs'
const day='2026-12-21'
const sample=readFileSync('docs/test/voorbeeld.json','utf8')
const cfg=decode(sample)
const [a,b]=cfg.items
const [w1,w2]=a.windows
const dinner={id:'dinner',time:1140,day,item:'food',name:'Eten',med:false,link:w2.id}
const dose={day,id:'pill',time:1060,item:a.id,slot:w2.id,name:a.name,med:true}
test('example is lossless and import retains known identifiers',()=>{
  assert.deepEqual(encode(cfg),JSON.parse(sample))
  assert.equal(decode(sample,cfg).items[0].windows[1].id,w2.id)
  assert.ok(!JSON.stringify(encode({...cfg,events:[dose]})).includes('events'))
})
test('invalid input cannot silently drop constraints',()=>{
  for(const f of [x=>x.versie++,x=>x.medicijnen[0].etenBinnen=5,x=>x.medicijnen[1].id='m1',x=>x.afstanden[0].b='missing',x=>x.medicijnen[0].schema.tijden[0].van='25:00',x=>x.medicijnen[0].bijEten=true,x=>x.medicijnen[1].schema.aantal=2.2]){
    const x=JSON.parse(sample);f(x);assert.throws(()=>decode(JSON.stringify(x)))
  }
})
test('pinning dinner at 19:00 moves the dose and respects all gaps',()=>{
  const p=project(cfg,[],day,360,[dinner])
  assert.deepEqual(p.issues,[])
  const second=p.rows.find(r=>r.id===w2.id)
  assert.ok(second.time>=1080&&second.time<=1110)
  assert.ok(p.rows.filter(r=>r.item===b.id).every(r=>Math.abs(second.time-r.time)>=90&&1140-r.time>=20||r.time>=1160&&Math.abs(second.time-r.time)>=90))
  assert.equal(p.required.length,2)
  assert.equal(project(cfg,[],day,360).rows.find(r=>r.id===w2.id).time,1020)
})
test('a late linked meal stays visible without moving an actual dose',()=>{
  const p=project(cfg,[Object.freeze(dose)],day,1061,[dinner])
  assert.ok(p.issues.length)
  assert.equal(p.plans[0].time,1140)
  assert.deepEqual(alertsFor(p,1061),[])
  assert.equal(p.required[0].end,1120)
})
test('skipping, overriding and undoing are scoped to one day',()=>{
  const x={...dose,skip:true}
  assert.ok(!project(cfg,[],day,360,[x]).rows.some(r=>r.id===w2.id))
  assert.ok(project(cfg,[],'2026-12-22',360,[x]).rows.some(r=>r.id===w2.id))
  const p=project(cfg,[],day,360,[{...dose,time:1170}])
  assert.ok(p.deviations.length)
  assert.equal(p.rows.find(r=>r.id===w2.id).time,1170)
})
test('second daily dose stays pinned when first dose gets logged',()=>{
  const second={...dose,item:b.id,slot:'auto-'+b.id+'-1',time:910}
  const logged={...second,id:'log',slot:'auto-'+b.id+'-0',time:600}
  const p=project(cfg,[logged],day,601,[second])
  assert.equal(p.rows.find(r=>r.item===b.id).time,910)
  assert.ok(alertsFor(p,601).some(r=>r.time===910))
  assert.ok(!project(cfg,[logged,{...second,id:'fact',plan:second.id}],day,910,[second]).plans.length)
})
test('skip one dose without changing a daily total, including no interval',()=>{
  const c={items:[{...b,count:3}],rules:[]}
  const s={day,id:'s',item:b.id,slot:'auto-'+b.id+'-1',med:true,skip:true,time:610}
  assert.equal(project(c,[],day,500,[s]).counts[0].left,2)
  assert.equal(project(c,[],day,500).counts[0].left,3)
})
test('browser data and service worker are scoped to test',()=>{
  const src=readFileSync('docs/test/app.mjs','utf8')
  assert.match(src,/const key='dagritme.test.v1'/)
  assert.deepEqual(src.match(/localStorage.setItem\([^,]+/g),['localStorage.setItem(key','localStorage.setItem(key'])
  assert.match(src,/register\('\.\/sw.js'/)
  assert.ok(!src.includes('localStorage.clear'))
})

const lunch={day,id:'lunch',item:'food',name:'Eten',med:false,time:750}
const noon={...a,takeWithin:30,eatWithin:0,windows:[{id:'slot',start:780,pref:780,end:780}]}
const priorConfig={items:[noon],rules:[]}
const actual={...dose,slot:'slot',time:780}
test('30 min before intake: a real meal on the boundary counts, 31 minutes does not',()=>{
  const p=project(priorConfig,[],day,720)
  assert.deepEqual(p.required[0].options,[[750,779]])
  assert.equal(p.required[0].pre,true)
  assert.deepEqual(project(priorConfig,[lunch],day,760).required,[])
  assert.deepEqual(project(priorConfig,[lunch,actual],day,780).warnings,[])
  assert.match(project(priorConfig,[{...lunch,time:749},actual],day,780).warnings[0],/Geen eten/)
  assert.match(project(priorConfig,[actual,{...lunch,time:781}],day,781).warnings[0],/Geen eten/)
  assert.ok(project(priorConfig,[{...lunch,time:749}],day,780).issues.length)
})
const both={items:[noon],rules:[{kind:'after',a:noon.id,value:10}]}
test('minimum and maximum create an inclusive bounded window',()=>{
  assert.deepEqual(project(both,[],day,700).required[0].options,[[750,770]])
  assert.equal(project(both,[{...lunch,time:770}],day,771).required.length,0)
  assert.ok(project(both,[{...lunch,time:771}],day,772).issues.length)
  assert.ok(project(both,[],day,771).issues.length)
  assert.deepEqual(project(both,[],day,770).required[0].options,[[770,770]])
  assert.deepEqual(project(both,[lunch],day,780).issues,[])
})
test('flexible dose shifts with a linked meal and retains separate post-dose meal',()=>{
  const flex={...noon,windows:[{id:'slot',start:700,pref:810,end:840}],eatWithin:60}
  const c={items:[flex],rules:[...both.rules,{kind:'before',a:noon.id,value:20}]}
  const r=project(c,[],day,700,[{...dinner,link:'pre-slot',time:750}])
  assert.equal(r.rows[0].time,780)
  assert.deepEqual(r.required.map(x=>x.options),[[[750,770]],[[800,840]]])
  const logged=project(c,[lunch],day,755)
  assert.equal(logged.rows[0].time,780)
  assert.equal(logged.required.length,1)
  assert.equal(logged.rows[0].mealBy,780)
  assert.equal(project(c,[lunch],day,750).rows[0].time,780)
})
test('no fabricated food log in elapsed minutes, and yesterday can qualify',()=>{
  const p=project(both,[{...lunch,time:749}],day,771)
  assert.ok(p.issues.length)
  const next={items:[{...noon,windows:[{id:'slot',start:5,pref:5,end:5}]}],rules:both.rules}
  assert.deepEqual(project(next,[{...lunch,time:1420,day:'2026-12-20'}],day,1).required,[])
  assert.ok(project(next,[],day,1).issues.length)
})
test('new JSON field optional on old files, strict on new ones',()=>{
  const x=JSON.parse(sample)
  delete x.medicijnen[0].innemenBinnen
  x.medicijnen[1].innemenBinnen=30
  const c=decode(JSON.stringify(x))
  assert.equal(c.items[0].takeWithin,0)
  assert.equal(encode(c).medicijnen[1].innemenBinnen,30)
  x.medicijnen[1].innemenBinnen=19
  assert.throws(()=>decode(JSON.stringify(x)))
})
test('meal alerts and daily count reflect the most recent food log',()=>{
  const p=project(both,[],day,700)
  assert.ok(alertsFor(p,700).some(x=>x.time===750&&x.title.includes('eetmoment')))
  assert.ok(alertsFor(p,700).some(x=>x.time===780&&x.title.includes('Controleer')))
  const c={items:[{...noon,mode:'daily',count:1,windows:[]}],rules:both.rules}
  assert.match(project(c,[lunch],day,750).counts[0].hint,/12:40 – 13:00/)
})
test('new meal constrained by another medication and no historical meal invented',()=>{
  const other={...b,mode:'windows',windows:[{id:'other',start:746,pref:746,end:746}]}
  const cfg={items:[noon,other],rules:[...both.rules,{kind:'before',a:b.id,value:30}]}
  assert.ok(project(cfg,[],day,710).issues.length)
  assert.ok(project(cfg,[{...dose,item:b.id,slot:'other',time:746}],day,747).issues.length)
})
