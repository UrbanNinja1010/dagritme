import {plan,gap,shift,clock} from './plan.mjs'

const food={med:false}
export function delay(rules,id,kind,other=id){
  const drug={med:true,item:id}
  if(kind==='before')return gap(drug,food,rules)
  if(kind==='after')return gap(food,drug,rules)
  return gap(drug,{med:true,item:other},rules)
}
export const label=t=>(t>=1440?'Morgen ':t<0?'Gisteren ':'')+clock((t+1440)%1440)

// Closed minute ranges. A boundary exactly at the configured delay is allowed.
export function eating(doses,rules,now,end=1439){
  let ranges=[[now,end]]
  for(const d of doses){
    const pre=delay(rules,d.item,'after'),post=delay(rules,d.item,'before')
    if(!pre&&!post)continue
    const left=d.time-Math.max(pre,1),right=d.time+Math.max(post,1)
    ranges=ranges.flatMap(([l,h])=>[[l,Math.min(h,left)],[Math.max(l,right),h]])
      .filter(([l,h])=>l<=h)
  }
  return ranges
}

function calculate(cfg,events,day,now,plans){
  const meals=plans.filter(p=>!p.med&&!p.skip)
  const pins=plans.filter(p=>p.med&&!p.skip)
  const omitted=new Set(plans.filter(p=>p.skip).map(p=>p.slot))
  const deviations=[],targets=[],linked=new Set()

  events=linkWindows(cfg,events,day)
  const yesterday=shift(day,-1)
  const facts=events.filter(e=>!e.skip&&e.day>=yesterday&&e.day<=day)
    .map(e=>({...e,time:e.time-(e.day===day?0:1440)})).sort((a,b)=>a.time-b.time)
  const doses=facts.filter(e=>e.med),items=[],notes=[],issues=[],counts=[]
  const rules=cfg.rules
  const lastMeal=facts.findLast(e=>!e.med)
  const mealHint=(i,lower)=>{
    if(!i.takeWithin)return ''
    const min=Math.max(1,delay(rules,i.id,'after'))
    const end=lastMeal?.time+i.takeWithin
    const start=Math.max(lower,lastMeal?.time+min)
    return lastMeal&&start<=end?'Op basis van eten om '+label(lastMeal.time)+': '+label(start)+' – '+label(end)+'.':
      'Vooraf eten nodig · maximaal '+i.takeWithin+' min vóór de inname.'
  }
  function earliest(id){
    let bound=now
    for(const f of facts){
      const med={med:true,item:id}
      const g=gap(f,med,rules)
      bound=Math.max(bound,f.time+(g||(gap(med,f,rules)?1:0)))
    }
    return bound
  }
  let size=0
  for(const i of cfg.items.filter(i=>i.med)){
    const taken=doses.filter(d=>d.item===i.id),last=taken.at(-1)
    const n=taken.filter(d=>d.day===day).length
    const wait=delay(rules,i.id,'between')
    const mine=plans.filter(p=>p.item===i.id)
    const windows=[]
    let ordinal=n
    const add=(start,end=start)=>windows.push({id:'auto-'+i.id+'-'+ordinal++,start,end,pref:start})
    if(i.mode==='interval'){
      if(!last){
        const first=mine.find(p=>!p.skip)
        if(first){
          for(let t=first.time;t<1440&&windows.length<=64;t+=i.every)add(t)
        }
        const bound=earliest(i.id)
        if(!first)notes.push(i.name+' · '+(bound>now?'Wachttijd na registraties tot '+label(bound)+'. ':'')+'Registreer de laatste inname om vooruit te kijken. '+mealHint(i,bound))
      }
      else{
        let due=last.time+i.every
        while(due<now&&omitted.has('auto-'+i.id+'-'+ordinal)){add(due);due+=i.every}
        if(due<now)issues.push(i.name+' · Het berekende moment van '+label(due)+' is voorbij. Controleer je registraties. Er wordt geen inhaaldosis gepland.')
        else{
          for(let t=due;t<1440&&windows.length<=64;t+=i.every)add(t)
          // Include tomorrow's first fixed dose for today's food cutoff.
          if(windows.length<=64)add(due+windows.length*i.every)
        }
      }
    }else if(i.mode==='daily'){
      if(n>i.count)issues.push(i.name+' · Meer innames geregistreerd dan het ingestelde aantal per dag.')
      const used=new Set(taken.filter(e=>e.day===day&&e.slot?.startsWith('auto-')).map(e=>e.slot))
      const remaining=[]
      for(let k=0;k<i.count;k++){
        const slot='auto-'+i.id+'-'+k
        if(!used.has(slot)&&!omitted.has(slot))remaining.push(slot)
      }
      for(let k=used.size;k<n;k++){
        const pos=remaining.findIndex(id=>!mine.some(p=>p.slot===id))
        remaining.splice(Math.max(0,pos),1)
      }
      if(remaining.length){
        if(!wait){
          // A daily total by itself cannot tell us when to take a dose.
          const bound=earliest(i.id)
          if(bound>=1440)issues.push(i.name+' · De wachttijd loopt door tot morgen. Het dagtotaal past niet meer.')
          const untimed=remaining.filter(id=>!mine.some(p=>p.slot===id))
          if(untimed.length)counts.push({item:i.id,name:i.name,left:untimed.length,bound,hint:mealHint(i,bound)})
          for(const id of remaining)if(!untimed.includes(id))windows.push({id,start:now,pref:now,end:1439})
        }else{
          for(const id of remaining)windows.push({id,start:now,pref:now,end:1439})
        }
      }
    }else{
      windows.push(...i.windows)
      // Preserve recorded doses when switching back to explicit windows.
      if(taken.some(e=>e.day===day&&e.extra))notes.push(i.name+' · Extra inname buiten het schema geregistreerd.')
      if(taken.some(e=>e.day===day&&!e.extra&&!windows.some(w=>w.id===e.slot)))
        issues.push(i.name+' · Een inname is niet gekoppeld aan een venster. Controleer het schema.')
    }
    const active=[]
    for(const original of windows){
      const w={...original}
      if(taken.some(e=>e.day===day&&e.slot===w.id)){
        active.push(w)
        continue
      }
      if(w.start<1440)targets.push({...w,item:i.id,name:i.name,med:true})
      if(omitted.has(w.id))continue
      const pin=pins.find(p=>p.slot===w.id)
      if(pin){
        if(pin.time<w.start||pin.time>w.end)deviations.push(i.name+' om '+label(pin.time)+' valt buiten '+label(w.start)+' – '+label(w.end)+'.')
        w.start=w.end=w.pref=pin.time
        w.pin=pin.id
      }
      for(const meal of meals.filter(m=>m.link===w.id||m.link==='pre-'+w.id)){
        linked.add(meal.id)
        const pre=meal.link==='pre-'+w.id
        const max=pre?i.takeWithin:i.eatWithin
        const min=Math.max(1,delay(rules,i.id,pre?'after':'before'))
        const low=Math.max(w.start,pre?meal.time+min:meal.time-max,now)
        const high=Math.min(w.end,pre?meal.time+max:meal.time-min)
        if(!max||low>high)issues.push(i.name+' en eten om '+label(meal.time)+' passen niet binnen de ingestelde tijden.')
        else {w.start=low;w.end=high;w.pref=Math.max(low,Math.min(w.pref,high))}
      }
      active.push(w)
    }
    size+=active.length
    items.push({...i,windows:active})
  }
  for(const meal of meals){
    if(meal.link&&!linked.has(meal.id)){
      const d=doses.find(d=>d.id===meal.link||d.slot===meal.link&&d.day===day)
      const max=items.find(i=>i.id===d?.item)?.eatWithin
      if(!d||!max||meal.time<d.time+Math.max(1,delay(rules,d.item,'before'))||meal.time>d.time+max)
        issues.push('Eten om '+label(meal.time)+' past niet meer bij de gekoppelde inname.')
    }
    items.push({id:meal.id,med:false,name:'Eten om '+label(meal.time),windows:[{id:meal.id,start:meal.time,pref:meal.time,end:meal.time}]})
  }
  for(const p of pins)if(!targets.some(t=>t.id===p.slot))issues.push(p.name+' · De vastgezette dosis ontbreekt in het huidige schema.')
  if(size>64||plans.length>96)issues.push('Te veel innames om te berekenen. Controleer de intervallen.')
  const p=plan({items:size>64||plans.length>96?[]:items,rules},events,day,now)
  if(p.error)issues.push(p.error)
  for(const d of doses.filter(d=>d.day===day)){
    const i=items.find(i=>i.id===d.item)
    if(i?.mode!=='interval')continue
    const prev=doses.slice(0,doses.indexOf(d)).findLast(e=>e.item===d.item)
    if(prev&&d.time-prev.time!==i.every)notes.push(i.name+' · De geregistreerde tussenpoos wijkt af van het vaste interval. De vooruitblik begint bij de laatste inname.')
  }
  const warnings=[...p.warnings,...notes]
  const rows=issues.length?[]:p.rows.filter(r=>r.med).map(r=>({...r,mode:items.find(i=>i.id===r.item).mode}))
  // Intersect each deadline with all food restrictions. Keep a missed or
  // blocked obligation visible even when the medication plan has conflicts.
  const required=[]
  const allowed=eating([...doses,...rows],rules,now,2879)
  for(const d of [...doses,...rows]){
    const max=items.find(i=>i.id===d.item)?.eatWithin
    if(!max||d.time>=1440)continue
    const start=d.time+Math.max(1,delay(rules,d.item,'before')),end=d.time+max
    if(end<0||facts.some(e=>!e.med&&e.time>=start&&e.time<=end))continue
    if(end<now){
      warnings.push(d.name+' · Geen eten geregistreerd tussen '+label(start)+' en '+label(end)+'.')
      continue
    }
    const options=allowed.map(([l,h])=>[Math.max(l,start),Math.min(h,end)]).filter(([l,h])=>l<=h)
    required.push({name:d.name,start,end,options,actual:!!d.day,link:d.slot||d.id,item:d.item})
  }
  for(const d of rows){
    const max=items.find(i=>i.id===d.item)?.takeWithin
    if(!max)continue
    const start=d.time-max,end=d.time-Math.max(1,delay(rules,d.item,'after'))
    const meal=facts.findLast(e=>!e.med&&e.time>=start&&e.time<=end)
    if(meal){
      d.mealBy=meal.time+max
      d.mealAt=meal.time
      continue
    }
    const options=allowed.map(([l,h])=>[Math.max(l,start),Math.min(h,end)]).filter(([l,h])=>l<=h)
    if(options.length)required.push({name:d.name,start,end,options,actual:false,pre:true,link:'pre-'+d.id,item:d.item})
    else issues.push(d.name+' · Geen passend eetmoment vóór de inname.')
  }
  required.sort((a,b)=>a.end-b.end)
  const ranges=issues.length?[]:eating([...doses,...rows],rules,now)
  return {rows,ranges,required,counts,warnings,issues,missed:p.missed.filter(r=>r.med),targets,deviations}
}

