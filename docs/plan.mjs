export const clock = n => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
export const minutes = t => Number(t.slice(0,2))*60+Number(t.slice(3,5))
export function dateKey(d=new Date()){
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function shift(day,n){
  const d=new Date(day+'T12:00')
  d.setDate(d.getDate()+n)
  return dateKey(d)
}
export function slots(config){
  return config.items.flatMap(i=>i.windows.map(w=>({...w,name:i.name,item:i.id,med:i.med})))
}

// A food rule applies on the specified side of every food event, snacks included.
export function gap(a,b,rules){
  let g=0
  for(const r of rules){
    const match = r.kind==='before' ? a.item===r.a && !b.med :
      r.kind==='after' ? !a.med && b.item===r.a :
      (a.item===r.a && b.item===r.b)||(a.item===r.b && b.item===r.a)
    if(match) g=Math.max(g,r.value)
  }
  return g
}
export function plan(config,events,day,now,pins={}){
  const all=slots(config), today=events.filter(e=>e.day===day)
  const pending=all.filter(s=>!today.some(e=>e.slot===s.id))
  const missed=pending.filter(s=>s.end<now)
  const open=pending.filter(s=>s.end>=now)
  const fixed=events.filter(e=>!e.skip && e.day>=shift(day,-1) && e.day<=day)
    .map(e=>({...e,time:e.time-(e.day===day?0:1440)}))
  const warnings=[]
  for(const a of fixed.filter(e=>e.day===day)){
    const s=all.find(s=>s.id===a.slot)
    if(s && (a.time<s.start||a.time>s.end)) warnings.push(a.name+' om '+clock(a.time)+' valt buiten het venster '+clock(s.start)+' – '+clock(s.end)+'.')
    for(const b of fixed){
      if(a===b||b.time>a.time||(b.time===a.time && a.id>b.id)) continue
      const g=b.time===a.time?Math.max(gap(a,b,config.rules),gap(b,a,config.rules)):gap(b,a,config.rules)
      if(a.time-b.time<g) warnings.push(b.name+' en '+a.name+' zijn '+(a.time-b.time)+' min na elkaar geregistreerd. De regel vraagt '+g+' min.')
    }
  }
  const fail=error=>({missed,warnings,error,rows:[]})
  const start=new Date(day+'T00:00')
  if((new Date(shift(day,1)+'T00:00')-start)!==86400000 || start.getTimezoneOffset()!==new Date(shift(day,-1)+'T00:00').getTimezoneOffset())
    return fail('Rond de klokverzetting is de tijdsafstand onzeker. Automatische planning is gepauzeerd.')
  // A required food event is a feasibility constraint, never a registration.
  // Its bounds move together with a flexible planned dose.
  const realCount=open.length, links=[]
  const limits=new Map(config.items.filter(i=>i.med&&i.eatWithin).map(i=>[i.id,i.eatWithin]))
  for(const [index,d] of [...open,...fixed].entries()){
    const max=limits.get(d.item)
    if(!max)continue
    const min=Math.max(1,gap(d,{med:false},config.rules))
    const logged=index>=realCount
    if(logged&&fixed.some(e=>!e.med&&e.time>=d.time+min&&e.time<=d.time+max))continue
    const start=logged?d.time:Math.max(now,d.start), end=logged?d.time:d.end
    if(start>=1440||end+max<now)continue
    if(max<min)return fail(d.name+' · De wachttijd is langer dan de uiterste eettijd.')
    const meal=open.length
    open.push({id:'food-'+meal,med:false,name:'Eten na '+d.name,start:start+min,end:end+max})
    if(!logged)links.push([index,meal,min,Infinity],[meal,index,-max,Infinity])
  }
  // Each pair permits a before or after ordering. Propagate bounds on forced
  // orders, then search remaining orders. No partial schedule on timeout.
  const nodes=[...open,...fixed]
  const bounds=nodes.map((s,i)=>i>=open.length?[s.time,s.time]:[Math.max(now,s.start),s.end])
  for(const [i,s] of open.entries()){
    if(s.id in pins){
      const t=pins[s.id]
      if(t<bounds[i][0]||t>s.end) return fail(s.name+' valt buiten het resterende venster.')
      bounds[i]=[t,t]
    }
  }
  const pairs=[...links]
  for(let i=0;i<open.length;i++) for(let j=i+1;j<nodes.length;j++){
    const a=nodes[i], b=nodes[j]
    let ab=gap(a,b,config.rules),ba=gap(b,a,config.rules)
    if(!ab&&!ba) continue
    // Simultaneous events cannot satisfy a strictly positive one-sided gap.
    // Interchangeable daily occurrences are ordered to avoid factorial search.
    const ordered=j<open.length && a.item===b.item && a.id.startsWith('auto-') && b.id.startsWith('auto-')
    pairs.push([i,j,ab||1,ordered?Infinity:ba||1])
  }
  let budget=2000000, reason=''
  function solve(B,orders=new Map()){
    let choice,changed
    do{
      changed=false
      choice=null
      for(const p of pairs){
        if(--budget<0) return null
        const [i,j,x,y]=p, a=B[i], b=B[j]
        if(a[1]+x<=b[0]||b[1]+y<=a[0]) continue
        const left=orders.get(p)!==false && a[0]+x<=b[1],right=orders.get(p)!==true && b[0]+y<=a[1]
        if(!left&&!right){
          reason=links.includes(p)?'Het verplichte eetmoment past niet bij '+nodes[i].name+' en '+nodes[j].name+'.':nodes[i].name+' en '+nodes[j].name+' passen niet meer samen. '+(x===y||y===Infinity?'Minimale afstand '+x+' min.':'Benodigde afstand in deze volgorde '+x+' min, andersom '+y+' min.')
          return null
        }
        if(left&&right){choice??=p;continue}
        const [u,v,g]=left?[a,b,x]:[b,a,y]
        if(u[1]>v[1]-g){u[1]=v[1]-g;changed=true}
        if(v[0]<u[0]+g){v[0]=u[0]+g;changed=true}
      }
    }while(changed)
    // Earliest bounds satisfy forced edges. Prefer desired times when feasible.
    const times=B.map(([l,h],i)=>Math.min(h,Math.max(l,nodes[i].pref??l)))
    const clash=pairs.find(([i,j,x,y])=>times[i]+x>times[j]&&times[j]+y>times[i])
    if(!clash) return times
    if(choice){
      const [i,j]=choice
      const first=(nodes[i].pref??times[i])<=(nodes[j].pref??times[j])
      for(const direction of [first,!first]){
        const result=solve(B.map(r=>r.slice()),new Map(orders).set(choice,direction))
        if(result||budget<0) return result
      }
      return null
    }
    // With all orders forced, bounds are consistent for a difference system.
    // Pin one preferred time and propagate to its neighbours.
    const k=clash.slice(0,2).find(i=>B[i][0]!==B[i][1])
    if(k===undefined) return null
    B[k]=[times[k],times[k]]
    return solve(B,orders)
  }
  const times=solve(bounds)
  if(!times) return fail(budget<0?'Te veel combinaties om een planning te bevestigen.':'Geen passende planning. '+reason)
  return {missed,warnings,rows:open.slice(0,realCount).map((s,i)=>({...s,time:times[i]})).sort((a,b)=>a.time-b.time)}
}
