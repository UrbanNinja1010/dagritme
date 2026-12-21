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

export function project(cfg,events,day,now){
  events=linkWindows(cfg,events,day)
  const yesterday=shift(day,-1)
  const facts=events.filter(e=>!e.skip&&e.day>=yesterday&&e.day<=day)
    .map(e=>({...e,time:e.time-(e.day===day?0:1440)})).sort((a,b)=>a.time-b.time)
  const doses=facts.filter(e=>e.med),items=[],notes=[],issues=[],counts=[]
  const rules=cfg.rules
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
    const windows=[]
    const add=(start,end=start)=>windows.push({id:'auto-'+i.id+'-'+windows.length,start,end,pref:start})
    if(i.mode==='interval'){
      if(!last){
        const bound=earliest(i.id)
        notes.push(i.name+' · '+(bound>now?'Wachttijd na registraties tot '+label(bound)+'. ':'')+'Registreer de laatste inname om vooruit te kijken.')
      }
      else{
        const due=last.time+i.every
        if(due<now)issues.push(i.name+' · Het berekende moment van '+label(due)+' is voorbij. Controleer je registraties. Er wordt geen inhaaldosis gepland.')
        else{
          for(let t=due;t<1440&&windows.length<=64;t+=i.every)add(t)
          // Include tomorrow's first fixed dose for today's food cutoff.
          if(windows.length<=64)add(due+windows.length*i.every)
        }
      }
    }else if(i.mode==='daily'){
      if(n>i.count)issues.push(i.name+' · Meer innames geregistreerd dan het ingestelde aantal per dag.')
      if(n<i.count){
        if(!wait){
          // A daily total by itself cannot tell us when to take a dose.
          const bound=earliest(i.id)
          if(bound>=1440)issues.push(i.name+' · De wachttijd loopt door tot morgen. Het dagtotaal past niet meer.')
          counts.push({item:i.id,name:i.name,left:i.count-n,bound})
        }else{
          for(let k=0;k<i.count-n;k++)add(now,1439)
        }
      }
    }else{
      windows.push(...i.windows)
      // Preserve recorded doses when switching back to explicit windows.
      if(taken.some(e=>e.day===day&&!windows.some(w=>w.id===e.slot)))
        issues.push(i.name+' · Een inname is niet gekoppeld aan een venster. Controleer het schema.')
    }
    size+=windows.length
    items.push({...i,windows})
  }
  if(size>64)issues.push('Te veel innames om te berekenen. Controleer de intervallen.')
  const p=plan({items:size>64?[]:items,rules},events,day,now)
  if(p.error)issues.push(p.error)
  for(const d of doses.filter(d=>d.day===day)){
    const i=items.find(i=>i.id===d.item)
    if(i?.mode!=='interval')continue
    const prev=doses.slice(0,doses.indexOf(d)).findLast(e=>e.item===d.item)
    if(prev&&d.time-prev.time!==i.every)notes.push(i.name+' · De geregistreerde tussenpoos wijkt af van het vaste interval. De vooruitblik begint bij de laatste inname.')
  }
  const warnings=[...p.warnings,...notes]
  const rows=issues.length?[]:p.rows.map(r=>({...r,mode:items.find(i=>i.id===r.item).mode}))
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
    required.push({name:d.name,start,end,options,actual:!!d.day})
  }
  required.sort((a,b)=>a.end-b.end)
  const ranges=issues.length?[]:eating([...doses,...rows],rules,now)
  return {rows,ranges,required,counts,warnings,issues,missed:p.missed}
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
    const entries=copy.filter(e=>e.day===day&&e.item===i.id)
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
