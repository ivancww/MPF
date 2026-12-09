/* AVA MPF independent backend: common helpers. */
function mpfProperties_() { return PropertiesService.getScriptProperties(); }
function mpfSheet_() { const id=mpfProperties_().getProperty('MPF_SHEET_ID'); if(!id) throw Error('MPF_SHEET_ID is not configured'); return SpreadsheetApp.openById(id); }
function mpfJson_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function mpfDigest_(text) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8).map(x=>(x<0?x+256:x).toString(16).padStart(2,'0')).join(''); }
function mpfMonth_(date) { return Utilities.formatDate(date,'Asia/Hong_Kong','yyyy-MM'); }
function mpfTarget_(date) { let parts=mpfMonth_(date).split('-').map(Number); parts[1]--;if(!parts[1]){parts[0]--;parts[1]=12}return parts[0]+'-'+String(parts[1]).padStart(2,'0'); }
function mpfDate_(s) { if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;let d=new Date(s+'T00:00:00Z');return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===s; }
function mpfHttps_(u) { return typeof u==='string' && /^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(u) && !/[\s<>"'\\]/.test(u); }
function mpfMpfaUrl_(u) { return mpfHttps_(u) && /^https:\/\/(?:[a-z0-9-]+\.)*mpfa\.org\.hk(?=\/|$|[?#])/i.test(u); }
function mpfKey_(f) { return JSON.stringify([f.providerId,f.schemeId,f.fundId,f.fundClassId||'']); }
// Privileged editor/administration actions are restricted to the existing
// spreadsheet owner. Ordinary public-source reads do not call this function.
function mpfRequireOwner_() {
 const id=mpfProperties_().getProperty('MPF_SHEET_ID');
 if(!id)throw Error('MPF_SHEET_ID is not configured');
 const actual=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
 const owner=DriveApp.getFileById(id).getOwner();
 const expected=String(owner?.getEmail()||'').trim().toLowerCase();
 if(!expected||!actual||expected!==actual)throw Error('PRIVATE_AUTH_REQUIRED');
}
function doGet(e) {
 let body;try { body=mpfPublicFundDataset(); } catch(e) { body={ok:false,code:'DATA_UNAVAILABLE'}; }
 const callback=String(e?.parameter?.callback||'');
 if(!callback)return mpfJson_(body);
 if(!/^[A-Za-z_$][\w$]{0,63}$/.test(callback))return mpfJson_({ok:false,code:'INVALID_CALLBACK'});
 return ContentService.createTextOutput(callback+'('+JSON.stringify(body)+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
}

// Only the app-bound AVA Platform contract can reach privileged operations.
function doPost(e) {
 try{const raw=String(e?.postData?.contents||'');if(raw.length>16000)throw Error('REQUEST_TOO_LARGE');return mpfJson_(mpfAdminAction_(JSON.parse(raw)));}
 catch(_){return mpfJson_({success:false,error:'ADMIN_REQUEST_REJECTED'});}
}
