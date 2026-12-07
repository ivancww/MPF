import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {compareVersions} from '../release.mjs';
const base=process.env.MPF_BASE_REF;
if(!base || !/^[a-zA-Z0-9._/-]+$/.test(base))throw Error('Missing or invalid base ref');
execFileSync('git',['rev-parse','--verify',`origin/${base}`]);
const get=spawnSync('git',['show',`origin/${base}:mpf-next/release.json`],{encoding:'utf8'});
const changed=execFileSync('git',['diff','--name-only',`origin/${base}...HEAD`,'--','mpf-next'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
const production=changed.some(p=>!p.startsWith('mpf-next/tests/')&&!p.startsWith('mpf-next/docs/')&&!p.startsWith('mpf-next/scripts/'));
if(get.status!==0){if(production)console.log('Initial independent release: no base manifest');process.exit(0)}
const previous=JSON.parse(get.stdout),current=JSON.parse(fs.readFileSync(new URL('../release.json',import.meta.url)));
if(production&&(compareVersions(current.version,previous.version)!==1||current.releaseId===previous.releaseId||JSON.stringify(current.notes)===JSON.stringify(previous.notes)))throw Error('Production changes require a newer version, release ID and updated notes');
console.log('Release comparison passed');
