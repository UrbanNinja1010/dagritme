import {project,delay,label,matchingWindow,hasWindows,linkWindows} from './flow.mjs'
import {clock,minutes,dateKey,shift} from './plan.mjs'
const $=s=>globalThis.document?.querySelector(s), main=$('main'), dialog=$('dialog'), form=$('form')
const uid=()=>crypto.randomUUID()
import {encode,decode} from './transfer.mjs'
import {alertsFor} from './alerts.mjs'
const key='dagritme.test.v1'
const todayPlan=()=>db.plans||[]
let editorTargets=[],pendingAlerts=[],lastDay,reminderTimer

const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const now=()=>minutes(new Date().toTimeString())
const paths={
 today:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M9 15l2 2 4-4',
 pill:'M4 12l8-8a5.66 5.66 0 0 1 8 8l-8 8a5.66 5.66 0 0 1-8-8 M8 8l8 8',
 food:'M3 3v6q4 5 8 0V3 M7 3v18 M20 21V3q-5 3-5 11h5',
 history:'M3 4v6h6 M3 10a9 9 0 1 1 1 7 M12 7v6l4 2',
 check:'M4 12l5 5L20 6', plus:'M12 4v16 M4 12h16',right:'M9 5l7 7-7 7',
 preview:'M3 6h4c5 0 5 12 10 12h4m-3-3 3 3-3 3 M3 18h4l2-2 M15 8l2-2h4l-3-3m3 3-3 3',
 edit:'M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4'
}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
const btn=(a,t,c='',label='')=>'<button type="button" class="'+c+'" data-act="'+a+'" '+(label?'aria-label="'+esc(label)+'"':'')+'>'+t+'</button>'
const notice=t=>'<div class="notice">'+esc(t)+'</div>'
const range=s=>clock(s.start)+' – '+clock(s.end)
const title=d=>new Date(d+'T12:00').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'})
const land='<svg class="land" aria-hidden="true" viewBox="0 0 200 200" preserveAspectRatio="xMaxYMax slice"><circle cx="158" cy="90" r="63" fill="#ffffff0a"/><circle cx="158" cy="90" r="46" fill="#ffffff10"/><circle cx="158" cy="90" r="32" fill="#ffca88"/><path fill="#438478" d="M0 200Q90 90 200 99V200Z"/><path fill="#75a895" d="M0 200Q116 155 200 116V200Z"/><path fill="#28685e" d="M0 200Q100 135 200 172V200Z"/></svg>'
let day=dateKey(), viewed=day, page='today', db, raw, timer, result, cfg, activeDay
function initial(){return {versions:{[day]:{items:[],rules:[]}},events:[]}}
function load(){
  try{
    raw=localStorage.getItem(key)
    db=raw?JSON.parse(raw):initial()
    if(!raw){raw=JSON.stringify(db);localStorage.setItem(key,raw)}
  }catch{
    main.textContent='Opslag niet beschikbaar. Controleer je browserinstellingen. Er is niets opgeslagen.'
    throw Error('Opslag niet beschikbaar')
  }
}
function configAt(d){
  const k=Object.keys(db.versions).filter(k=>k<=d).sort().pop()
  return db.versions[k]||{items:[],rules:[]}
}
function flash(t){
  clearTimeout(timer)
  $('#toast').textContent=t
  timer=setTimeout(()=>$('#toast').textContent='',2900)
}
function update(change,message='Opgeslagen'){
  const copy=structuredClone(db)
  if(dateKey()!==day||localStorage.getItem(key)!==raw){
    dialog.close();load();render();flash('Planning gewijzigd. Probeer opnieuw.');return
  }
  change(copy)
  const data=JSON.stringify(copy)
  try{localStorage.setItem(key,data)}catch{return alert('Opslaan mislukt. Controleer je vrije opslagruimte.')}
  db=copy;raw=data;dialog.close();render();flash(message)
}
function configure(change){
  update(copy=>{
    const c=structuredClone(configAt(day))
    change(c)
    copy.versions[day]=c
  })
}
function show(heading,body,save,submit='Opslaan'){
  form.onclick=null;form.onchange=null;form.oninput=null
  form.innerHTML='<div class="between"><h2>'+esc(heading)+'</h2>'+btn('close','✕','plain','Sluiten')+'</div>'+body+
    '<div role="alert" id="error"></div>'+(save?'<div class="actions"><button class="primary">'+submit+'</button></div>':'')
  form.onsubmit=e=>{e.preventDefault();save?.(Object.fromEntries(new FormData(form)))}
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
const error=t=>$('#error').innerHTML=notice(t)
const timeField=(name,label,value)=>'<label>'+label+'<input type="time" required name="'+name+'" value="'+(value==null?'':clock(value))+'"></label>'
const option=(id,t,selected)=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+esc(t)+'</option>'
const dot=(med,done=false)=>'<span class="dot '+(done?'done':med?'med':'')+'">'+icon(done?'check':med?'pill':'food')+'</span>'
const meds=()=>cfg.items.filter(i=>i.med)
const todayEvents=()=>linkWindows(cfg,db.events,activeDay).filter(e=>e.day===activeDay).sort((a,b)=>a.time-b.time)
const duration=m=>[Math.floor(m/60)?Math.floor(m/60)+' uur':'',m%60?m%60+' min':''].filter(Boolean).join(' ')
const modeText=i=>i.mode==='daily'?i.count+'× per dag':i.mode==='interval'?'Elke '+duration(i.every):i.windows.map(range).join(', ')
const summary=r=>r.pin?'Vastgezet':r.mode==='daily'?'Op z’n vroegst':r.mode==='interval'?'Volgens interval':'Gepland'
const foodRange=([l,h])=>l===h?label(l):label(l)+' – '+label(h)
function foodBands(p){
  let free=p.ranges
  const bands=[]
  for(const r of p.required){
    if(p.issues.length)continue
    for(const [time,end] of r.options){
      bands.push({time,end,eat:true,required:r})
      free=free.flatMap(([l,h])=>[[l,Math.min(h,time-1)],[Math.max(l,end+1),h]]).filter(([l,h])=>l<=h)
    }
  }
  return bands.concat(free.map(([time,end])=>({time,end,eat:true}))).sort((a,b)=>a.time-b.time)
}
function headline(p,at){
  const band=foodBands(p)[0],next=p.rows[0]
  const first=band&&[band.time,band.end],due=p.required[0]
  const text=p.issues.length?'Onzeker':!first?'Geen ruimte':first[0]===at?'Nu':label(first[0])
  const sub=p.issues.length?'Controleer je schema':!first?'Vandaag geen eetruimte':(first[0]===at?'Tot en met ':'Vanaf '+label(first[0])+' t/m ')+label(first[1])
  return '<div class="hero">'+land+'<div class="eyebrow">Wanneer kan ik eten?</div><strong>'+text+'</strong><small>'+sub+'</small></div>'+
    (due?'<div class="due"><b>'+esc(due.name)+' · '+(due.pre?'Vooraf eten verplicht':due.actual?'Eten verplicht':'Eten bij geplande inname')+'</b><br>'+(p.issues.length?'Uiterlijk '+label(due.end)+' · controleer het conflict':due.options.map(foodRange).join(' of '))+'</div>':'')+
    '<div class="next">'+dot(true)+'<div class="grow"><small>Volgende inname</small><b>'+esc(next?.name||(p.issues.length?'Controle nodig':'Geen tijd berekend'))+'</b></div>'+
    (next?'<div class="right"><b>'+label(next.time)+'</b><small>'+summary(next)+'</small></div>':'')+'</div>'+
    (next?.mealBy!=null?'<p class="meal-note">Gegeten om '+label(next.mealAt)+' · uiterlijk innemen om '+label(next.mealBy)+'</p>':'')+
    p.issues.map(notice).join('')+p.deviations.map(notice).join('')+p.warnings.map(notice).join('')+
    p.counts.map(c=>'<div class="card"><b>'+esc(c.name)+' · nog '+c.left+'× vandaag</b><small>Geen vast tijdstip. '+(c.hint|| (c.bound>at?'Wachttijd na registraties tot '+label(c.bound)+'.':'Alleen het aantal is bekend.'))+'</small></div>').join('')+
    (p.counts.length||p.warnings.length?'<small>De eetblokken houden alleen rekening met geregistreerde en berekende innames.</small>':'')
}
function timeline(p,at){
  const entries=todayEvents().map(e=>({...e,logged:true}))
  if(p){
    const pinned=new Set(p.plans.filter(x=>x.med).map(x=>x.slot))
    const dynamic=(p.reference||p.rows).filter(e=>!pinned.has(e.id))
    entries.push(...dynamic.map(e=>({...e,blocked:!!p.reference})),...p.plans.map(e=>({...e,fixed:true})),...foodBands(p),...p.missed.filter(s=>!pinned.has(s.id)).map(s=>({...s,miss:true,time:s.end})))
    entries.push({time:at,marker:true})
  }else{
    entries.push(...todayPlan().filter(x=>x.day===activeDay&&!entries.some(e=>e.plan===x.id||x.med&&e.slot===x.slot)).map(x=>({...x,fixed:true})))
  }
  const rank=e=>e.logged?0:e.marker?1:2
  const sorted=entries.sort((a,b)=>a.time-b.time||rank(a)-rank(b))
  const conflict=p&&(p.issues.length||p.deviations.length)
  return (p?overview(sorted,at,conflict):'')+'<div class="track">'+sorted.map(e=>{
    if(e.marker)return '<div class="marker">Nu · '+clock(at)+'</div>'
    const action=()=>{
      if(!p||e.time>=1440)return ''
      editorTargets.push(e)
      return 'pin:'+(editorTargets.length-1)
    }
    if(e.eat){
      const r=e.required
      const inner=icon('food')+'<span class="grow"><b>'+foodRange([e.time,e.end])+'</b><small>'+(r?(r.pre?'Eten vóór inname · ':'Eten verplicht · ')+esc(r.name)+(r.actual?'':' (gepland)')+(r.options.length>1?' · kies één blok':''):'Ruimte om te eten')+'</small></span>'
      return e.time>=1440?'<div class="band">'+inner+'</div>':btn(action(),inner+icon('plus'),'band'+(r?' due':''))
    }
    const sub=e.logged?(e.skip?'Gemist':e.corrected?'Gecorrigeerd':'Geregistreerd'):e.skip?'Overgeslagen · alleen vandaag':e.fixed?(e.time<at?'Plan voorbij · niet geregistreerd':conflict?'Vastgezet · controleer conflict':'Vastgezet'):e.miss?'Venster voorbij · niet geregistreerd':e.blocked?'Referentie · planning in conflict':'Automatisch · '+summary(e)
    const inner='<span class="time">'+label(e.time)+'</span>'+dot(e.med,e.logged&&!e.skip)+'<span class="grow"><b>'+esc(e.name)+'</b><small>'+sub+(e.mealBy!=null?' · gegeten '+label(e.mealAt)+', uiterlijk '+label(e.mealBy):'')+'</small></span>'
    if(e.logged)return btn('event:'+e.id,inner+icon('edit'),'entry logged')
    if(!p||e.time>=1440)return '<div class="entry">'+inner+'</div>'
    return btn(action(),inner+icon('edit'),'entry '+(e.skip?'skipped':e.fixed?'pinned'+(conflict?' clash':''):e.blocked?'clash':'future'))
  }).join('')+(entries.length?'':'Geen registraties.')+'</div>'
}
function overview(entries,at,conflict){
  const x=t=>Math.max(3,Math.min(357,t/4))
  const colors={record:'#1b7963',fixed:'#5940ab',auto:'#6584ae',food:'#a5dec1',due:'#f1ae4f',danger:'#c94435'}
  let bars='',dots=''
  for(const e of entries){
    if(e.time>=1440||e.marker||e.skip||e.miss)continue
    if(e.eat){
      bars+='<rect x="'+x(e.time)+'" y="34" width="'+Math.max(1,x(e.end)-x(e.time))+'" height="13" rx="3" fill="'+(e.required?colors.due:colors.food)+'"/>'
    }else{
      const color=e.logged?colors.record:conflict?colors.danger:e.fixed?colors.fixed:colors.auto
      const y=e.med?17:40
      dots+=e.fixed?'<rect x="'+(x(e.time)-5)+'" y="'+(y-5)+'" height="10" width="10" fill="'+color+'" rx="2"/>':'<circle cx="'+x(e.time)+'" cy="'+y+'" r="4.5" fill="'+color+'"/>'
    }
  }
  return '<div class="overview"><svg aria-label="Dag van 0 tot 24 uur met medicatie boven en eten onder" viewBox="0 0 360 70"><rect width="360" height="53" rx="8" fill="#eff3f3"/>'+bars+dots+'<path stroke="#173c36" stroke-width="1.5" d="M'+x(at)+' 1v52"/>'+[0,6,12,18,24].map(h=>'<text x="'+(9+h*14.25)+'" y="67" font-size="11" text-anchor="middle" fill="#47625f">'+String(h).padStart(2,'0')+'</text>').join('')+'</svg><small><b>● Gedaan</b> <b>■ Vast</b> <b>● Automatisch</b></small></div>'
}
function logButtons(){
  return '<div class="between section"><h2>Nu registreren</h2>'+btn('past',icon('history')+' Eerder','plain')+'</div><div class="quick">'+
    btn('log:food',icon('food')+' Gegeten')+meds().map(i=>{
      const list=todayEvents().filter(e=>e.item===i.id&&!e.skip)
      return btn('log:'+i.id,icon('pill')+'<span>'+esc(i.name)+'<small>'+(list.length?'Laatste '+clock(list.at(-1).time):'Ingenomen')+'</small></span>')
    }).join('')+'</div>'
}
function home(){
  const at=now()
  editorTargets=[];result=project(cfg,db.events,day,at,todayPlan())
  return '<div class="between"><div><h1>Vandaag</h1><small>'+title(day)+'</small></div>'+btn('preview',icon('preview')+' Wat als?')+'</div>'+
    (meds().length?headline(result,at):'<div class="hero">'+land+'<div class="eyebrow">Aan de slag</div><div class="name">Wanneer kan ik weer eten?</div><small>Voeg je eerste medicijn toe.</small>'+btn('item',icon('plus')+' Medicijn toevoegen')+'</div>')+
    logButtons()+'<div class="between section"><h2>Tijdlijn</h2>'+btn('newplan',icon('plus')+' Plan','primary')+'</div><small>Tik op een blok om een tijd vast te zetten of een dosis over te slaan.</small>'+timeline(result,at)+
    '<small>Tik op een registratie om die te corrigeren. Eetblokken gelden voor het tijdstip waarop je eten registreert. De vooruitblik gaat ervan uit dat je de getoonde tijden volgt.</small>'
}
function settings(){
  return '<h1>Medicatie</h1><div class="section actions">'+btn('transfer','Import & export')+btn('alerts','Meldingen')+'</div><p>Stel per medicijn de herhaling en wachttijden in.</p>'+meds().map(i=>{
    const a=delay(cfg.rules,i.id,'after'),b=delay(cfg.rules,i.id,'before'),g=delay(cfg.rules,i.id,'between')
    return btn('item:'+i.id,dot(true)+'<span class="grow"><b>'+esc(i.name)+'</b><small>'+modeText(i)+(g?' · minimaal '+duration(g)+' ertussen':'')+'</small><small>'+[a?'Na eten '+duration(a)+' wachten':'',i.takeWithin?'Binnen '+duration(i.takeWithin)+' na eten innemen':'',b?'Na inname '+duration(b)+' wachten met eten':'',i.eatWithin?'Binnen '+duration(i.eatWithin)+' eten':''].filter(Boolean).join(' · ')+'</small></span>'+icon('right'),'entry')
  }).join('')+btn('item',icon('plus')+' Medicijn toevoegen','primary')+
  (meds().length>1?'<h2>Tussen medicijnen</h2>'+cfg.rules.filter(r=>r.kind==='between'&&r.a!==r.b).map(r=>btn('pair:'+r.id,'<span class="grow">'+esc([r.a,r.b].map(id=>meds().find(i=>i.id===id)?.name).join(' en '))+'<small>Minimaal '+duration(r.value)+' ertussen</small></span>'+icon('edit'),'entry')).join('')+btn('pair',icon('plus')+' Tussenpoos instellen'):'')
}
function render(){
  if(day!==dateKey()){day=viewed=dateKey();dialog.close()}
  activeDay=page==='history'?viewed:day
  cfg=configAt(activeDay)
  $('nav').innerHTML=Object.entries({today:'Vandaag',pill:'Medicatie',history:'Historie'}).map(([k,t])=>btn(k,icon(k)+t,page===k?'active':'')).join('')
  main.innerHTML=(page==='today'?home():page==='pill'?settings():'<h1>Historie</h1><label>Dag<input type="date" id="day" value="'+viewed+'" max="'+day+'"></label>'+btn('past',icon('plus')+' Registratie')+'<h2>'+title(viewed)+'</h2>'+timeline(null))+
    '<footer>Laat alle tijden en regels vóór gebruik controleren door je apotheker. Dagritme rekent alleen met wat je invoert.<br><br>Alleen in deze browser opgeslagen. Bij wissen van sitegegevens gaat je geschiedenis verloren.</footer>'
  scheduleAlerts()
  if($('#day'))$('#day').onchange=e=>{if(e.target.value&&e.target.value<=day){viewed=e.target.value;render()}}
}
function period(key,text,m=0){
  return '<div class="period"><b>'+text+'</b><div class="row">'+['uur','min'].map((u,k)=>'<label><input aria-label="'+text+' in '+u+'" type="number" inputmode="numeric" name="'+key+k+'" min="0" max="'+(k?59:24)+'" placeholder="0" value="'+((k?m%60:Math.floor(m/60))||'')+'">'+u+'</label>').join('')+'</div></div>'
}
const read=(v,key)=>Number(v[key+0]||0)*60+Number(v[key+1]||0)
function editItem(id){
  const old=meds().find(i=>i.id===id),mode=old?(old.mode||'windows'):'daily'
  const win=w=>'<div class="card" data-id="'+(w?.id||uid())+'"><div class="row">'+timeField('start','Vanaf',w?.start)+timeField('pref','Voorkeur',w?.pref)+timeField('end','T/m',w?.end)+'</div>'+btn('remove','Verwijder venster','plain')+'</div>'
  const field=(k,t)=>period(k,t,delay(cfg.rules,id,k))
  show(old?'Medicijn wijzigen':'Medicijn toevoegen','<label>Naam<input name="name" required maxlength="60" value="'+esc(old?.name||'')+'"></label><label>Hoe vaak?<select name="mode">'+
    Object.entries({daily:'Aantal keer per dag',interval:'Om de zoveel uur',windows:'Vaste tijdvensters'}).map(([k,t])=>option(k,t,mode)).join('')+'</select></label>'+
    '<section id="daily"><label>Keer per dag<input name="count" type="number" inputmode="numeric" min="1" max="24" required value="'+(old?.count||'')+'"></label><small>Zonder tussenpoos houden we alleen het aantal bij.</small></section>'+
    '<section id="interval">'+period('every','Elke',old?.every)+'<small>Vanaf de laatste inname, ook ’s nachts. Bij een verstreken tijdstip stopt de vooruitblik.</small></section>'+
    '<section id="windows"><div id="list">'+(old?.windows?.length?old.windows:[null]).map(win).join('')+'</div>'+btn('more','+ Venster')+'</section>'+
    '<div id="gap">'+field('between','Minimaal tussen twee doses')+'</div><h2>Eten</h2><small>Laat leeg als er geen wachttijd geldt.</small>'+
    field('after','Na eten minimaal wachten')+
    period('prior','Na eten innemen binnen',old?.takeWithin)+'<small>Maximale tijd tussen eten en inname. Leeg betekent geen maximum.</small><p id="priorExample"></p><hr>'+
    field('before','Na inname wachten met eten')+
    period('limit','Na inname eten binnen',old?.eatWithin)+'<small>Deze twee tijden tellen vanaf de inname. Ook een snack telt als eten.</small><p id="example"></p>'+
    (old?btn('delete','Medicijn verwijderen','danger'):''),
    v=>{
      const name=v.name.trim(),item=id||uid(),every=read(v,'every')
      if(!name||meds().some(i=>i.id!==id&&i.name.toLowerCase()===name.toLowerCase()))return error('Kies een unieke naam.')
      const windows=v.mode==='windows'?[...form.querySelectorAll('[data-id]')].map(el=>{
        const [start,pref,end]=[...el.querySelectorAll('input')].map(n=>minutes(n.value))
        return {id:el.dataset.id,start,pref,end}
      }):[]
      if(v.mode==='windows'&&(!windows.length||windows.some(w=>w.start>w.pref||w.pref>w.end)))return error('Controleer de volgorde binnen elk venster.')
      if(v.mode==='interval'&&(!every||every>1440))return error('Vul een interval in van maximaal 24 uur.')
      const takeWithin=read(v,'prior')
      if(takeWithin>1440)return error('Het maximum na eten is 24 uur.')
      if(takeWithin&&takeWithin<read(v,'after'))return error('Na eten kan de minimale wachttijd niet langer zijn dan het maximum.')
      const eatWithin=read(v,'limit')
      if(eatWithin>1440)return error('De uiterste eettijd is maximaal 24 uur.')
      if(eatWithin&&eatWithin<read(v,'before'))return error('De uiterste eettijd valt vóór het einde van de wachttijd.')
      const rules=['before','after','between'].map(kind=>({id:uid(),a:item,b:kind==='between'?item:null,kind,value:read(v,kind)})).filter(r=>r.value)
      if(rules.some(r=>r.value>1440))return error('Wachttijden zijn maximaal 24 uur.')
      configure(c=>{
        const entry={id:item,med:true,name,mode:v.mode,eatWithin,takeWithin,windows,count:Number(v.count)||null,every:every||null}
        if(old)c.items[c.items.findIndex(i=>i.id===id)]=entry
        else c.items.push(entry)
        c.rules=c.rules.filter(r=>r.a!==item||(r.kind==='between'&&r.b!==item)).concat(rules)
      })
    })
  const example=()=>{
    const v=Object.fromEntries(new FormData(form)),min=read(v,'before'),max=read(v,'limit')
    const earliest=Math.max(1,read(v,'after')),latest=read(v,'prior')
    $('#priorExample').textContent=!latest?'':earliest>latest?'De minimale wachttijd is langer dan het maximum.':'Bij eten om 12:30 valt de inname tussen '+label(750+earliest)+' en '+label(750+latest)+' (inclusief).'
    $('#example').textContent=!max?'':min>max?'De wachttijd is langer dan de eettermijn.':'Bij inname om 08:00 moet je '+(min?'van '+label(480+min)+' t/m ':'uiterlijk om ')+label(480+max)+' eten.'
  }
  form.oninput=example
  example()
  const select=form.elements.mode
  select.onchange=()=>{
    for(const k of ['daily','interval','windows','gap']){
      const el=$('#'+k)
      el.hidden=k==='gap'?select.value==='interval':select.value!==k
      el.querySelectorAll('input').forEach(n=>n.disabled=el.hidden)
    }
  }
  select.onchange()
  form.onclick=e=>{
    const a=e.target.closest('button')?.dataset.act
    if(a==='more')$('#list').insertAdjacentHTML('beforeend',win())
    if(a==='remove')e.target.closest('.card').remove()
    if(a==='delete'&&confirm('Medicijn en gekoppelde regels verwijderen? Registraties blijven staan.'))configure(c=>{
      c.items=c.items.filter(i=>i.id!==id)
      c.rules=c.rules.filter(r=>r.a!==id&&r.b!==id)
    })
  }
}
function editPair(id){
  const old=cfg.rules.find(r=>r.id===id)
  const select=(k,n)=>'<label>Medicijn '+(n+1)+'<select name="'+k+'">'+meds().map(i=>option(i.id,i.name,old?.[k]||meds()[n].id)).join('')+'</select></label>'
  show('Tussen medicijnen',select('a',0)+select('b',1)+period('gap','Minimaal ertussen',old?.value)+(old?btn('delete','Verwijderen','danger'):''),v=>{
    const value=read(v,'gap')
    if(!value||value>1440||v.a===v.b)return error('Kies twee verschillende medicijnen en een tussenpoos tot 24 uur.')
    if(cfg.rules.some(r=>r.id!==id&&r.kind==='between'&&r.a!==r.b&&[v.a,v.b].includes(r.a)&&[v.a,v.b].includes(r.b)))return error('Deze combinatie bestaat al. Pas de bestaande regel aan.')
    configure(c=>{c.rules=c.rules.filter(r=>r.id!==id);c.rules.push({id:id||uid(),kind:'between',a:v.a,b:v.b,value})})
  })
  form.onclick=e=>{if(e.target.dataset.act==='delete')configure(c=>c.rules=c.rules.filter(r=>r.id!==id))}
}
const food={id:'food',name:'Gegeten',med:false,mode:'food'}
const choices=()=>[food,...(activeDay!==day&&!meds().length?configAt(day).items.filter(i=>i.med&&i.mode):meds())]
function makeEvent(i,t,slot){
  return {id:uid(),day:activeDay,time:t,item:i.id,name:i.name,med:i.med,slot}
}
function saveEvent(event){
  if(event.day===day&&event.time>now())return error('Dit tijdstip ligt in de toekomst.')
  const i=meds().find(m=>m.id===event.item)
  if(hasWindows(i)&&!event.extra){
    const open=i.windows.filter(w=>!todayEvents().some(e=>e.id!==event.id&&e.slot===w.id))
    const matches=open.filter(w=>w.start<=event.time&&event.time<=w.end)
    if(matches.length===1)event.slot=matches[0].id
    else if(matches.length&&!matches.some(w=>w.id===event.slot))return error('Kies het juiste venster voor dit tijdstip.')
    else if(!matches.length&&!open.some(w=>w.id===event.slot))return error('Kies het venster dat bij deze inname hoort.')
  }
  const duplicate=todayEvents().some(e=>e.id!==event.id&&!e.skip&&e.item===event.item&&e.time===event.time)
  if(duplicate){dialog.open?error('Dit tijdstip is al geregistreerd.'):flash('Al geregistreerd op dit tijdstip.');return}
  if(!event.corrected&&!event.extra)event=associate(event)
  update(c=>{c.events=c.events.filter(e=>e.id!==event.id);c.events.push(event)},event.name+' · '+clock(event.time))
}
function editEvent(item,slot,old){
  const options=choices().flatMap(i=>!hasWindows(i)?[{i}]:[...i.windows.filter(w=>!todayEvents().some(e=>e.slot===w.id)).map(w=>({i,w})),{i,extra:true}])
  const selected=options.findIndex(o=>o.i.id===item&&(!slot||o.w?.id===slot))
  const med=old&&meds().find(i=>i.id===old.item)
  const picker=hasWindows(med)&&!old.extra?'<label>Venster<select name="window">'+med.windows.filter(w=>!todayEvents().some(e=>e.id!==old.id&&e.slot===w.id)).map(w=>option(w.id,range(w),old.slot)).join('')+'</select></label>':''
  const fields=old?'<p>'+esc(old.name)+'</p>'+picker:'<label>Wat heb je gedaan?<select name="choice">'+options.map(({i,w,extra},k)=>option(k,i.name+(w?' · '+range(w):extra?' · extra inname':''),selected)).join('')+'</select></label>'
  show(old?'Tijd corrigeren':'Registreren',fields+title(activeDay)+timeField('time','Tijdstip',old?.time??(activeDay===day?now():null))+
    (old?btn('delete','Registratie verwijderen','danger'):''),
    v=>{
      const time=minutes(v.time)
      if(old)return saveEvent({...old,slot:v.window||old.slot,corrected:true,skip:false,time})
      const {i,w,extra}=options[Number(v.choice)]
      saveEvent({...makeEvent(i,time,w?.id),extra})
    })
  form.elements.time.oninput=()=>{
    const t=minutes(form.elements.time.value)
    const sel=form.elements.choice
    const i=old?med:options[Number(sel.value)].i
    if(!hasWindows(i)||old?.extra||(!old&&options[Number(sel.value)].extra))return
    const w=matchingWindow(i.windows.filter(w=>!todayEvents().some(e=>e.id!==old?.id&&e.slot===w.id)),t)
    if(w){
      if(old)form.elements.window.value=w.id
      else sel.value=String(options.findIndex(o=>o.w?.id===w.id))
    }
  }
  form.onclick=e=>{if(e.target.dataset.act==='delete'&&confirm('Registratie verwijderen?'))update(c=>c.events=c.events.filter(r=>r.id!==old.id),'Registratie verwijderd')}
}
function preview(){
  show('Wat als…','<label>Stel dat ik nu<select name="what">'+choices().map(i=>option(i.id,i.med?i.name+' inneem':'eet')).join('')+'</select></label><small>Voorbeeld · er wordt niets opgeslagen.</small><div id="impact"></div>')
  const select=form.elements.what
  function compare(){
    const at=now(),i=choices().find(i=>i.id===select.value)
    const available=!hasWindows(i)?[]:i.windows.filter(w=>!todayEvents().some(e=>e.slot===w.id))
    const w=matchingWindow(available,at)||available.sort((a,b)=>Math.abs(a.pref-at)-Math.abs(b.pref-at))[0]
    if(hasWindows(i)&&!w){$('#impact').innerHTML=notice('Alle vensters zijn geregistreerd.');return}
    const p=project(cfg,[...db.events,associate(makeEvent(i,at,w?.id))],day,at,todayPlan())
    const before=project(cfg,db.events,day,at,todayPlan())
    const diff=meds().map(m=>{
      const first=x=>x.rows.find(r=>r.item===m.id)
      const a=first(before),b=first(p)
      if(!a&&!b)return ''
      return '<div class="entry"><b class="grow">'+esc(m.name)+'</b>'+(a?label(a.time):'—')+' → '+(b?label(b.time):'—')+'</div>'
    }).join('')
    $('#impact').innerHTML=(w?'<small>Voor venster '+range(w)+'</small>':'')+headline(p,at)+(diff?'<h3>Volgende inname per medicijn</h3>'+diff:'')+timeline(p,at)
    $('#impact').querySelectorAll('button').forEach(b=>b.disabled=true)
  }
  select.onchange=compare
  compare()
}
if(typeof document!=='undefined'){
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]')
  if(!button)return
  const [a,id,slot]=button.dataset.act.split(':')
  if(a==='close')return dialog.close()
  if(dialog.open)return
  form.onclick=null
  if(['today','pill','history'].includes(a)){
    page=a;viewed=day;render();window.scrollTo(0,0);return
  }
  if(a==='transfer')transfer()
  if(a==='alerts')alertSettings()
  if(a==='newplan')editPlan()
  if(a==='pin')editPlan(editorTargets[Number(id)])
  if(a==='item')editItem(id)
  if(a==='pair')editPair(id)
  if(a==='past')editEvent(id,slot)
  if(a==='event')editEvent(null,null,todayEvents().find(r=>r.id===id))
  if(a==='preview')preview()
  if(a==='log'){
    const i=choices().find(i=>i.id===id)
    if(hasWindows(i)){
      const available=i.windows.filter(w=>!todayEvents().some(e=>e.slot===w.id))
      if(!available.length)return editEvent(id)
      const time=now(),match=matchingWindow(available,time)
      if(match)return saveEvent(makeEvent(i,time,match.id))
      return editEvent(id,available[0].id)
    }
    saveEvent(makeEvent(i,now()))
  }
})
load()
render()
let lastMinute=now()
function refresh(){
  checkAlerts()
  if(dateKey()!==day||(!dialog.open&&lastMinute!==now())){
    lastMinute=now();render()
  }
}
setInterval(refresh,5000)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('storage',e=>{if(e.key===key||!e.key){dialog.close();load();render()}})
$('#status').textContent='Lokale opslag'
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('#status').textContent='✓ Offline beschikbaar').catch(()=>$('#status').textContent='Offline niet beschikbaar')

}
function associate(event){
  const open=todayPlan().filter(p=>p.day===event.day&&p.med===event.med&&!p.skip&&(!p.med||p.item===event.item)&&!db.events.some(e=>e.plan===p.id))
  const pin=event.slot?open.find(p=>p.slot===event.slot):open.filter(p=>Math.abs(p.time-event.time)<=15).sort((a,b)=>Math.abs(a.time-event.time)-Math.abs(b.time-event.time))[0]
  if(pin)return {...event,slot:pin.slot,plan:pin.id}
  if(event.slot||event.plan)return event
  // Keep the ordinal of unpinned daily doses stable on subsequent recalculation.
  const i=meds().find(i=>i.id===event.item)
  if(i?.mode==='daily'){
    const free=Array.from({length:i.count},(_,k)=>'auto-'+i.id+'-'+k)
      .find(id=>!todayPlan().some(x=>x.slot===id&&x.day===event.day)&&!db.events.some(x=>x.day===event.day&&x.slot===id))
    if(free)event.slot=free
  }
  return event
}
function editPlan(entry){
  const existing=entry?.required&&result.plans.find(p=>p.link===entry.required.link)
  if(existing)entry={...existing,fixed:true}
  const old=entry?.fixed?entry:null
  const chosen=entry?.med?(old?.slot||entry.id):null
  const at=now()
  const choices=[{id:'food',name:'Eten',med:false}]
  for(const i of meds()){
    let targets=result.targets.filter(t=>t.item===i.id)
    if(i.mode==='interval'&&!targets.length&&!todayEvents().some(e=>e.item===i.id))
      targets=[{id:'auto-'+i.id+'-0',item:i.id,name:i.name,med:true,pref:at}]
    targets.forEach((t,k)=>{
      if(todayPlan().some(x=>x.day===day&&x.slot===t.id&&x.id!==old?.id))return
      const number=t.id.startsWith('auto-')?Number(t.id.split('-').at(-1))+1:i.windows.findIndex(w=>w.id===t.id)+1
      choices.push({...t,title:i.name+' · dosis '+number+(hasWindows(i)?' · '+range(t):'')})
    })
  }
  if(chosen&&!choices.some(c=>c.id===chosen))choices.push({id:chosen,item:entry.item,name:entry.name,med:true})
  const initial=entry?.eat&&!entry.required?Math.min(entry.end,Math.max(entry.time,at+30)):entry?.time??Math.min(1439,at+30)
  const linked=entry?.required?.link||old?.link
  const links=result.required.slice()
  if(linked&&!links.some(r=>r.link===linked))links.push({link:linked,pre:linked.startsWith('pre-'),name:'Bestaande koppeling'})
  const select=choices.map(c=>option(c.id,c.title||c.name,chosen||'food')).join('')
  show(old?'Plan aanpassen':'Plan voor vandaag','<label>Activiteit<select name="target">'+select+'</select></label>'+
    timeField('time','Geplande tijd',initial)+
    '<label id="link">Eten koppelen aan<select name="link"><option value="">Los eetmoment</option>'+links.map(r=>option(r.link,(r.pre?'Vóór ':'Na ')+r.name+(r.start!=null?' · '+label(r.start)+' – '+label(r.end):''),linked)).join('')+'</select><small>Bij een koppeling schuift een flexibele inname waar mogelijk mee.</small></label>'+
    '<div id="effect"></div><div class="actions">'+btn('skip','Vandaag overslaan')+(old?btn('release','Losmaken','danger'):'')+'</div>'+
    (entry&&!entry.eat&&!entry.skip?'<div class="actions">'+btn('done','Nu registreren')+btn('actual','Andere werkelijke tijd')+'</div>':'')+
    '<small>Een plan geldt alleen vandaag. Registreren doe je apart.</small>',()=>commit(false),'Vastzetten')
  const el=form.elements
  const target=()=>choices.find(c=>c.id===el.target.value)
  const make=skip=>{
    const t=target()
    return {id:old?.id||draftId,day,item:t.med?t.item:'food',med:t.med,name:t.name,slot:t.med?t.id:undefined,
      time:minutes(el.time.value),skip,link:t.med?undefined:el.link.value||undefined}
  }
  if(old)el.target.disabled=true
  const draftId=uid()
  const without=()=>todayPlan().filter(x=>x.id!==old?.id)
  function simulate(skip){
    const pin=make(skip)
    if(pin.med&&old?.slot!==pin.slot&&todayPlan().some(x=>x.day===day&&x.slot===pin.slot&&x.id!==pin.id))return error('Deze dosis heeft al een plan.')
    return project(cfg,db.events,day,now(),[...without(),pin])
  }
  function change(){
    const t=target()
    $('#link').hidden=t.med||!links.length
    form.querySelector('[data-act=skip]').hidden=!t.med||!!old?.skip
    if(!el.time.value)return
    const p=simulate(false)
    const shifts=p.rows.map(r=>{
      const prev=result.rows.find(x=>x.id===r.id)
      return prev&&prev.time!==r.time?'<small>'+esc(r.name)+' · '+label(prev.time)+' → '+label(r.time)+'</small>':''
    }).join('')
    const warnings=[...p.issues,...p.deviations]
    if(minutes(el.time.value)<now())warnings.push('Dit tijdstip is voorbij. Je kunt het als plan bewaren of een werkelijke tijd registreren.')
    $('#effect').innerHTML=warnings.map(notice).join('')+shifts
    form.querySelector('button.primary').textContent=warnings.length?'Toch vastzetten':'Vastzetten'
  }
  function commit(skip){
    if(!el.time.value)return error('Vul een tijd in.')
    const pin=make(skip)
    if(pin.med&&old?.slot!==pin.slot&&todayPlan().some(x=>x.day===day&&x.slot===pin.slot&&x.id!==pin.id))return error('Deze dosis heeft al een plan.')
    if(skip&& !confirm('Deze dosis vandaag overslaan? Je vaste instellingen blijven staan.'))return
    update(c=>{c.plans=[...without(),pin]},skip?'Vandaag overgeslagen':'Plan vastgezet')
  }
  form.oninput=change
  form.onchange=change
  form.onclick=e=>{
    const a=e.target.closest('button')?.dataset.act
    if(a==='release')update(c=>{c.plans=without()},'Losgemaakt')
    if(a==='skip')commit(true)
    if(a==='done'||a==='actual'){
      const t=target(),i=t.med?meds().find(m=>m.id===t.item):food
      if(!i)return error('Dit medicijn staat niet meer in je instellingen.')
      const event={...makeEvent(i,now(),t.med?t.id:undefined),plan:old?.id}
      if(a==='done')return saveEvent(event)
      show('Werkelijke tijd',esc(i.name)+timeField('time','Tijdstip',Math.min(now(),initial)),v=>saveEvent({...event,time:minutes(v.time)}))
    }
  }
  change()
}

