import {project,delay,label,matchingWindow,hasWindows,linkWindows} from './flow.mjs'
import {clock,minutes,dateKey,shift} from './plan.mjs'
const $=s=>document.querySelector(s), main=$('main'), dialog=$('dialog'), form=$('form')
const uid=()=>crypto.randomUUID()
const key='dagritme.v1'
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
  form.oninput=null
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
const summary=r=>r.mode==='daily'?'Op z’n vroegst':r.mode==='interval'?'Volgens interval':'Gepland'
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
    (due?'<div class="due"><b>'+esc(due.name)+' · '+(due.actual?'Eten verplicht':'Eten bij geplande inname')+'</b><br>'+(p.issues.length?'Uiterlijk '+label(due.end)+' · controleer het conflict':due.options.map(foodRange).join(' of '))+'</div>':'')+
    '<div class="next">'+dot(true)+'<div class="grow"><small>Volgende inname</small><b>'+esc(next?.name||(p.issues.length?'Controle nodig':'Geen tijd berekend'))+'</b></div>'+
    (next?'<div class="right"><b>'+label(next.time)+'</b><small>'+summary(next)+'</small></div>':'')+'</div>'+
    p.issues.map(notice).join('')+p.warnings.map(notice).join('')+
    p.counts.map(c=>'<div class="card"><b>'+esc(c.name)+' · nog '+c.left+'× vandaag</b><small>Geen vast tijdstip. '+(c.bound>at?'Wachttijd na registraties tot '+label(c.bound)+'.':'Alleen het aantal is bekend.')+'</small></div>').join('')+
    (p.counts.length||p.warnings.length?'<small>De eetblokken houden alleen rekening met geregistreerde en berekende innames.</small>':'')
}
function timeline(p,at){
  const entries=todayEvents().map(e=>({...e,logged:true}))
  if(p){
    entries.push(...p.rows,...foodBands(p),...p.missed.map(s=>({...s,miss:true,time:s.end})))
    entries.push({time:at,marker:true})
  }
  const rank=e=>e.logged?0:e.marker?1:2
  return '<div class="track">'+entries.sort((a,b)=>a.time-b.time||rank(a)-rank(b)).map(e=>{
    if(e.marker)return '<div class="marker">Nu · '+clock(at)+'</div>'
    if(e.required)return '<div class="band due">'+icon('food')+'<b>'+foodRange([e.time,e.end])+'</b><span>Eten verplicht · '+esc(e.required.name)+(e.required.actual?'':' (gepland)')+(e.required.options.length>1?' · kies één blok':'')+'</span></div>'
    if(e.eat)return '<div class="band">'+icon('food')+'<b>'+foodRange([e.time,e.end])+'</b> Ruimte om te eten</div>'
    const sub=e.logged?(e.skip?'Gemist':e.corrected?'Gecorrigeerd':'Geregistreerd'):e.miss?'Venster voorbij · niet geregistreerd':summary(e)
    const inner='<span class="time">'+label(e.time)+'</span>'+dot(e.med,e.logged&&!e.skip)+'<span class="grow"><b>'+esc(e.name)+'</b><small>'+sub+'</small></span>'
    return e.logged?btn('event:'+e.id,inner+icon('edit'),'entry'):e.miss?btn('past:'+e.item+':'+e.id,inner,'entry'):'<div class="entry future">'+inner+'</div>'
  }).join('')+(entries.length?'':'Geen registraties.')+'</div>'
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
  result=project(cfg,db.events,day,at)
  return '<div class="between"><div><h1>Vandaag</h1><small>'+title(day)+'</small></div>'+btn('preview',icon('preview')+' Wat als?')+'</div>'+
    (meds().length?headline(result,at):'<div class="hero">'+land+'<div class="eyebrow">Aan de slag</div><div class="name">Wanneer kan ik weer eten?</div><small>Voeg je eerste medicijn toe.</small>'+btn('item',icon('plus')+' Medicijn toevoegen')+'</div>')+
    logButtons()+'<h2>Tijdlijn</h2>'+timeline(meds().length?result:null,at)+
    '<small>Tik op een registratie om die te corrigeren. Eetblokken gelden voor het tijdstip waarop je eten registreert. De vooruitblik gaat ervan uit dat je de getoonde tijden volgt.</small>'
}
function settings(){
  return '<h1>Medicatie</h1><p>Stel per medicijn de herhaling en wachttijden in.</p>'+meds().map(i=>{
    const a=delay(cfg.rules,i.id,'after'),b=delay(cfg.rules,i.id,'before'),g=delay(cfg.rules,i.id,'between')
    return btn('item:'+i.id,dot(true)+'<span class="grow"><b>'+esc(i.name)+'</b><small>'+modeText(i)+(g?' · minimaal '+duration(g)+' ertussen':'')+'</small><small>'+[a?'Na eten '+duration(a)+' wachten':'',b?'Na inname '+duration(b)+' wachten met eten':'',i.eatWithin?'Binnen '+duration(i.eatWithin)+' eten':''].filter(Boolean).join(' · ')+'</small></span>'+icon('right'),'entry')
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
    field('after','Na eten wachten met innemen')+field('before','Na inname wachten met eten')+
    period('limit','Na inname eten binnen',old?.eatWithin)+'<small>Optioneel. Beide tijden tellen vanaf de inname. Ook een snack telt als eten.</small><p id="example"></p>'+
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
      const eatWithin=read(v,'limit')
      if(eatWithin>1440)return error('De uiterste eettijd is maximaal 24 uur.')
      if(eatWithin&&eatWithin<read(v,'before'))return error('De uiterste eettijd valt vóór het einde van de wachttijd.')
      const rules=['before','after','between'].map(kind=>({id:uid(),a:item,b:kind==='between'?item:null,kind,value:read(v,kind)})).filter(r=>r.value)
      if(rules.some(r=>r.value>1440))return error('Wachttijden zijn maximaal 24 uur.')
      configure(c=>{
        const entry={id:item,med:true,name,mode:v.mode,eatWithin,windows,count:Number(v.count)||null,every:every||null}
        if(old)c.items[c.items.findIndex(i=>i.id===id)]=entry
        else c.items.push(entry)
        c.rules=c.rules.filter(r=>r.a!==item||(r.kind==='between'&&r.b!==item)).concat(rules)
      })
    })
  const example=()=>{
    const v=Object.fromEntries(new FormData(form)),min=read(v,'before'),max=read(v,'limit')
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
  if(hasWindows(i)){
    const open=i.windows.filter(w=>!todayEvents().some(e=>e.id!==event.id&&e.slot===w.id))
    const matches=open.filter(w=>w.start<=event.time&&event.time<=w.end)
    if(matches.length===1)event.slot=matches[0].id
    else if(matches.length&&!matches.some(w=>w.id===event.slot))return error('Kies het juiste venster voor dit tijdstip.')
    else if(!matches.length&&!open.some(w=>w.id===event.slot))return error('Kies het venster dat bij deze inname hoort.')
  }
  const duplicate=todayEvents().some(e=>e.id!==event.id&&!e.skip&&e.item===event.item&&e.time===event.time)
  if(duplicate){dialog.open?error('Dit tijdstip is al geregistreerd.'):flash('Al geregistreerd op dit tijdstip.');return}
  update(c=>{c.events=c.events.filter(e=>e.id!==event.id);c.events.push(event)},event.name+' · '+clock(event.time))
}
function editEvent(item,slot,old){
  const options=choices().flatMap(i=>!hasWindows(i)?[{i}]:i.windows.filter(w=>!todayEvents().some(e=>e.slot===w.id)).map(w=>({i,w})))
  const selected=options.findIndex(o=>o.i.id===item&&(!slot||o.w?.id===slot))
  const med=old&&meds().find(i=>i.id===old.item)
  const picker=hasWindows(med)?'<label>Venster<select name="window">'+med.windows.filter(w=>!todayEvents().some(e=>e.id!==old.id&&e.slot===w.id)).map(w=>option(w.id,range(w),old.slot)).join('')+'</select></label>':''
  const fields=old?'<p>'+esc(old.name)+'</p>'+picker:'<label>Wat heb je gedaan?<select name="choice">'+options.map(({i,w},k)=>option(k,i.name+(w?' · '+range(w):''),selected)).join('')+'</select></label>'
  show(old?'Tijd corrigeren':'Registreren',fields+title(activeDay)+timeField('time','Tijdstip',old?.time??(activeDay===day?now():null))+
    (old?btn('delete','Registratie verwijderen','danger'):''),
    v=>{
      const time=minutes(v.time)
      if(old)return saveEvent({...old,slot:v.window||old.slot,corrected:true,skip:false,time})
      const {i,w}=options[Number(v.choice)]
      saveEvent(makeEvent(i,time,w?.id))
    })
  form.elements.time.oninput=()=>{
    const t=minutes(form.elements.time.value)
    const sel=form.elements.choice
    const i=old?med:options[Number(sel.value)].i
    if(!hasWindows(i))return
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
    const p=project(cfg,[...db.events,makeEvent(i,at,w?.id)],day,at)
    const before=project(cfg,db.events,day,at)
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
  if(a==='item')editItem(id)
  if(a==='pair')editPair(id)
  if(a==='past')editEvent(id,slot)
  if(a==='event')editEvent(null,null,todayEvents().find(r=>r.id===id))
  if(a==='preview')preview()
  if(a==='log'){
    const i=choices().find(i=>i.id===id)
    if(hasWindows(i)){
      const available=i.windows.filter(w=>!todayEvents().some(e=>e.slot===w.id))
      if(!available.length)return flash('Alle vensters zijn geregistreerd.')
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
  if(dateKey()!==day||(!dialog.open&&lastMinute!==now())){
    lastMinute=now();render()
  }
}
setInterval(refresh,5000)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('storage',e=>{if(e.key===key||!e.key){dialog.close();load();render()}})
$('#status').textContent='Lokale opslag'
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>$('#status').textContent='✓ Offline beschikbaar').catch(()=>$('#status').textContent='Offline niet beschikbaar')
