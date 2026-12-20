import test from 'node:test'
import assert from 'node:assert/strict'
import {plan,slots,gap,minutes} from './docs/plan.mjs'
const day='2026-12-21'
const item=(id,start,pref,end,med=true)=>({id,name:id,med,windows:[{id,start,pref,end}]})
const rule=(kind,value,b)=>({kind,a:'A',b,value})
const A=item('A',420,480,540), B=item('B',420,490,660), meal=item('Lunch',450,490,620,false)
const snack={day,item:'snack',id:'s',name:'Snack',med:false,time:480}
const config={items:[A,meal],rules:[rule('before',30),rule('after',45)]}
test('snack, correction and recalculation preserve facts',()=>{
  const facts=Object.freeze([Object.freeze(snack)])
  const p=plan(config,facts,day,480)
  assert.equal(p.rows.find(r=>r.med).time,525)
  assert.equal(plan(config,[{...snack,time:470}],day,480).rows.find(r=>r.med).time,515)
})
test('exact boundaries, preview and impossible windows',()=>{
  assert.equal(plan(config,[],day,400,{A:480,Lunch:510}).error,undefined)
  assert.ok(plan(config,[],day,400,{A:480,Lunch:509}).error)
  assert.ok(plan(config,[],day,400,{A:480,Lunch:480}).error)
  assert.equal(plan(config,[],day,400,{A:500,Lunch:455}).error,undefined)
  assert.equal(plan(config,[],day,400).rows.length,2)
})
test('different medicines and two doses',()=>{
  const c={items:[A,B],rules:[rule('between',120,'B')]}
  const p=plan(c,[],day,420)
  assert.ok(p.rows[1].time-p.rows[0].time>=120)
  const repeat={items:[{...A,windows:[...A.windows,...B.windows]}],rules:[rule('between',120,'A')]}
  assert.equal(plan(repeat,[{...snack,item:'A',med:true,slot:'A'}],day,481).rows[0].time,600)
})
test('yesterday is considered, missed windows never move',()=>{
  const c={items:[A],rules:[rule('between',540,'A')]}
  assert.equal(plan(c,[{...snack,day:'2026-12-20',item:'A',med:true,time:1410}],day,0).rows[0].time,510)
  assert.equal(plan(c,[],day,541).missed.length,1)
  assert.equal(plan(c,[],day,541).rows.length,0)
})
test('logged violation produces warning, no duplicate doses',()=>{
  const p=plan(config,[snack,{...snack,id:'e',slot:'A',item:'A',med:true,time:485}],day,490)
  assert.equal(p.warnings.length,1)
  assert.ok(p.rows.every(r=>!r.med))
})
test('compare 1500 small schedules to exhaustive enumeration',()=>{
  let seed=5
  const rand=n=>(seed=seed*16807%2147483647)%n
  for(let trial=0;trial<1500;trial++){
    const items=['A','B','food','C'].map((id,i)=>{
      const lo=rand(5),hi=lo+rand(5)
      return item(id,lo,lo+rand(hi-lo+1),hi,i!==2)
    })
    const rules=[rule('before',rand(5)+1),rule('after',rand(5)+1),rule('between',rand(6)+1,'B'),{kind:'between',a:'B',b:'C',value:rand(5)+1}]
    const c={items,rules},nodes=slots(c)
    const valid=(r,s)=>r.time<s.time?s.time-r.time>=gap(r,s,rules):r.time>s.time?r.time-s.time>=gap(s,r,rules):!gap(r,s,rules)&&!gap(s,r,rules)
    function brute(k){
      if(k===nodes.length)return true
      const r=nodes[k]
      for(r.time=r.start;r.time<=r.end;r.time++)if(nodes.slice(0,k).every(s=>valid(r,s))&&brute(k+1))return true
      return false
    }
    const p=plan(c,[],day,0)
    assert.equal(!p.error,brute(0),JSON.stringify(c))
    for(const [i,r] of p.rows.entries())assert.ok(r.start<=r.time&&r.time<=r.end&&p.rows.slice(0,i).every(s=>valid(r,s)))
  }
})
test('dashboard accepts the full browser clock string',()=>{
  assert.equal(minutes('08:15:12 GMT+0100 (CET)'),495)
  assert.ok(Number.isInteger(minutes(new Date().toTimeString())))
  assert.equal(plan(config,[],day,minutes('00:10:01 GMT+0100')).rows.length,2)
})

