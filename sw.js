const V='37',C='sauerteig-v'+V,v=f=>f+'?v='+V;
const F=['./',...['styles.css','i18n.js','extra-breads.js','hanz.js','app.js','voice.js','tour.js','konto.js'].map(v),'manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','badge-96.png','apple-touch-icon.png','datenschutz.html','fonts/zilla-slab-700.woff2','fonts/nunito-sans-400.woff2','fonts/nunito-sans-700.woff2'];
// Jede Datei einzeln speichern: fehlt eine, darf das nicht das ganze Update blockieren
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(f=>c.add(new Request(f,{cache:'reload'})).catch(()=>{})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
const hit=(k,o)=>caches.open(C).then(c=>c.match(k,o)); // nur im Speicher dieser Version suchen, nie in einem alten Rest
const put=(k,r)=>{if(r.status===200){const cp=r.clone();caches.open(C).then(c=>c.put(k,cp)).catch(()=>{})}return r}; // keine Fehlerseiten und keine Teilstücke (Ton) speichern
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(u.origin!==location.origin||q.method!=='GET')return;
// Dateien mit Versionsnummer ändern sich nie: sofort aus dem Speicher
if(u.searchParams.has('v')){e.respondWith(hit(q).then(r=>r||fetch(q).then(x=>put(q,x)).catch(()=>hit(q,{ignoreSearch:true}))));return}
// Seite: Netz zuerst, bei schlechtem Empfang nach 4 Sekunden der gespeicherte Stand. Adresszusätze (Teilen, Erledigt) werden nicht gespeichert.
const start=q.mode==='navigate'&&!/\.html$/.test(u.pathname),key=start?'./':q;
const net=fetch(q).then(r=>put(key,r));net.catch(()=>{});
e.respondWith(Promise.race([net,new Promise((_,no)=>setTimeout(no,4000))]).catch(()=>hit(key,{ignoreSearch:true}).then(r=>r||net)))});
self.addEventListener('notificationclick',e=>{e.notification.close();const done=e.action==='done';
e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{
if(l.length){if(done)l[0].postMessage({type:'done'});return l[0].focus()}
return clients.openWindow(done?'./?done=1':'./')}))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}
e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{
if(l.some(c=>c.visibilityState==='visible'))return; // App offen: sie meldet sich selbst
const ac=d.kind==='end'?[{action:'done',title:(self.navigator.language||'de').startsWith('de')?'Erledigt':'Done'}]:[];
return self.registration.showNotification(d.title||'LilDough',{actions:ac,data:{kind:d.kind||null},body:d.body||'',icon:new URL('icon-192.png',self.registration.scope).href,badge:new URL('badge-96.png',self.registration.scope).href,tag:'step',renotify:true,requireInteraction:true,vibrate:[300,150,300,150,300]})}))});


