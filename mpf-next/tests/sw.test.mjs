import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
function worker(){let entries=new Map(), listeners={}, offline=false,failName='';class Cache{constructor(){this.entries=new Map()}async put(k,v){if(failName&&String(k.url||k).includes(failName))throw Error('cache failure');this.entries.set(String(k.url||k),v.clone())}async match(k){return this.entries.get(String(k.url||k))?.clone()}};
 const cacheStorage={async open(n){if(!entries.has(n))entries.set(n,new Cache());return entries.get(n)},async delete(n){return entries.delete(n)}};
 const self={registration:{scope:'https://example.test/mpf/'},addEventListener:(name,fn)=>listeners[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 const net=async req=>{if(offline)throw Error('offline');let name=String(req.url||req);return new Response(name.endsWith('/release.json')?JSON.stringify({version:'1.0.0',notes:['preview']}):`contents ${name}`)};
 const ctx=vm.createContext({self,caches:cacheStorage,fetch:net,Request,Response,URL,crypto:webcrypto,Uint8Array,Promise,Error,Array});vm.runInContext(source,ctx);return {ctx,entries,listeners,setOffline:v=>offline=v,setFail:v=>failName=v};}
test('shell is published atomically and available offline',async()=>{let w=worker();let name=await w.ctx.refreshShell();assert.match(name,/^ava-mpf-shell-/);w.setOffline(true);let result;w.listeners.fetch({request:new Request('https://example.test/mpf/index.html'),respondWith:p=>{result=p}});assert.match(await (await result).text(),/contents/)});
test('failed shell refresh retains previous complete cache',async()=>{let w=worker();let name=await w.ctx.refreshShell();w.setOffline(true);await assert.rejects(w.ctx.refreshShell());assert.ok(w.entries.has(name));let c=await w.entries.get('ava-mpf-control').match('https://example.test/mpf/__current_shell__');assert.equal(await c.text(),name)});