function transfer(){
  show('Import & export','<p>Alleen medicijninstellingen. Geen registraties, plannen of meldingen.</p>'+
    '<div class="actions">'+btn('export','JSON downloaden')+btn('copy','JSON kopiëren')+'</div>'+
    '<p><a href="./spec.html" target="_blank" rel="noopener">Specificatie en AI-opdracht ↗</a> · <a href="./voorbeeld.json" download>Voorbeeld</a></p>'+
    '<h2>Instellingen laden</h2>'+btn('live','Instellingen uit de gewone app lezen')+
    '<small>Alleen na een tik, uit dezelfde browser. De gewone app blijft ongewijzigd.</small>'+
    '<label>JSON-bestand<input type="file" accept=".json,application/json" name="file"></label><label>Of plak JSON<textarea name="json" rows="5" spellcheck="false"></textarea></label>'+
    '<div id="importPreview"></div><small>JSON bevat leesbare medicijngegevens. Controleer alle regels met je apotheker, zeker na gebruik van AI.</small>',()=>{
      try{
        const text=form.elements.json.value
        const next=decode(text,cfg)
        if(checked!==text){
          checked=text
          $('#importPreview').innerHTML='<h3>Controleer de vervanging</h3>'+next.items.map(i=>{
            const details=['after','before','between'].map((k,j)=>[delay(next.rules,i.id,k),['na eten','na inname','tussen doses'][j]])
            details.push([i.takeWithin,'uiterlijk innemen na eten'],[i.eatWithin,'uiterlijk eten na inname'])
            return '<div class="card"><b>'+esc(i.name)+'</b><small>'+modeText(i)+'</small>'+details.filter(([m])=>m).map(([m,t])=>'<small>'+t+' · '+duration(m)+'</small>').join('')+'</div>'
          }).join('')+next.rules.filter(r=>r.b&&r.a!==r.b).map(r=>'<p>'+esc([r.a,r.b].map(id=>next.items.find(i=>i.id===id).name).join(' ↔ '))+' · '+duration(r.value)+'</p>').join('')+
            notice('Vervangt de testinstellingen vanaf vandaag. Registraties blijven staan. Plannen van vandaag worden gewist. Je kunt de laatste import terugdraaien.')
          $('#error').innerHTML=''
          form.querySelector('button.primary').textContent='Testinstellingen vervangen'
          $('#importPreview').scrollIntoView()
          return
        }
        update(c=>{
          c.backup={day,cfg,plans:todayPlan().filter(x=>x.day===day)}
          c.versions[day]=next
          c.plans=todayPlan().filter(x=>x.day!==day)
        },'Instellingen geïmporteerd')
      }catch(e){error(e.message)}
    },'Import controleren')
  let checked
  const area=form.elements.json
  const reset=()=>{
    checked=null
    $('#importPreview').innerHTML=''
    $('#error').innerHTML=''
    form.querySelector('button.primary').textContent='Import controleren'
  }
  area.oninput=reset
  form.elements.file.onchange=async e=>{
    reset()
    area.value=''
    const file=e.target.files[0]
    if(!file)return
    if(file.size>262144)return error('Bestand groter dan 256 KiB.')
    try{area.value=await file.text()}catch{error('Bestand niet leesbaar.')}
  }
  if(db.backup?.day===day)form.insertAdjacentHTML('beforeend',btn('undo','Laatste import herstellen','plain'))
  form.onclick=async e=>{
    const a=e.target.closest('button')?.dataset.act
    if(a==='undo'&&confirm('De testinstellingen en plannen van vóór de laatste import herstellen? Latere wijzigingen hierin gaan verloren.'))update(c=>{
      c.versions[day]=c.backup.cfg
      c.plans=todayPlan().filter(x=>x.day!==day).concat(c.backup.plans)
      delete c.backup
    })
    if(a==='live'){
      reset()
      try{
        const live=JSON.parse(localStorage.getItem('dagritme.v1')||'null')
        const d=Object.keys(live?.versions||{}).filter(k=>k<=day).sort().pop()
        if(!d||!live.versions[d].items.some(i=>i.med))return error('Geen instellingen gevonden. Open de testlink in dezelfde browser als de gewone app.')
        area.value=JSON.stringify(encode(live.versions[d]),null,2)
      }catch{error('Kon de instellingen niet lezen.')}
    }
    if(!['export','copy'].includes(a))return
    if(!meds().length)return error('Voeg eerst een medicijn toe of importeer je instellingen.')
    const text=JSON.stringify(encode(cfg),null,2)
    if(a==='copy'){
      try{await navigator.clipboard.writeText(text);$('#error').textContent='Gekopieerd.'}
      catch{reset();area.value=text;area.select();$('#error').textContent='Kopieer de geselecteerde tekst.'}
      return
    }
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
    link.download='dagritme-instellingen-'+day+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
}
function alertSettings(){
  const enabled=db.alerts||'off'
  show('Meldingen','<p>Alleen zolang de testapp actief is. Een vergrendelde telefoon of gesloten app kan meldingen missen.</p>'+
    '<label>Herinneringen<select name="alerts">'+Object.entries({off:'Uit',inapp:'In de app',browser:'In de app en via de browser'}).map(([k,t])=>option(k,t,enabled)).join('')+'</select></label>'+
    '<p>Bij geplande innames en maaltijden, bij het openen van een eetblok en bij een verplicht eetmoment. Geen automatische melding bij conflicten of onzekere tijden.</p>'+
    '<small>Browsermeldingen tonen geen medicijnnamen. Toestemming geldt voor deze GitHub Pages-host. Gebruik dit niet als enige herinnering.</small>',async v=>{
      if(v.alerts==='browser'){
        try{
          if(!('Notification' in window)||!navigator.serviceWorker||await Notification.requestPermission()!=='granted')throw new Error()
        }catch{return error('Browsermeldingen niet beschikbaar. Kies ‘In de app’.')}
      }
      update(c=>{c.alerts=v.alerts})
    })
}
function scheduleAlerts(){
  if(!db.alerts||db.alerts==='off'){
    pendingAlerts=[]
    $('#reminder').textContent=''
    return
  }
  const at=now()
  const p=project(configAt(day),db.events,day,at,todayPlan())
  pendingAlerts=alertsFor(p,at)
  lastDay=day
}
function checkAlerts(){
  if(!pendingAlerts.length||lastDay!==dateKey()||localStorage.getItem(key)!==raw)return
  const t=now()
  const due=pendingAlerts.filter(a=>a.time===t)
  pendingAlerts=pendingAlerts.filter(a=>a.time>t)
  for(const a of due){
    const tag=day+'-'+t+'-'+a.id
    if(sessionStorage.getItem('dagritme.test.'+tag))continue
    sessionStorage.setItem('dagritme.test.'+tag,'1')
    $('#reminder').textContent=clock(t)+' · '+a.title
    clearTimeout(reminderTimer)
    reminderTimer=setTimeout(()=>$('#reminder').textContent='',60000)
    if(db.alerts==='browser'&&window.Notification?.permission==='granted'){
      navigator.serviceWorker.getRegistration('./').then(r=>r?.showNotification('Dagritme · Test',{body:'Bekijk je planning van '+clock(t)+'.',tag})).catch(()=>{})
    }
  }
}