import {project,eating} from './docs/flow.mjs'
const drug={id:'A',name:'A',med:true,mode:'interval',every:360,windows:[]}
const flow={items:[drug],rules:[rule('before',30),rule('after',60)]}
const dose={...snack,med:true,item:'A',name:'A',id:'d'}
test('rolling intervals, projected eating blocks and inclusive boundaries',()=>{
  const p=project(flow,[dose],day,485)
  assert.deepEqual(p.rows.map(r=>r.time),[840,1200,1560])
  assert.deepEqual(p.ranges,[[510,780],[870,1140],[1230,1439]])
  assert.equal(project(flow,[dose,{...snack,time:780}],day,780).issues.length,0)
  assert.ok(project(flow,[dose,{...snack,time:781}],day,781).issues.length)
})
test('actual time replaces projection and shifts remaining intervals',()=>{
  const p=project(flow,[dose,{...dose,id:'x',time:855}],day,855)
  assert.deepEqual(p.rows.map(r=>r.time),[1215,1575])
  assert.equal(p.ranges[0][0],885)
})
test('tomorrow and yesterday constrain today',()=>{
  assert.equal(project(flow,[{...dose,time:1430,day:'2026-12-20'}],day,0).ranges[0][0],20)
  assert.equal(project(flow,[{...dose,time:1100}],day,1100).ranges.at(-1)[1],1400)
})
test('no invented time for a daily total, absent anchor or missed interval',()=>{
  const c={...flow,items:[{...drug,mode:'daily',count:3}]}
  const p=project(c,[snack],day,480)
  assert.equal(p.rows.length,0)
  assert.equal(p.counts[0].bound,540)
  assert.equal(project(flow,[],day,0).rows.length,0)
  assert.ok(project(flow,[dose],day,841).issues.length)
})
test('daily minimum interval and eating move earliest remaining times',()=>{
  const c={items:[{...drug,mode:'daily',count:3}],rules:[...flow.rules,rule('between',240,'A')]}
  const p=project(c,[dose,{...snack,time:710}],day,710)
  assert.deepEqual(p.rows.map(r=>r.time),[770,1010])
  assert.deepEqual(project(c,[dose],day,710).rows.map(r=>r.time),[720,960])
  assert.ok(project(c,[dose],day,1300).issues.length)
})
test('combined gaps and overlapping food restrictions',()=>{
  const c={items:[drug,{...drug,id:'B',name:'B'}],rules:[...flow.rules,rule('between',120,'B'),{kind:'before',a:'B',value:90},{kind:'after',a:'B',value:40}]}
  const b={...dose,id:'b',item:'B',name:'B',time:530}
  assert.ok(project(c,[dose,b],day,530).issues.length)
  assert.deepEqual(eating([dose,b],c.rules,490),[[620,1439]])
})
test('old meal windows are ignored, existing medication windows remain',()=>{
  const p=project(config,[],day,400)
  assert.deepEqual(p.rows.map(r=>r.name),['A'])
  assert.deepEqual(p.ranges,[[400,435],[510,1439]])
})
import {matchingWindow} from './docs/flow.mjs'
test('quick log only auto-selects an unambiguous active dose window',()=>{
  const windows=[{id:'one',start:420,end:540},{id:'two',start:540,end:600}]
  assert.equal(matchingWindow(windows,420).id,'one')
  assert.equal(matchingWindow(windows,540),null)
  assert.equal(matchingWindow(windows,600).id,'two')
  assert.equal(matchingWindow(windows,601),null)
})
