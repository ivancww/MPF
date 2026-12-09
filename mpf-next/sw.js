/* Cache only this App's own shell. A complete newly downloaded shell gets a
   content-addressed cache and becomes current only after all assets are saved. */
const PREFIX='ava-mpf-shell-', CONTROL='ava-mpf-control';
const FILES=['./','./index.html','./style.css','./tokens.css','./components.css','./app.mjs','./release.mjs','./core.mjs','./config.mjs','./release.json','./manifest.webmanifest','./icon-192.png','./icon-512.png','./official-data.mjs','./user-edit.mjs','./admin.mjs','./ava-admin-connector.mjs'];
let refreshing;
async function refreshShell(){
 if(refreshing)return refreshing;
 refreshing=(async()=>{
  const requests=FILES.map(f=>new Request(new URL(f,self.registration.scope),{cache:'no-store'}));
  const responses=await Promise.all(requests.map(r=>fetch(r)));if(responses.some(r=>!r.ok))throw Error('Incomplete shell');
  const manifest=await responses[9].clone().json();if(!/^\d+\.\d+\.\d+$/.test(manifest.version)||!Array.isArray(manifest.notes))throw Error('Invalid release manifest');
  const bodies=await Promise.all(responses.map(async r=>new Uint8Array(await r.clone().arrayBuffer())));
  let length=bodies.reduce((n,x)=>n+x.length,0),joined=new Uint8Array(length),offset=0;bodies.forEach(x=>{joined.set(x,offset);offset+=x.length});
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',joined))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const name=PREFIX+hash,control=await caches.open(CONTROL),active=await control.match(new URL('./__current_shell__',self.registration.scope));
  if(active && await active.text()===name)return name;
  const cache=await caches.open(name);
  try{for(let i=0;i<requests.length;i++)await cache.put(requests[i],responses[i])}catch(e){await caches.delete(name);throw e}
  await control.put(new URL('./__current_shell__',self.registration.scope),new Response(name));return name;
 })().finally(()=>{refreshing=null});return refreshing;
}
self.addEventListener('install',event=>event.waitUntil(refreshShell().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{if(event.data?.type==='REFRESH_SHELL')event.waitUntil(refreshShell().then(()=>event.ports[0]?.postMessage({ok:true})).catch(()=>event.ports[0]?.postMessage({ok:false})));if(event.data?.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url),scope=new URL(self.registration.scope);
 if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 event.respondWith((async()=>{try{let response=await fetch(event.request);if(!response.ok)throw Error('Network response failed');return response}catch(e){let ctl=await caches.open(CONTROL),ref=await ctl.match(new URL('./__current_shell__',self.registration.scope));if(!ref)throw e;let cache=await caches.open(await ref.text());let key=event.request.mode==='navigate'?new URL('./index.html',self.registration.scope).href:event.request;let found=await cache.match(key,{ignoreSearch:true});if(found)return found;throw e}})());
});
