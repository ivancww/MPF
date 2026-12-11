import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const files=['index.html','style.css','tokens.css','components.css','app.mjs','release.mjs','core.mjs','config.mjs','release.json','app-release.json','manifest.webmanifest','icon-192.png','icon-512.png','official-data.mjs','user-edit.mjs','admin.mjs','ava-admin-connector.mjs','sw.js'];
test('root production shell matches internal source and exposes Platform metadata',()=>{
 for(const name of files)assert.deepEqual(readFileSync(new URL('../../'+name,import.meta.url)),readFileSync(new URL('../'+name,import.meta.url)),name);
 const release=JSON.parse(readFileSync(new URL('../../app-release.json',import.meta.url)));
 assert.equal(release.appId,'mpf');assert.equal(release.releaseId,'mpf@'+release.version);assert.equal(release.version,'1.0.1');assert.equal(release.published,true);
 const manifest=JSON.parse(readFileSync(new URL('../../manifest.webmanifest',import.meta.url)));assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');
});
