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
