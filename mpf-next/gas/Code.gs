/* AVA MPF: independent Apps Script backend, MANUAL REVIEW ONLY.
 * No HTTP write endpoint. Editor actions run with the script owner's authority.
 * Do not deploy before licensing, source, identity and authorization review.
 */
const MPF_TABS = { stage:'待核實資料', coverage:'獨立核對名冊', snapshots:'歷史數據', log:'更新記錄' };
const MPF_CHUNK = 30000;

function mpfProperties_() { return PropertiesService.getScriptProperties(); }
function mpfSheet_() { const id=mpfProperties_().getProperty('MPF_SHEET_ID'); if(!id) throw Error('MPF_SHEET_ID is not configured'); return SpreadsheetApp.openById(id); }
function mpfTab_(name) { const tab=mpfSheet_().getSheetByName(name); if(!tab) throw Error('Missing sheet: '+name); return tab; }
function mpfJson_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function mpfDigest_(text) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8).map(x=>(x<0?x+256:x).toString(16).padStart(2,'0')).join(''); }
function mpfMonth_(date) { return Utilities.formatDate(date,'Asia/Hong_Kong','yyyy-MM'); }
function mpfTarget_(date) { let parts=mpfMonth_(date).split('-').map(Number); parts[1]--;if(!parts[1]){parts[0]--;parts[1]=12}return parts[0]+'-'+String(parts[1]).padStart(2,'0'); }
function mpfText_(x) { return typeof x==='string' && x.trim().length>0; }
function mpfDate_(s) { if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;let d=new Date(s+'T00:00:00Z');return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===s; }
function mpfHttps_(u) { return typeof u==='string' && /^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(u) && !/[\s<>"'\\]/.test(u); }
function mpfMpfaUrl_(u) { return mpfHttps_(u) && /^https:\/\/(?:[a-z0-9-]+\.)*mpfa\.org\.hk(?=\/|$|[?#])/i.test(u); }
function mpfKey_(f) { return JSON.stringify([f.providerId,f.schemeId,f.fundId,f.fundClassId||'']); }
function mpfValidate_(d,registry,now) {
  const errors=[];const add=x=>{if(errors.indexOf(x)<0)errors.push(x)};
  if(!d||!registry||!Array.isArray(d.funds)||!Array.isArray(registry.keys)) return ['Missing dataset or independent registry'];
  if(!mpfDate_(d.referenceDate) || d.referenceDate.slice(0,7)>mpfTarget_(now)) add('Invalid or future reference date');
  else {const x=new Date(d.referenceDate+'T00:00:00Z'),n=new Date(x);n.setUTCDate(n.getUTCDate()+1);if(n.getUTCMonth()===x.getUTCMonth()) add('Reference date is not a calendar month end');}
  if(registry.referenceDate!==d.referenceDate||!mpfText_(registry.checkedBy)||!mpfDate_(registry.checkedOn)||!mpfMpfaUrl_(registry.sourceUrl)) add('Missing independent registry evidence');
  if(!mpfText_(d.reviewedBy)||!mpfDate_(d.reviewedOn)||!mpfMpfaUrl_(d.sourceUrl)) add('Missing dataset review evidence');
  if(!d.funds.length||!registry.keys.length) add('Empty coverage');
  if(d.reviewedBy===registry.checkedBy)add('Dataset and coverage require independent reviewers');
  if(!Array.isArray(registry.aiaProviderIds)||!registry.aiaProviderIds.length) add('AIA provider IDs not reviewed');
  if(!registry.riskMapping || !mpfText_(registry.riskMappingReviewedBy) || !mpfDate_(registry.riskMappingReviewedOn)) add('Risk mapping not reviewed');
  const keys=new Set(), expected=new Set();
  registry.keys.forEach(k=>{if(typeof k!=='string'||expected.has(k))add('Duplicate or invalid registry key');expected.add(k)});
  d.funds.forEach(f=>{
    const key=mpfKey_(f);if(keys.has(key))add('Duplicate fund identity');keys.add(key);
    if(!['providerId','provider','schemeId','scheme','fundId','name','category'].every(k=>mpfText_(f[k]))) add('Missing fund identity');
    if(f.referenceDate!==d.referenceDate) add('Mixed return dates');
    // Until price-source reconciliation is implemented, never publish asserted short returns.
    if(f.shortTermVerified===true || (f.shortTerm && (f.shortTerm['1m']!=null || f.shortTerm['3m']!=null)))add('Short-term return evidence is not integrated');
    if(typeof f.isAia!=='boolean'||!Array.isArray(registry.aiaProviderIds)||f.isAia!==registry.aiaProviderIds.includes(f.providerId))add('AIA provider identity mismatch');
    if(!mpfMpfaUrl_(f.sourceUrl)||(f.fundUrl!=null&&!mpfHttps_(f.fundUrl))) add('Fund source or individual link invalid');
    if(f.inceptionDate!=null&&!mpfDate_(f.inceptionDate))add('Invalid inception date');
    if(f.fer!=null&&(!Number.isFinite(f.fer)||f.fer<0||f.fer>=100))add('Invalid FER');
    if(f.ferReferenceDate!=null&&!mpfDate_(f.ferReferenceDate))add('Invalid FER reference date');
    if(f.riskReferenceDate!=null&&!mpfDate_(f.riskReferenceDate))add('Invalid risk reference date');
    if(f.simplifiedRisk!=null&&['保守','中性','進取'].indexOf(f.simplifiedRisk)<0)add('Invalid simplified risk');
    if(f.simplifiedRisk!=null&&(!mpfText_(f.officialRisk)||!registry.riskMapping||registry.riskMapping[f.officialRisk]!==f.simplifiedRisk))add('Unverified risk mapping');
    ['annualized','cumulative'].forEach(t=>['1','5','10','inception'].forEach(p=>{let v=f.returns&&f.returns[t]&&f.returns[t][p];if(v!==null&&(!Number.isFinite(v)||v < -100))add('Missing or invalid return field')}));
  });
  if(keys.size!==expected.size||[...keys].some(k=>!expected.has(k)))add('Dataset does not match independent registry');
  if(Array.isArray(registry.aiaProviderIds)&&registry.aiaProviderIds.some(id=>!d.funds.some(f=>f.providerId===id)))add('AIA provider IDs not found in coverage');
  return errors;
}
function mpfLog_(status,detail) { mpfTab_(MPF_TABS.log).appendRow([new Date(),status,String(detail).slice(0,4000)]); }
function mpfReadJsonCell_(name) {let tab=mpfTab_(name),n=tab.getLastRow()-1;if(n<1)throw Error('Missing JSON in '+name);let cells=tab.getRange(2,1,n,1).getValues().map(r=>String(r[0]));if(cells.some(x=>x.charAt(0)!=='x'))throw Error('Each JSON chunk must start with x');let text=cells.map(x=>x.slice(1)).join('');if(!text)throw Error('Missing JSON in '+name);return JSON.parse(text);}
function mpfReadSnapshot_(id) {
  if(!id)throw Error('No approved snapshot');const rows=mpfTab_(MPF_TABS.snapshots).getDataRange().getValues().slice(1).filter(r=>r[0]===id);
  if(!rows.length)throw Error('Snapshot not found');rows.sort((a,b)=>a[2]-b[2]);
  const expected=Number(rows[0][3]);if(rows.length!==expected||rows.some((r,i)=>r[2]!==i||r[3]!==expected||r[1]!==rows[0][1]||r[4]!==rows[0][4]))throw Error('Incomplete snapshot');
  if(rows.some(r=>typeof r[5]!=='string'||r[5].charAt(0)!=='x'))throw Error('Invalid snapshot chunk');const text=rows.map(r=>r[5].slice(1)).join('');if(mpfDigest_(text)!==rows[0][4])throw Error('Snapshot hash mismatch');return JSON.parse(text);
}
/* Owner pastes independently reviewed JSON into the two sheets and executes this from the editor.
   Registry evidence and human checks are mandatory, not a substitute for source or legal review. */
function mpfPublishManualSnapshot() {
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try {
    const props=mpfProperties_();if(props.getProperty('ENABLE_VERIFIED_PUBLICATION')!=='YES')throw Error('Publication is disabled');
    const dataset=mpfReadJsonCell_(MPF_TABS.stage),registry=mpfReadJsonCell_(MPF_TABS.coverage),errors=mpfValidate_(dataset,registry,new Date());
    if(errors.length)throw Error(errors.join('; '));
    const active=props.getProperty('MPF_ACTIVE_SNAPSHOT');if(active && mpfReadSnapshot_(active).referenceDate>dataset.referenceDate)throw Error('Use explicit rollback for older data');
    const text=JSON.stringify(dataset),hash=mpfDigest_(text),id=dataset.referenceDate+'-'+hash,tab=mpfTab_(MPF_TABS.snapshots);
    const old=tab.getDataRange().getValues().slice(1);if(old.some(row=>row[0]===id))throw Error('Snapshot already exists');
    let chunks=[];for(let i=0;i<text.length;){let end=Math.min(i+MPF_CHUNK,text.length);if(end<text.length&&/[\uD800-\uDBFF]/.test(text.charAt(end-1)))end--;chunks.push(text.slice(i,end));i=end;}
    tab.getRange(tab.getLastRow()+1,1,chunks.length,6).setValues(chunks.map((x,i)=>[id,dataset.referenceDate,i,chunks.length,hash,'x'+x]));SpreadsheetApp.flush();
    const read=mpfReadSnapshot_(id);if(mpfDigest_(JSON.stringify(read))!==hash)throw Error('Snapshot readback failed');
    props.setProperty('MPF_ACTIVE_SNAPSHOT',id);mpfLog_('PUBLISHED',id);return id;
  } catch(e) { try{mpfLog_('FAILED',e.message)}catch(_){} throw e; } finally {lock.releaseLock();}
}
function mpfRollbackSnapshot(id) {const lock=LockService.getScriptLock();lock.waitLock(30000);try{const d=mpfReadSnapshot_(id);if(!mpfDate_(d.referenceDate)||d.referenceDate.slice(0,7)>mpfTarget_(new Date()))throw Error('Invalid snapshot date');mpfProperties_().setProperty('MPF_ACTIVE_SNAPSHOT',id);mpfLog_('ROLLBACK',id)}finally{lock.releaseLock()}}
function mpfDailyCheck() { try{let d=mpfReadSnapshot_(mpfProperties_().getProperty('MPF_ACTIVE_SNAPSHOT'));mpfLog_(d.referenceDate.slice(0,7)===mpfTarget_(new Date())?'CURRENT':'PENDING','Source automated retrieval not verified; manual review required')}catch(e){try{mpfLog_('PENDING',e.message)}catch(_){}} }
function mpfInstallDailyCheck() {let existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='mpfDailyCheck');if(!existing.length)ScriptApp.newTrigger('mpfDailyCheck').timeBased().everyDays(1).create();if(existing.length>1)throw Error('Duplicate triggers exist; inspect before removal');}
function doGet() {try {const props=mpfProperties_();if(props.getProperty('ENABLE_VERIFIED_PUBLICATION')!=='YES') return mpfJson_({ok:false,code:'PUBLICATION_DISABLED'});let d=mpfReadSnapshot_(props.getProperty('MPF_ACTIVE_SNAPSHOT'));delete d.reviewedBy;return mpfJson_({ok:true,targetMonth:mpfTarget_(new Date()),pending:d.referenceDate.slice(0,7)!==mpfTarget_(new Date()),dataset:d});}catch(e){return mpfJson_({ok:false,code:'NO_VERIFIED_DATA'})}}
/* Run once from the Apps Script editor against a NEW independent spreadsheet.
   Never point MPF_SHEET_ID at an existing AVA App's data source. */
function mpfInitializeTabs() {
 const book=mpfSheet_();const definitions={
  '待核實資料':['分段 JSON（每段以 x 開首）'],
  '獨立核對名冊':['分段 JSON（每段以 x 開首）'],
  '歷史數據':['snapshot_id','reference_date','chunk_index','chunk_count','sha256','prefixed_json_chunk'],
  '更新記錄':['時間','狀態','詳情'],
  '供應商':['provider_id','供應商','來源','核對日期'],
  '基金資料':['provider_id','scheme_id','fund_id','fund_class_id','名稱','類別','成立日期'],
  '每月基金回報':['snapshot_id','scheme_id','fund_id','fund_class_id','回報日期','期數','回報類型','回報'],
  '基金費用及風險':['scheme_id','fund_id','fund_class_id','FER','FER資料日期','官方風險級別','風險資料日期'],
  '官方基金連結':['scheme_id','fund_id','fund_class_id','個別基金網址','積金局資料網址'],
  '系統設定':['設定名稱','說明']
 };
 Object.keys(definitions).forEach(name=>{let tab=book.getSheetByName(name);if(!tab){tab=book.insertSheet(name);tab.getRange(1,1,1,definitions[name].length).setValues([definitions[name]]);tab.setFrozenRows(1)}});
}
