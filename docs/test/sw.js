if(typeof self!=='undefined'){
const prefix='dagritme:'+self.registration.scope+':'
const cache=prefix+'test-2'
const files=['./','index.html','app.mjs','plan.mjs','flow.mjs','transfer.mjs','spec.html','voorbeeld.json','alerts.mjs','style.css','icon.svg','manifest.webmanifest']
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'}))))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
  if(e.request.method==='GET' && e.request.url.startsWith(self.registration.scope))
    e.respondWith(caches.open(cache).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))
})

}
