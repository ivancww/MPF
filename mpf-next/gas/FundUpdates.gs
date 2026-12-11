/* Official table parsing. Row keys reflect source table IDs, not asserted fund-class IDs. */
function mpfTableText_(html) {
 return String(html).replace(/<[^>]*>/g,' ').replace(/&(?:#(\d+)|#x([0-9a-f]+)|amp|lt|gt|quot|nbsp);/gi,(m,d,h)=>{
  if(d||h){const n=parseInt(d||h,d?10:16);return n<=0x10ffff?String.fromCodePoint(n):'';}
  return {'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&nbsp;':' '}[m.toLowerCase()]||m;
 }).replace(/\s+/g,' ').trim();
}
function mpfTableNumber_(s) {
 s=mpfTableText_(s).replace(/,/g,'');if(!s||/^(?:n\.a\.|n\/a|—|-)$/i.test(s))return null;
 if(!/^-?\d+(?:\.\d+)?$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)?n:null;
}
function mpfParseFundTable_(html) {
 if(typeof html!=='string')throw Error('Missing fund table');
 const date=html.match(/最新資料截至\s*(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/);
 if(!date)throw Error('Fund table reference date missing');
 const referenceDate=date[1]+'-'+date[2].padStart(2,'0')+'-'+date[3].padStart(2,'0');
 if(!mpfDate_(referenceDate))throw Error('Invalid fund table date');
 const rowPattern=/<tr\b[^>]*class=["'][^"']*\bwr\b[^"']*["'][^>]*>([\s\S]*?)<\/tr\s*>/gi;
 const records=[],seen=new Set();let match;
 while((match=rowPattern.exec(html))) {
  const raw=match[1].replace(/<!--[\s\S]*?-->/g,''), cells=[...raw.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi)].map(x=>x[1]);
  const id=raw.match(/name=["']sortlist_checkbox["'][^>]*value=["'](\d+)["']/i);
  const scheme=cells[2]?.match(/[?&]schId=(SCH\d+)/i);
  const detail=raw.match(/\bcfid=[\"']\s*(\d+)\s*[\"']/i);
  if(cells.length<18||!id||!scheme)throw Error('Unexpected fund table layout');
  if(seen.has(id[1]))throw Error('Duplicate fund table row');seen.add(id[1]);
  const name=mpfTableText_(cells[3]),schemeName=mpfTableText_(cells[1]);
  if(!name||!schemeName)continue;
  const risk=mpfTableText_(cells[8]), trustee=mpfTableText_(cells[4]);
  const trusteeName=mpfTableText_(cells[4]?.match(/\btitle\s*=\s*["']([^"']+)["']/i)?.[1]||trustee);
  const trusteeId=trusteeName?'MPFA-TRUSTEE:'+mpfDigest_(trusteeName.normalize('NFKC')).slice(0,24):'';
  records.push({fundId:'MPFA-TABLE-ROW:'+id[1],fundDetailUrl:detail&&detail[1]===id[1]?'https://mfp.mpfa.org.hk/tch/cf_detail.jsp?cf_id='+detail[1]:null,schemeId:scheme[1],scheme:schemeName,trusteeId,trustee,trusteeName,name,category:mpfTableText_(cells[5]),inception:mpfTableText_(cells[6]),officialRisk:/^[1-7]$/.test(risk)?risk:null,fer:mpfTableNumber_(cells[9]),annualized:[10,11,12,13].map(i=>mpfTableNumber_(cells[i])),cumulative:[14,15,16,17].map(i=>mpfTableNumber_(cells[i]))});
 }
 if(!records.length)throw Error('No fund table rows');
 return {referenceDate,records};
}

function mpfAppendUniqueRows_(name,headers,rows,keyColumns) {
 const tab=mpfSheet_().getSheetByName(name);if(!tab)throw Error('Missing '+name);
 const existing=tab.getDataRange().getValues();
 if(headers.some((h,i)=>existing[0]?.[i]!==h))throw Error('Unexpected headers: '+name);
 const key=r=>JSON.stringify(keyColumns.map(i=>mpfSheetDate_(r[i])));
 const seen=new Set(existing.slice(1).map(key));const append=[];
 for(const row of rows){const k=key(row);if(!seen.has(k)){seen.add(k);append.push(row.map(mpfPriceCell_));}}
 if(!append.length)return 0;
 const start=tab.getLastRow()+1,needed=start+append.length-1;
 if(needed>tab.getMaxRows())tab.insertRowsAfter(tab.getMaxRows(),needed-tab.getMaxRows());
 tab.getRange(start,1,append.length,headers.length).setValues(append);SpreadsheetApp.flush();
 const read=tab.getRange(start,1,append.length,headers.length).getValues();
 if(read.length!==append.length||read.some((r,i)=>String(r[0])!==String(append[i][0])))throw Error('Readback failed: '+name);
 return append.length;
}
function mpfImportFundTable_(parsed) {
 const src=MPF_FUND_TABLE,month=parsed.referenceDate.slice(0,7),status='官方資料';
 const providers=new Map(),schemes=new Map(),funds=[],returns=[],fees=[],risks=[],links=[];
 for(const f of parsed.records){
  if(f.trusteeId)providers.set(f.trusteeId,[f.trusteeId,f.trustee||f.trusteeName,'','','積金局受託人',src,'']);
  schemes.set(f.schemeId,[f.schemeId,f.trusteeId||schemes.get(f.schemeId)?.[1]||'',f.scheme,'','','https://www.mpfa.org.hk/tch/public_registers/registered_schemes_cf/fudetail.do?schId='+f.schemeId,src,'']);
  const d=f.inception.match(/^(\d{2})-(\d{2})-(\d{4})$/),date=d?d[3]+'-'+d[2]+'-'+d[1]:'';
  funds.push([f.fundId,'',f.schemeId,f.trusteeId||'',f.name,'',f.category,mpfDate_(date)?date:'','',status,'']);
  const a=f.annualized,c=f.cumulative;
  returns.push([f.fundId,'',f.trusteeId||'',f.schemeId,month,parsed.referenceDate,'','',c[0],a[0],c[1],a[1],c[2],a[2],c[3],a[3],'未提供',src,'']);
  fees.push([f.fundId,'',f.schemeId,f.trusteeId||'',f.fer,'',src,status,'']);
  risks.push([f.fundId,'',f.schemeId,f.trusteeId||'',f.officialRisk,'','','','',src,status]);
  if(f.fundDetailUrl)links.push([f.fundId,'',f.schemeId,f.trusteeId||'','','',f.fundDetailUrl,'官方資料','']);
 }
 return {
  providers:mpfAppendUniqueRows_('供應商',['供應商ID','供應商中文名稱','供應商英文名稱','官方網站','狀態','資料來源','更新日期'],[...providers.values()],[0]),
  schemes:mpfAppendUniqueRows_('強積金計劃',['計劃ID','供應商ID','計劃中文名稱','計劃英文名稱','計劃狀態','官方網站','資料來源','更新日期'],[...schemes.values()],[0]),
  funds:mpfAppendUniqueRows_('基金資料',['基金ID','基金類別ID','計劃ID','供應商ID','基金中文名稱','基金英文名稱','基金類別','成立日期','基金貨幣','基金狀態','更新日期'],funds,[0,1,2]),
  returns:mpfAppendUniqueRows_('基金回報',['基金ID','基金類別ID','供應商ID','計劃ID','資料月份','資料截止日期','1個月累積回報','3個月累積回報','1年累積回報','1年年率化回報','5年累積回報','5年年率化回報','10年累積回報','10年年率化回報','成立至今累積回報','成立至今年率化回報','短期回報核實狀態','官方資料來源','核實日期'],returns,[0,1,3,5]),
  fees:mpfAppendUniqueRows_('基金費用',['基金ID','基金類別ID','計劃ID','供應商ID','每年基金開支比率FER','費用參考期間','官方資料來源','核實狀態','更新日期'],fees,[0,1,2,4]),
  risks:mpfAppendUniqueRows_('基金風險',['基金ID','基金類別ID','計劃ID','供應商ID','官方風險級別','官方風險指標','簡化風險分類','風險參考日期','分類規則版本','官方資料來源','核實狀態'],risks,[0,1,2,4]),
  links:mpfAppendUniqueRows_('官方網站',['基金ID','基金類別ID','計劃ID','供應商ID','基金專屬官方網站','基金資料便覽','積金局資料連結','網址核實狀態','最後核實日期'],links,[0,1,2,6])
 };
}

function mpfLogUpdate_(target,status,details,version) {
 const tab=mpfSheet_().getSheetByName('更新記錄');if(!tab)throw Error('Missing 更新記錄');
 tab.appendRow([Utilities.getUuid(),target,new Date(),new Date(),status,'','','','','',String(details||'').slice(0,1000),'',version||'',MPF_FUND_TABLE,'']);
}
function mpfRunMonthlyUpdate_() {
 const target=mpfTarget_(new Date()),props=mpfProperties_();
 if(props.getProperty('MPF_LAST_COMPLETE_MONTH')===target)return {ok:true,status:'ALREADY_CURRENT',target};
 const parsed=mpfParseFundTable_(mpfFetchOfficialText_(MPF_FUND_TABLE));
 if(parsed.referenceDate.slice(0,7)!==target)return {ok:false,status:'PENDING_FUND_TABLE',target,available:parsed.referenceDate};
 // Price ingestion retains existing data on errors and retries idempotently.
 let price;try{price=mpfUpdateOfficialPrices_();}catch(e){price={ok:false,status:'PRICE_RETRY',error:String(e.message||e)};}
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  if(props.getProperty('MPF_LAST_COMPLETE_MONTH')===target)return {ok:true,status:'ALREADY_CURRENT',target};
  // If a multi-sheet update is interrupted, the public reader keeps serving
  // the last snapshot until a later retry completes.
  props.setProperty('MPF_UPDATE_TARGET_MONTH',target);
  props.setProperty('MPF_UPDATE_IN_PROGRESS','1');
  const counts=mpfImportFundTable_(parsed),dataset=mpfBusinessDataset_();
  if(dataset.referenceDate!==parsed.referenceDate)throw Error('Fund dataset reference mismatch');
  const id='business:'+dataset.referenceDate+':'+mpfDigest_(JSON.stringify(dataset.funds));
  props.setProperty('MPF_BUSINESS_COUNT:'+id,String(dataset.funds.length));
  const snapshotId=mpfSaveBusinessSnapshot_(dataset);
  props.setProperty('MPF_UPDATE_IN_PROGRESS','');
  props.setProperty('MPF_ROLLBACK_ACTIVE','');
  if(price.ok){
   mpfLogUpdate_(target,'完成','基金資料及原始價格已更新',snapshotId);
   props.setProperty('MPF_LAST_COMPLETE_MONTH',target);
   return {ok:true,status:'UPDATED',target,counts,prices:price.inserted,snapshotId};
  }
  mpfLogUpdate_(target,'待更新','基金資料已更新；價格稍後重試：'+(price.error||price.status),snapshotId);
  return {ok:false,status:'PRICE_PENDING',target,counts,snapshotId};
 } finally {lock.releaseLock();}
}
// A short lock protects a lease for the whole operation; the actual sheet
// operations have their own locks. A stale lease expires after a failed run.
function mpfDailyUpdate_() {
 const lock=LockService.getScriptLock(),props=mpfProperties_();
 const token=Utilities.getUuid(),now=Date.now();lock.waitLock(30000);
 try {
  const expiry=Number(props.getProperty('MPF_UPDATE_LEASE_UNTIL')||0);
  if(expiry>now)return {ok:false,status:'ALREADY_RUNNING'};
  props.setProperty('MPF_UPDATE_LEASE_TOKEN',token);
  props.setProperty('MPF_UPDATE_LEASE_UNTIL',String(now+15*60*1000));
 } finally {lock.releaseLock();}
 try {return mpfRunMonthlyUpdate_();}
 catch(e){try{mpfLogUpdate_(mpfTarget_(new Date()),'失敗',e.message,'');}catch(_){}throw e;}
 finally {
  lock.waitLock(30000);
  try{if(props.getProperty('MPF_UPDATE_LEASE_TOKEN')===token){props.setProperty('MPF_UPDATE_LEASE_TOKEN','');props.setProperty('MPF_UPDATE_LEASE_UNTIL','');}}
  finally{lock.releaseLock();}
 }
}
// Legacy installable time trigger entry point. Manual invocations retain the
// existing write authorization; a trigger must belong to this project.
function mpfRunAll(e) {
 const uid=String(e?.triggerUid||'');
 if(uid){
  const known=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='mpfRunAll'&&String(t.getUniqueId())===uid);
  if(!known)throw Error('UNKNOWN_TRIGGER');
 }else mpfRequireOwner_();
 return mpfDailyUpdate_();
}
function mpfRefreshAll() {mpfRequireOwner_();return mpfDailyUpdate_();}
function mpfInstallDailyUpdate() {
 mpfRequireOwner_();const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const existing=ScriptApp.getProjectTriggers().filter(t=>['mpfRunAll','mpfDailyUpdate_','mpfDailyPriceUpdate_'].includes(t.getHandlerFunction()));
  if(existing.length)return {ok:true,status:existing.some(t=>['mpfRunAll','mpfDailyUpdate_'].includes(t.getHandlerFunction()))?'EXISTING':'PRICE_ONLY',count:existing.length,handlers:existing.map(t=>t.getHandlerFunction())};
  ScriptApp.newTrigger('mpfRunAll').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Hong_Kong').create();
  return {ok:true,status:'CREATED',count:1,handlers:['mpfRunAll']};
 }finally{lock.releaseLock();}
}

// Compatible editor setup entry point: run the existing update once, then
// preserve an existing schedule or create one only when no handler exists.
function mpfSetupAndRun() {
 mpfRequireOwner_();
 let result,error;
 try{result=mpfDailyUpdate_();}catch(e){error=e;}
 const trigger=mpfInstallDailyUpdate();
 if(error)throw error;
 return {ok:result.ok===true,status:result.status,update:result,trigger};
}
