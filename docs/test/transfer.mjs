import {clock,minutes} from './plan.mjs'
import {delay,hasWindows} from './flow.mjs'
const check=(ok,message)=>{if(!ok)throw new Error(message)}
function fields(o,keys,path){
  check(o&&typeof o==='object'&&!Array.isArray(o),path+' moet een object zijn.')
  for(const k of Object.keys(o))check(keys.includes(k),path+' · onbekend veld '+k)
  for(const k of keys)check(Object.hasOwn(o,k),path+' · ontbrekend veld '+k)
}
function integer(n,min,max,path){
  check(Number.isInteger(n)&&n>=min&&n<=max,path+' moet een geheel getal van '+min+' t/m '+max+' zijn.')
  return n
}
export function encode(cfg){
  const meds=cfg.items.filter(i=>i.med)
  const ids=new Map(meds.map((i,k)=>[i.id,'m'+(k+1)]))
  return {versie:1,medicijnen:meds.map(i=>({
    id:ids.get(i.id),naam:i.name,
    schema:hasWindows(i)?{type:'vensters',tijden:i.windows.map(w=>({van:clock(w.start),voorkeur:clock(w.pref),tot:clock(w.end)}))}:
      i.mode==='daily'?{type:'dag',aantal:i.count}:{type:'interval',minuten:i.every},
    tussenDoses:delay(cfg.rules,i.id,'between'),naEten:delay(cfg.rules,i.id,'after'),innemenBinnen:i.takeWithin||0,
    naInname:delay(cfg.rules,i.id,'before'),etenBinnen:i.eatWithin||0
  })),afstanden:cfg.rules.filter(r=>r.kind==='between'&&r.a!==r.b).map(r=>({a:ids.get(r.a),b:ids.get(r.b),minuten:r.value}))}
}
export function decode(text,previous={items:[]}){
  check(typeof text==='string'&&text.length<=262144,'Maximaal 256 KiB.')
  let data
  try{data=JSON.parse(text)}catch{throw new Error('Ongeldige JSON. Plak alleen het JSON-object, zonder opmaak.')}
  fields(data,['versie','medicijnen','afstanden'],'Bestand')
  check(data.versie===1,'Alleen versie 1 wordt ondersteund.')
  check(Array.isArray(data.medicijnen)&&data.medicijnen.length>=1&&data.medicijnen.length<=64,'Gebruik 1 t/m 64 medicijnen.')
  check(Array.isArray(data.afstanden)&&data.afstanden.length<=2016,'Ongeldige lijst met afstanden.')
  const names=new Set(),ids=new Map(),pairs=new Set(),rules=[],uid=()=>crypto.randomUUID()
  const rule=(a,kind,value,b=null)=>{if(value)rules.push({id:uid(),a,b,kind,value})}
  const items=data.medicijnen.map((m,k)=>{
    const p='Medicijn '+(k+1)
    if(m&&typeof m==='object'&&!Object.hasOwn(m,'innemenBinnen'))m.innemenBinnen=0
    fields(m,['id','naam','schema','tussenDoses','naEten','innemenBinnen','naInname','etenBinnen'],p)
    check(typeof m.id==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(m.id)&&!ids.has(m.id),p+' · ongeldige of dubbele id.')
    check(typeof m.naam==='string'&&m.naam.trim()===m.naam&&m.naam.length>0&&m.naam.length<=60&&!names.has(m.naam.toLowerCase()),p+' · kies een unieke naam van 1 t/m 60 tekens.')
    names.add(m.naam.toLowerCase())
    const old=previous.items.find(i=>i.med&&i.name.toLowerCase()===m.naam.toLowerCase())
    const id=old?.id||uid()
    ids.set(m.id,id)
    for(const key of ['tussenDoses','naEten','innemenBinnen','naInname','etenBinnen'])integer(m[key],0,1440,p+' · '+key)
    check(!m.innemenBinnen||m.naEten<=m.innemenBinnen,p+' · minimale wachttijd na eten langer dan maximum.')
    check(!m.etenBinnen||m.naInname<=m.etenBinnen,p+' · wachttijd langer dan de eettermijn.')
    const i={id,name:m.naam,med:true,windows:[],takeWithin:m.innemenBinnen,eatWithin:m.etenBinnen}
    const s=m.schema
    if(s?.type==='dag'){
      fields(s,['type','aantal'],p)
      i.mode='daily';i.count=integer(s.aantal,1,24,p+' · aantal')
    }else if(s?.type==='interval'){
      fields(s,['type','minuten'],p)
      i.mode='interval';i.every=integer(s.minuten,1,1440,p+' · interval')
      check(!m.tussenDoses,p+' · gebruik bij een vast interval tussenDoses 0.')
    }else{
      check(s?.type==='vensters',p+' · onbekend schema.')
      fields(s,['type','tijden'],p)
      check(Array.isArray(s.tijden)&&s.tijden.length>0&&s.tijden.length<=64,p+' · gebruik 1 t/m 64 vensters.')
      i.mode='windows'
      i.windows=s.tijden.map((w,j)=>{
        fields(w,['van','voorkeur','tot'],p)
        const [start,pref,end]=[w.van,w.voorkeur,w.tot].map(t=>{
          check(typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t),p+' · gebruik HH:MM.')
          return minutes(t)
        })
        check(start<=pref&&pref<=end,p+' · voorkeur buiten het venster.')
        return {id:old?.windows?.[j]?.id||uid(),start,pref,end}
      })
    }
    rule(id,'before',m.naInname);rule(id,'after',m.naEten);rule(id,'between',m.tussenDoses,id)
    return i
  })
  for(const r of data.afstanden){
    fields(r,['a','b','minuten'],'Afstand')
    check(ids.has(r.a)&&ids.has(r.b)&&r.a!==r.b,'Afstand vereist twee verschillende bekende id’s.')
    const pair=[r.a,r.b].sort().join(':')
    check(!pairs.has(pair),'Dubbele afstand voor '+pair)
    pairs.add(pair)
    rule(ids.get(r.a),'between',integer(r.minuten,1,1440,'Afstand'),ids.get(r.b))
  }
  return {items,rules}
}
