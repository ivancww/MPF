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
  const raw=match[1], cells=[...raw.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi)].map(x=>x[1]);
  const id=raw.match(/name=["']sortlist_checkbox["'][^>]*value=["'](\d+)["']/i);
  const scheme=cells[2]?.match(/[?&]schId=(SCH\d+)/i);
  const detail=raw.match(/\bcfid=[\"']\s*(\d+)\s*[\"']/i);
  if(cells.length<18||!id||!scheme||!detail||detail[1]!==id[1])throw Error('Unexpected fund table layout');
  if(seen.has(id[1]))throw Error('Duplicate fund table row');seen.add(id[1]);
  const name=mpfTableText_(cells[3]),schemeName=mpfTableText_(cells[1]);
  if(!name||!schemeName)continue;
  const risk=mpfTableText_(cells[8]);
  records.push({fundId:'MPFA-TABLE-ROW:'+id[1],fundDetailUrl:'https://mfp.mpfa.org.hk/tch/cf_detail.jsp?cf_id='+detail[1],schemeId:scheme[1],scheme:schemeName,name,category:mpfTableText_(cells[5]),inception:mpfTableText_(cells[6]),officialRisk:/^[1-7]$/.test(risk)?risk:null,fer:mpfTableNumber_(cells[9]),annualized:[10,11,12,13].map(i=>mpfTableNumber_(cells[i])),cumulative:[14,15,16,17].map(i=>mpfTableNumber_(cells[i]))});
 }
 if(!records.length)throw Error('No fund table rows');
 return {referenceDate,records};
}

function mpfAppendUniqueRows_(name,headers,rows,keyColumns) {
 const tab=mpfSheet_().getSheetByName(name);if(!tab)throw Error('Missing '+name);
 const existing=tab.getDataRange().getValues();
 if(headers.some((h,i)=>existing[0]?.[i]!==h))throw Error('Unexpected headers: '+name);
 const key=r=>JSON.stringify(keyColumns.map(i=>String(r[i]??'')));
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
 const src=MPF_FUND_TABLE,month=parsed.referenceDate.slice(0,7),status='暫定：基金類別識別待核實';
 const schemes=new Map(),funds=[],returns=[],fees=[],risks=[],links=[];
 for(const f of parsed.records){
  schemes.set(f.schemeId,[f.schemeId,'',f.scheme,'','','https://www.mpfa.org.hk/tch/public_registers/registered_schemes_cf/fudetail.do?schId='+f.schemeId,src,'']);
  const d=f.inception.match(/^(\d{2})-(\d{2})-(\d{4})$/),date=d?d[3]+'-'+d[2]+'-'+d[1]:'';
  funds.push([f.fundId,'',f.schemeId,'',f.name,'',f.category,mpfDate_(date)?date:'','',status,'']);
  const a=f.annualized,c=f.cumulative;
  returns.push([f.fundId,'','',f.schemeId,month,parsed.referenceDate,'','',c[0],a[0],c[1],a[1],c[2],a[2],c[3],a[3],'未核實',src,'']);
  fees.push([f.fundId,'',f.schemeId,'',f.fer,'',src,status,'']);
  risks.push([f.fundId,'',f.schemeId,'',f.officialRisk,'','','','',src,status]);
  links.push([f.fundId,'',f.schemeId,'','','',f.fundDetailUrl,'官方表格基金詳情連結；類別身份待核實','']);
 }
 return {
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
 const price=mpfUpdateOfficialPrices_();
 if(!price.ok)return {ok:false,status:price.status,target};
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  if(props.getProperty('MPF_LAST_COMPLETE_MONTH')===target)return {ok:true,status:'ALREADY_CURRENT',target};
  const counts=mpfImportFundTable_(parsed),dataset=mpfBusinessDataset_();
  if(dataset.referenceDate!==parsed.referenceDate)throw Error('Fund dataset reference mismatch');
  dataset.issues=Array.isArray(dataset.issues)?dataset.issues:[];
  dataset.issues.push(...mpfEnrichFundDetails_(dataset));
  const id='business:'+dataset.referenceDate+':'+mpfDigest_(JSON.stringify(dataset.funds));
  props.setProperty('MPF_BUSINESS_COUNT:'+id,String(dataset.funds.length));
  const snapshotId=mpfSaveBusinessSnapshot_(dataset);
  mpfLogUpdate_(target,'完成','基金資料及原始價格已更新；短期回報待核實',snapshotId);
  props.setProperty('MPF_LAST_COMPLETE_MONTH',target);
  return {ok:true,status:'UPDATED',target,counts,prices:price.inserted,snapshotId};
 } finally {lock.releaseLock();}
}
function mpfDailyUpdate_() {
 try{return mpfRunMonthlyUpdate_();}catch(e){try{mpfLogUpdate_(mpfTarget_(new Date()),'失敗',e.message,'');}catch(_){}throw e;}
}
function mpfRefreshAll() {mpfRequireOwner_();return mpfDailyUpdate_();}
function mpfInstallDailyUpdate() {
 mpfRequireOwner_();const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const triggers=ScriptApp.getProjectTriggers(),ours=triggers.filter(t=>t.getHandlerFunction()==='mpfDailyUpdate_');
  if(!ours.length)ScriptApp.newTrigger('mpfDailyUpdate_').timeBased().everyDays(1).atHour(9).inTimezone('Asia/Hong_Kong').create();
  for(const t of ours.slice(1))ScriptApp.deleteTrigger(t);
  for(const t of triggers.filter(t=>t.getHandlerFunction()==='mpfDailyPriceUpdate_'))ScriptApp.deleteTrigger(t);
 }finally{lock.releaseLock();}
}

// MPFA detail pages identify trustees separately from providers and expose a
// class label, which must not be promoted to a stable fund-class ID.
function mpfParseFundDetail_(html, fund) {
 if(typeof html!=='string')throw Error('Missing fund detail');
 const fields={};let m;const rows=/<tr\b[^>]*class=["'][^"']*\bcf_detail_data\b[^"']*["'][^>]*>([\s\S]*?)<\/tr\s*>/gi;
 while((m=rows.exec(html))) {const cells=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td\s*>/gi)];if(cells.length>=2)fields[mpfTableText_(cells[0][1])]=cells[1][1];}
 const scheme=fields['強積金計劃名稱']||'',name=fields['成分基金名稱']||'',trustee=fields['強積金受託人名稱']||'',klass=fields['基金等級']||'';
 const schemeId=scheme.match(/[?&]schId=(SCH\d+)/i),trusteeId=trustee.match(/[?&]tid=(TRU\d+)/i);
 const norm=s=>mpfTableText_(s).normalize('NFKC');
 if(!schemeId||schemeId[1]!==fund.schemeId||norm(name)!==norm(fund.name))throw Error('Fund detail identity mismatch');
 return {trusteeId:trusteeId?trusteeId[1]:null,trusteeName:norm(trustee)||null,fundClassLabel:norm(klass)||null};
}
function mpfEnrichFundDetails_(dataset) {
 const issues=[],eligible=dataset.funds.filter(f=>/^MPFA-TABLE-ROW:\d+$/.test(f.fundId));
 for(let i=0;i<eligible.length;i+=20){
  const group=eligible.slice(i,i+20),requests=group.map(f=>({url:'https://mfp.mpfa.org.hk/tch/cf_detail.jsp?cf_id='+f.fundId.slice('MPFA-TABLE-ROW:'.length),muteHttpExceptions:true,followRedirects:false}));
  let replies;try{replies=UrlFetchApp.fetchAll(requests)}catch(e){group.forEach(f=>issues.push({fundId:f.fundId,code:'DETAIL_FETCH_FAILED'}));continue;}
  group.forEach((fund,j)=>{try{if(replies[j].getResponseCode()!==200)throw Error('Detail HTTP error');const d=mpfParseFundDetail_(replies[j].getContentText(),fund);fund.trusteeId=d.trusteeId;fund.trusteeName=d.trusteeName;fund.fundClassLabel=d.fundClassLabel;}catch(e){issues.push({fundId:fund.fundId,code:'DETAIL_UNAVAILABLE'});}});
 }
 return issues;
}