// A single matching open window can be logged without guessing which dose it is.
export function matchingWindow(windows,time){
  const matches=windows.filter(w=>w.start<=time&&time<=w.end)
  return matches.length===1?matches[0]:null
}

export const hasWindows=i=>i?.med&&(!i.mode||i.mode==='windows')

// Reconcile old missing/stale links without rewriting the log. Preserve explicit
// selections inside overlapping windows and never count one window twice.
export function linkWindows(cfg,events,day){
  const copy=events.map(e=>({...e}))
  for(const i of cfg.items.filter(hasWindows)){
    const entries=copy.filter(e=>e.day===day&&e.item===i.id&&!e.extra)
    const free=new Set(i.windows)
    const fits=e=>[...free].filter(w=>w.start<=e.time&&e.time<=w.end)
    const match=(e,w)=>{e.slot=w.id;free.delete(w)}
    const pending=entries.filter(e=>{
      const w=fits(e).find(w=>w.id===e.slot)
      if(!w)return true
      match(e,w)
      return false
    })
    let changed
    do{
      changed=false
      for(const e of [...pending]){
        const ws=fits(e)
        if(ws.length!==1)continue
        match(e,ws[0])
        pending.splice(pending.indexOf(e),1)
        changed=true
      }
    }while(changed)
    for(const e of pending){
      const w=[...free].find(w=>w.id===e.slot)
      if(w&&!i.windows.some(x=>x.start<=e.time&&e.time<=x.end))match(e,w)
      else e.slot=undefined
    }
  }
  return copy
}


// Pins are day-specific intentions. Never convert one to a fact without a log.
export function project(cfg,events,day,now,plans=[]){
  const today=events.filter(e=>e.day===day)
  const open=plans.filter(p=>p.day===day&&!today.some(e=>e.plan===p.id||p.med&&p.slot&&e.slot===p.slot))
  const overdue=open.filter(p=>!p.skip&&p.time<now)
  const active=open.filter(p=>p.skip||p.time>=now)
  const result=calculate(cfg,events,day,now,active)
  result.plans=open
  result.overdue=overdue
  if(overdue.length)result.warnings.push('Er zijn plannen voorbij zonder registratie. Controleer wat er is gebeurd.')
  // Show editable reference times during a conflict, never as valid advice.
  if(result.issues.length){
    const base=active.length?calculate(cfg,events,day,now,[]):result
    result.reference=base.rows.length?base.rows:base.targets.map(w=>({...w,time:w.pref}))
    result.targets=base.targets
  }
  return result
}
