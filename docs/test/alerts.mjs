// Calculate the upcoming reminders again after each change. Never rely on
// long-lived timers or deliver an old dose prompt after reopening a page.
export function alertsFor(p,at){
  const events=[]
  if(p.issues.length||p.deviations.length)return events
  const add=(time,id,title)=>{if(time>=at&&time<1440)events.push({time,id,title})}
  for(const r of p.rows)if(r.mode!=='daily'||r.pin){
    const missing=p.required.some(m=>m.pre&&m.link==='pre-'+r.id)
    add(r.time,r.id,missing?'Controleer eerst je eetregistratie voor '+r.name:'Gepland · '+r.name)
  }
  for(const m of p.plans)if(!m.med)add(m.time,m.id,'Je had gepland om nu te eten.')
  for(const [t] of p.ranges)if(t>at)add(t,'eat','Er is weer ruimte om te eten.')
  for(const r of p.required)if((r.actual||r.pre)&&r.options.length&&r.options[0][0]>at)add(r.options[0][0],'meal-'+r.link,'Je verplichte eetmoment begint.')
  return events
}
