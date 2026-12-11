import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('visible preview version, same-origin manifest and release code agree',()=>{
 let manifest=JSON.parse(read('release.json'));
 assert.match(manifest.version,/^\d+\.\d+\.\d+$/);assert.match(manifest.publishedAt,/^\d{4}-\d{2}-\d{2}$/);assert.ok(manifest.releaseId&&manifest.notes.length&&manifest.notes.every(x=>typeof x==='string'&&x.trim()));
 assert.ok(read('index.html').includes('v'+manifest.version));assert.ok(read('release.mjs').includes(`VERSION='${manifest.version}'`));
 let sw=read('sw.js');for(let path of ['release.json','manifest.webmanifest','index.html','app.mjs','core.mjs','release.mjs','config.mjs','icon-192.png','icon-512.png'])assert.ok(sw.includes(`'./${path}'`));
});
test('customer pages do not offer a development JSON import',()=>{
 assert.doesNotMatch(read('app.mjs'),/開發測試：匯入本機 JSON|type="file"|#import-status/);
});
