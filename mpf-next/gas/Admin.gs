/* AVA Studio Admin backend. Ordinary official-fund reads remain independent. */
const MPF_ADMIN_APP='mpf', MPF_ADMIN_CONTRACT='ava-admin-session-v1';
const MPF_PRESENTATION_FIELDS=['home.intro','service.note','guide.0','guide.1','guide.2','guide.3','guide.4','journey.0','journey.1','journey.2','journey.3','journey.4','journey.5'];
function mpfAdminPlatform_(payload,operation) {
 const endpoint=String(mpfProperties_().getProperty('AVA_PLATFORM_ADMIN_ENDPOINT')||'');
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint))throw Error('ADMIN_NOT_CONFIGURED');
 const response=UrlFetchApp.fetch(endpoint,{method:'post',contentType:'text/plain;charset=utf-8',payload:JSON.stringify(payload),muteHttpExceptions:true});
 let result;try{result=JSON.parse(response.getContentText());}catch(_){throw Error('ADMIN_RESPONSE_INVALID');}
 const expiry=Date.parse(String(result.expiresAt||''));
 if(response.getResponseCode()<200||response.getResponseCode()>=300||result.success!==true||result.appId!==MPF_ADMIN_APP||result.contract!==MPF_ADMIN_CONTRACT||!Number.isFinite(expiry)||expiry<=Date.now()||(operation&&result.operation!==operation))throw Error('ADMIN_UNAUTHORIZED');
 return result;
}
function mpfAdminVerify_(proof,operation){
 if(typeof proof!=='string'||!proof)throw Error('ADMIN_UNAUTHORIZED');
 return mpfAdminPlatform_({action:'verifyAdminSession',appId:MPF_ADMIN_APP,adminSessionProof:proof,operation},operation);
}
function mpfAdminRead_(){
 const tab=mpfSheet_().getSheetByName('系統設定');if(!tab)throw Error('SETTINGS_UNAVAILABLE');
 const rows=tab.getDataRange().getValues(),out={};
 for(const row of rows.slice(1)){
  const key=String(row[0]||'');if(!key.startsWith('MPF_PRESENTATION:'))continue;
  const field=key.slice('MPF_PRESENTATION:'.length);if(!MPF_PRESENTATION_FIELDS.includes(field))continue;
  if(Object.prototype.hasOwnProperty.call(out,field))throw Error('DUPLICATE_PRESENTATION_FIELD');
  try{const value=JSON.parse(String(row[1]));if(typeof value==='string'&&value.length<=1000)out[field]=value;}catch(_){throw Error('INVALID_PRESENTATION_DATA');}
 }
 return out;
}
function mpfAdminSave_(changes) {
 if(!changes||typeof changes!=='object'||Array.isArray(changes))throw Error('INVALID_PRESENTATION_DATA');
 const entries=Object.entries(changes);
 if(!entries.length||entries.some(([key,val])=>!MPF_PRESENTATION_FIELDS.includes(key)||typeof val!=='string'||val.length>1000))throw Error('INVALID_PRESENTATION_DATA');
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try{
  const tab=mpfSheet_().getSheetByName('系統設定');if(!tab)throw Error('SETTINGS_UNAVAILABLE');
  const rows=tab.getDataRange().getValues();if(rows[0]?.[0]!=='設定項目'||rows[0]?.[1]!=='設定值')throw Error('SETTINGS_SCHEMA_MISMATCH');
  mpfAdminRead_();const updates=[];
  for(const [field,value] of entries){const key='MPF_PRESENTATION:'+field;const matches=[];rows.forEach((r,i)=>{if(i>0&&r[0]===key)matches.push(i+1)});if(matches.length>1)throw Error('DUPLICATE_PRESENTATION_FIELD');updates.push({key,value,row:matches[0]||null});}
  let nextRow=rows.length+1;for(const u of updates)if(!u.row)u.row=nextRow++;
  if(nextRow-1>tab.getMaxRows())tab.insertRowsAfter(tab.getMaxRows(),nextRow-1-tab.getMaxRows());
  const applied=[];
  try{
   for(const u of updates){
    const old=u.row<=rows.length?rows[u.row-1].slice(0,2):null;
    applied.push({row:u.row,old});
    tab.getRange(u.row,1,1,2).setValues([[u.key,JSON.stringify(u.value)]]);
   }
   SpreadsheetApp.flush();const saved=mpfAdminRead_();
   if(entries.some(([key,value])=>saved[key]!==value))throw Error('PRESENTATION_READBACK_FAILED');
   return saved;
  }catch(e){
   let rollbackFailed=false;
   for(const item of applied.reverse())try{if(item.old)tab.getRange(item.row,1,1,2).setValues([[item.old[0]??'',item.old[1]??'']]);else tab.getRange(item.row,1,1,2).clearContent();}catch(_){rollbackFailed=true;}
   SpreadsheetApp.flush();if(rollbackFailed)throw Error('PRESENTATION_ROLLBACK_FAILED');throw e;
  }
 }finally{lock.releaseLock();}
}
function mpfAdminAction_(body){
 if(!body||body.appId!==MPF_ADMIN_APP)throw Error('ADMIN_UNAUTHORIZED');
 if(body.action==='exchangeAdminSession'){
  if(!body.launchTicket||!body.launchNonce||!body.browserProof)throw Error('ADMIN_UNAUTHORIZED');
  const r=mpfAdminPlatform_({action:'exchangeAdminSession',appId:MPF_ADMIN_APP,launchTicket:String(body.launchTicket),launchNonce:String(body.launchNonce),browserProof:String(body.browserProof)});
  if(!r.adminSessionProof)throw Error('ADMIN_UNAUTHORIZED');
  return {success:true,appId:MPF_ADMIN_APP,contract:MPF_ADMIN_CONTRACT,adminSessionProof:r.adminSessionProof,expiresAt:r.expiresAt};
 }
 if(body.action==='getPresentation'){mpfAdminVerify_(body.adminSessionProof,'official-read');return {success:true,presentation:mpfAdminRead_()};}
 if(body.action==='publishPresentation'){mpfAdminVerify_(body.adminSessionProof,'official-write');return {success:true,presentation:mpfAdminSave_(body.changes)};}
 if(body.action==='refreshFundData'){mpfAdminVerify_(body.adminSessionProof,'official-write');return {success:true,result:mpfDailyUpdate_()};}
 throw Error('ACTION_NOT_ALLOWED');
}
