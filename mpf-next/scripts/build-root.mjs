// Build the approved root-route shell without changing any service or deployment.
import {copyFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const source=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const target=resolve(source,'..');
const files=['index.html','style.css','tokens.css','components.css','app.mjs','release.mjs','core.mjs','config.mjs','release.json','app-release.json','manifest.webmanifest','icon-192.png','icon-512.png','official-data.mjs','user-edit.mjs','admin.mjs','ava-admin-connector.mjs','sw.js'];
for(const file of files)copyFileSync(resolve(source,file),resolve(target,file));
