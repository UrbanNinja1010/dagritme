import {plan,slots,clock,minutes,dateKey,shift} from './plan.mjs'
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
function initial(){
  const meals=['Ontbijt','Lunch','Avondeten'].map((name,i)=>{
    const pref=[480,750,1080][i]
    return {name,id:uid(),med:false,windows:[{id:uid(),start:pref-60,pref,end:pref+60}]}
  })
  return {versions:{[day]:{items:meals,rules:[]}},events:[]}
}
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
function timeline(events){
  const rows=[...events.map(e=>({...e,logged:true})),...result.rows,...result.missed.map(s=>({...s,miss:true,time:s.end}))]
  if(result.error) for(const s of slots(cfg)) if(!rows.some(r=>r.slot===s.id||r.id===s.id)) rows.push({...s,time:s.pref,blocked:true})
  return '<div class="card timeline">'+rows.sort((a,b)=>a.time-b.time).map(r=>{
    const state=r.logged?(r.skip?'Gemist':r.corrected?'Gecorrigeerd':'Geregistreerd'):r.miss?'Venster voorbij · niet geregistreerd':r.blocked?'Geen planning':'Gepland'
    const action=r.logged?'event:'+r.id:'record:'+r.id
    return '<div class="entry"><span class="time">'+(r.blocked||r.miss?'– –':clock(r.time))+'</span>'+dot(r.med,r.logged&&!r.skip)+
      btn(action,'<span class="grow"><b>'+esc(r.name)+'</b><small>'+state+(r.logged?'':' · '+range(r))+'</small></span>','grow plain')+
      (r.logged||r.blocked||r.miss?btn(action,icon('edit'),'plain','Registratie aanpassen'):btn('log:'+r.id,icon('check'),'plain',r.name+' nu registreren'))+'</div>'
  }).join('')+(rows.length?'':'<p>Geen activiteiten op deze dag.</p>')+'</div>'
}
function dashboard(){
  const history=page==='history', events=db.events.filter(e=>e.day===activeDay)
  const next=result.rows[0]
  const meds=cfg.items.some(i=>i.med)
  let html=history?'<h1>Geschiedenis</h1><label>Dag<input type="date" id="day" value="'+viewed+'" max="'+day+'"></label>':
    '<h1>Vandaag</h1><span class="sub">'+title(day)+'</span>'
  if(!history){
    html+='<div class="hero">'+land+'<div class="eyebrow">'+(next?'Eerstvolgende':'Dagoverzicht')+'</div>'+
      (next?'<strong>'+clock(next.time)+'</strong><div class="name">'+esc(next.name)+'</div><small>Venster '+range(next)+'</small>'+btn('log:'+next.id,icon('check')+' '+(next.start>now()?'Registreren':'Nu registreren')):
        '<div class="name">'+(result.error?'Planning gepauzeerd':'Geen openstaande planning')+'</div>'+btn('food','Maaltijden bekijken'))+'</div>'+
      '<div class="actions">'+btn('snack',icon('plus')+' Snack nu')+btn('addlog',icon('history')+' Eerder')+(next?btn('preview',icon('preview')+' Wat als?'):'')+'</div>'
    if(!meds) html+='<div class="card"><h3>Maak je dagritme persoonlijk</h3><p>Pas de voorbeeldmaaltijden aan en voeg je eigen medicatie en afspraken toe.</p>'+btn('pill',icon('plus')+' Medicatie instellen','primary')+'</div>'
  }
  if(result.error) html+=notice(result.error)
  if(result.missed.some(s=>s.med)) html+=notice('Er is een medicatievenster voorbij. Controleer je registraties. Dagritme plant geen inhaaldosis.')
  html+=result.warnings.map(notice).join('')
  return html+'<div class="between section"><h2>'+ (history?title(viewed):'Tijdlijn')+'</h2>'+btn('addlog',icon('plus')+' Registratie','plain')+'</div>'+timeline(events)+
    '<small>Tik op een activiteit om de tijd aan te passen. Een vinkje registreert het huidige tijdstip.</small>'
}
function ruleText(r){
  const name=id=>cfg.items.find(i=>i.id===id)?.name
  const gap=r.value+' min'
  if(r.kind==='between') return r.a===r.b?'Minimaal '+gap+' tussen doses van '+name(r.a):'Minimaal '+gap+' tussen '+name(r.a)+' en '+name(r.b)
  return r.kind==='before'?'Na '+name(r.a)+' minimaal '+gap+' wachten met eten':'Na eten minimaal '+gap+' wachten met '+name(r.a)
}
function settings(){
  const med=page==='pill', items=cfg.items.filter(i=>i.med===med)
  return '<h1>'+(med?'Medicatie':'Maaltijden')+'</h1><p>'+(med?'Voeg per dagelijkse dosis een eigen tijdvenster toe.':'Kies per maaltijd wanneer je het liefst eet en hoeveel ruimte je hebt.')+'</p>'+
    items.map(i=>btn('item:'+i.id,dot(med)+'<span class="grow"><b>'+esc(i.name)+'</b>'+i.windows.map(w=>'<small>'+range(w)+' · voorkeur '+clock(w.pref)+'</small>').join('')+'</span>'+icon('right'),'entry')).join('')+
    btn('item',icon('plus')+(med?'Medicijn toevoegen':'Maaltijd toevoegen'),'primary')+
    (med?'<h2>Tijdregels</h2><p>Regels voor eten gelden ook voor snacks. Stel beide richtingen apart in als dat nodig is.</p>'+
      cfg.rules.map(r=>btn('rule:'+r.id,'<span class="grow">'+esc(ruleText(r))+'</span>'+icon('edit'),'entry')).join('')+
      (items.length?btn('rule',icon('plus')+' Regel toevoegen'):'<small>Voeg eerst een medicijn toe.</small>'):'')+
    '<footer>Wijzigingen gelden vanaf vandaag. Eerdere dagen blijven bewaard.</footer>'
}
function render(){
  if(day!==dateKey()){day=viewed=dateKey();dialog.close()}
  activeDay=page==='history'?viewed:day
  cfg=configAt(activeDay)
  result=plan(cfg,db.events,activeDay,activeDay===day?now():1440)
  $('nav').innerHTML=Object.entries({today:'Vandaag',pill:'Medicatie',food:'Maaltijden',history:'Historie'}).map(([k,t])=>btn(k,icon(k)+t,page===k?'active':'')).join('')
  main.innerHTML=(['today','history'].includes(page)?dashboard():settings())+
    '<footer>Laat alle tijdregels en vensters vóór gebruik controleren door je apotheker. De planning gebruikt alleen ingevoerde gegevens.<br><br>Alleen opgeslagen in deze browser. Bij wissen van sitegegevens gaat je geschiedenis verloren.</footer>'
  if($('#day')) $('#day').onchange=e=>{if(e.target.value&&e.target.value<=day){viewed=e.target.value;render()}}
}
function editItem(id){
  const med=page==='pill', old=cfg.items.find(i=>i.id===id)
  const windowHTML=w=>'<div class="card" data-id="'+(w?.id||uid())+'"><div class="row">'+timeField('start','Vanaf',w?.start)+timeField('pref','Voorkeur',w?.pref)+timeField('end','Tot en met',w?.end)+'</div>'+(med?btn('removeWindow','Venster weghalen','plain'):'')+'</div>'
  show(med?'Medicijn':'Maaltijd','<label>Naam<input name="name" required maxlength="60" value="'+esc(old?.name||'')+'"></label><div id="windows">'+(old?.windows||[null]).map(windowHTML).join('')+'</div><div class="actions">'+(med?btn('more',icon('plus')+' Dosis'):'')+(old?btn('deleteItem','Verwijderen','danger'):'')+'</div>',v=>{
    const name=v.name.trim()
    if(!name||cfg.items.some(i=>i.id!==id&&i.name.toLowerCase()===name.toLowerCase()))return error('Kies een unieke naam.')
    const windows=[...form.querySelectorAll('[data-id]')].map(el=>{
      const [start,pref,end]=[...el.querySelectorAll('input')].map(n=>minutes(n.value))
      return {id:el.dataset.id,start,pref,end}
    })
    if(!windows.length||windows.some(w=>w.start>w.pref||w.pref>w.end))return error('Kies minstens één venster met de voorkeur tussen begin en einde op dezelfde dag.')
    if(slots(cfg).length-(old?.windows.length||0)+windows.length>32)return error('Maximaal 32 geplande activiteiten per dag.')
    configure(c=>{
      const item={id:id||uid(),med,name,windows}
      if(old)c.items[c.items.findIndex(i=>i.id===id)]=item
      else c.items.push(item)
    })
  })
  form.onclick=e=>{
    const a=e.target.closest('button')?.dataset.act
    if(a==='more') $('#windows').insertAdjacentHTML('beforeend',windowHTML())
    if(a==='removeWindow')e.target.closest('.card').remove()
    if(a==='deleteItem'&&confirm('Ook gekoppelde regels verwijderen? Registraties blijven staan.')) configure(c=>{
      c.items=c.items.filter(i=>i.id!==id)
      c.rules=c.rules.filter(r=>r.a!==id&&r.b!==id)
    })
  }
}
function editRule(id){
  const old=cfg.rules.find(r=>r.id===id)
  const meds=selected=>cfg.items.filter(i=>i.med).map(i=>option(i.id,i.name,selected)).join('')
  show('Tijdregel','<label>Medicijn<select name="a">'+meds(old?.a)+'</select></label><label>Afspraak<select name="kind">'+
    Object.entries({before:'Na medicijn wachten met eten',after:'Na eten wachten met medicijn',between:'Tussen twee innames'}).map(([k,t])=>option(k,t,old?.kind)).join('')+'</select></label>'+
    '<label id="other">Tweede medicijn<select name="b">'+meds(old?.b)+'</select><small>Kies hetzelfde medicijn voor opeenvolgende doses.</small></label>'+
    '<label>Minimale afstand in minuten<input name="value" type="number" min="1" max="1440" required value="'+(old?.value||'')+'"></label><p>Een uur is 60 minuten. Een eetregel bepaalt alleen de wachttijd in de gekozen richting. De volgorde leg je vast met tijdvensters.</p>'+
    (old?btn('deleteRule','Verwijderen','danger'):''),v=>{
      const r={...v,id:id||uid(),value:Number(v.value),b:v.kind==='between'?v.b:null}
      configure(c=>{c.rules=c.rules.filter(x=>x.id!==id);c.rules.push(r)})
    })
  const select=form.elements.kind
  select.onchange=()=>$('#other').hidden=select.value!=='between'
  select.onchange()
  form.onclick=e=>{if(e.target.dataset.act==='deleteRule'&&confirm('Regel verwijderen?'))configure(c=>c.rules=c.rules.filter(r=>r.id!==id))}
}
const snack={name:'Snack',item:'snack',med:false}
function record(s,time,old=null,skip=false){
  if(!skip&&activeDay===day&&time>now())return error('Dit tijdstip ligt in de toekomst.')
  const event={id:old?.id||uid(),day:activeDay,slot:old?old.slot:s.id,item:s.item,med:s.med,name:s.name,time,skip,corrected:!!old}
  update(copy=>{
    if(old)copy.events=copy.events.filter(e=>e.id!==old.id)
    copy.events.push(event)
  },event.name+' · '+(skip?'Gemist':clock(time)))
}
function editLog(id,existing=false){
  const old=existing?db.events.find(e=>e.id===id):null
  const choices=[snack,{...snack,name:'Extra maaltijd',item:'extra',id:'extra'},...slots(cfg).filter(s=>!db.events.some(e=>e.day===activeDay&&e.slot===s.id))]
  const s=old||choices.find(i=>i.id===id)
  const fields=s?'<p>'+esc(s.name)+(s.start!=null?' · '+range(s):'')+'</p>':'<label>Activiteit<select name="slot">'+choices.map(i=>option(i.id||'snack',i.name+(i.start!=null?' · '+range(i):''))).join('')+'</select></label>'
  show(old?'Registratie corrigeren':'Registreren',fields+title(activeDay)+timeField('time','Werkelijk tijdstip',old?.time??(activeDay===day?now():null))+
    (old?btn('deleteLog','Registratie verwijderen','danger'):s?.id&&s.end<(activeDay===day?now():1440)?btn('skip','Als gemist markeren'):''),
    v=>record(s||choices.find(i=>i.id===v.slot)||snack,minutes(v.time),old))
  form.onclick=e=>{
    if(e.target.dataset.act==='deleteLog'&&confirm('Registratie verwijderen en opnieuw plannen?')) update(c=>c.events=c.events.filter(i=>i.id!==id),'Registratie verwijderd')
    if(e.target.dataset.act==='skip')record(s,s.end,null,true)
  }
}
function preview(){
  const rows=result.rows
  show('Wat als…','<p>Bekijk het effect op vandaag. Je planning blijft ongewijzigd.</p><label>Activiteit<select name="slot">'+rows.map(s=>option(s.id,s.name+' · '+clock(s.time))).join('')+'</select></label>'+timeField('time','Ander tijdstip',rows[0].time)+'<div id="impact"></div>')
  const {slot,time}=form.elements
  slot.onchange=()=>{time.value=clock(rows.find(s=>s.id===slot.value).time);compare()}
  function compare(){
    if(!time.value)return
    const test=plan(cfg,db.events,day,now(),{[slot.value]:minutes(time.value)})
    $('#impact').innerHTML=test.error?notice(test.error):test.rows.map(s=>{
      const previous=rows.find(i=>i.id===s.id).time
      return '<div class="entry"><span class="grow">'+esc(s.name)+'</span>'+(s.time===previous?clock(previous):'<b>'+clock(previous)+' → '+clock(s.time)+'</b>')+'</div>'
    }).join('')
  }
  time.oninput=compare
  compare()
}
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]')
  if(!button)return
  const [a,id]=button.dataset.act.split(':')
  if(a==='close')return dialog.close()
  if(['today','food','pill','history'].includes(a)){
    page=a;viewed=day;render();window.scrollTo(0,0);return
  }
  if(dialog.open)return
  form.onclick=null
  if(a==='item')editItem(id)
  if(a==='rule')editRule(id)
  if(a==='addlog'||a==='record')editLog(id)
  if(a==='event')editLog(id,true)
  if(a==='preview')preview()
  if(a==='snack')record(snack,now())
  if(a==='log'){
    const s=slots(cfg).find(i=>i.id===id)
    if(!s)return
    const check=plan(cfg,db.events,day,now(),{[s.id]:now()})
    if(check.error){
      editLog(id)
      error(check.error+' Registreer alleen wat al gebeurd is.')
      return
    }
    record(s,now())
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
