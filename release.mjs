const VERSION='1.0.0', KEY='ava-mpf-observed-release', PLATFORM_KEY='ava:mpf:observed-release';
function markObserved(){try{localStorage.setItem(KEY,VERSION);localStorage.setItem(PLATFORM_KEY,VERSION)}catch{}}
export function compareVersions(a,b){if(!/^\d+\.\d+\.\d+$/.test(a)||!/^\d+\.\d+\.\d+$/.test(b))return null;let x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i]?1:-1}return 0}
function showDialog(title,notes,warning,action,callback){const dialog=document.querySelector('#release-dialog');document.querySelector('#release-title').textContent=title;document.querySelector('#release-notes').textContent=notes.join('　');document.querySelector('#release-warning').textContent=warning;let button=document.querySelector('#release-action');button.textContent=action;button.onclick=callback;if(!dialog.open)dialog.showModal()}
export async function checkRelease(){
 let release;try{let r=await fetch('./release.json',{cache:'no-store'});if(!r.ok)return;release=await r.json();if(!release||!Array.isArray(release.notes)||release.notes.some(x=>typeof x!=='string')||compareVersions(release.version,VERSION)===null)return}catch{return}
 const cmp=compareVersions(release.version,VERSION);
 if(cmp>0){showDialog(`必須更新至 v${release.version}`,release.notes,'更新前請先記錄未儲存的資料。', '立即更新',async()=>{try{let r=await navigator.serviceWorker?.getRegistration();if(r){await r.update();r.waiting?.postMessage({type:'SKIP_WAITING'})}}catch{}location.reload()});document.querySelector('#release-dialog').oncancel=e=>e.preventDefault();return}
 if(cmp<0)return;
 try {const old=localStorage.getItem(KEY);if(!old){markObserved();return}if(old===VERSION){markObserved();return}if(compareVersions(VERSION,old)>0){showDialog(`更新通知 v${VERSION}`,release.notes,'','知道了',()=>{markObserved();document.querySelector('#release-dialog').close()})}}catch{}
}
export async function showReleaseHistory(){try{const r=await fetch('./release.json',{cache:'no-store'});const x=await r.json();if(!Array.isArray(x.notes))throw Error();showDialog(`更新紀錄 v${x.version}`,x.notes,'','關閉',()=>document.querySelector('#release-dialog').close())}catch{showDialog('更新紀錄',['暫時無法讀取更新資料。'],'','關閉',()=>document.querySelector('#release-dialog').close())}}
export async function startRelease(){
 if('serviceWorker' in navigator){try{let reg=await navigator.serviceWorker.register('./sw.js');reg.update().catch(()=>{});navigator.serviceWorker.ready.then(r=>r.active?.postMessage({type:'REFRESH_SHELL'})).catch(()=>{})}catch{}}
 checkRelease();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkRelease()});window.addEventListener('online',checkRelease);
}
