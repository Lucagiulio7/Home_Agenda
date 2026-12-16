const PREFIX='agenda-casa-'+encodeURIComponent(self.registration.scope)+'-';
const CACHE=PREFIX+'v24';
const ASSETS=['./','./index.html','./style.css','./mobile.css','./app.js','./style.css?v=24','./mobile.css?v=24','./app.js?v=24','./family.js','./family.js?v=24','./core.js','./core.js?v=24','./icons.js','./icons.js?v=24','./activities.js','./activities.js?v=24','./google.js','./google.js?v=24','./app-icon.svg','./icon-192.png','./icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data?.type==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!ASSETS.some(p=>new URL(p,self.registration.scope).href===u.href))return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok)caches.open(CACHE).then(c=>c.put(e.request,r.clone()));return r;}).catch(()=>caches.match(e.request)));});
