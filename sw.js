const PREFIX='agenda-casa-'+encodeURIComponent(self.registration.scope)+'-';
const CACHE=PREFIX+'v19';
const ASSETS=['./','./index.html','./style.css','./mobile.css','./app.js','./style.css?v=19','./mobile.css?v=19','./app.js?v=19','./family.js','./family.js?v=19','./core.js','./icons.js','./google.js','./google.js?v=19','./app-icon.svg','./icon-192.png','./icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!ASSETS.some(p=>new URL(p,self.registration.scope).href===u.href))return;e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok)caches.open(CACHE).then(c=>c.put(e.request,r.clone()));return r;}).catch(()=>caches.match(e.request)));});
