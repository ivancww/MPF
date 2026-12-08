/* Adapter for the existing business worksheets. No additional workbook or staging tabs.
 * Official long-term fields are retained independently of unresolved price fields.
 */
function mpfBusinessRows_(name) {
 const tab=mpfSheet_().getSheetByName(name); if(!tab)throw Error('Missing sheet: '+name);
 const rows=tab.getDataRange().getValues();return rows.slice(1).filter(r=>r.some(v=>v!==''&&v!=null));
}
function mpfBusinessNumber_(value) {if(value===''||value==null||typeof value==='boolean')return null;const n=Number(String(value).replace(/%$/,''));return Number.isFinite(n)?n:null;}
function mpfBusinessDataset_() {
 const schemes=new Map(mpfBusinessRows_('強積金計劃').map(r=>[String(r[0]),r]));
 const providers=new Map(mpfBusinessRows_('供應商').map(r=>[String(r[0]),r]));
 const returns=mpfBusinessRows_('基金回報'), dates=returns.map(r=>String(r[5]||'')).filter(mpfDate_).sort();
 const referenceDate=dates.at(-1);if(!referenceDate)throw Error('No dated official returns');
 const indexed=(name)=>new Map(mpfBusinessRows_(name).map(r=>[JSON.stringify([String(r[0]),String(r[2]||''),String(r[1]||'')]),r]));
 const fees=indexed('基金費用'),risks=indexed('基金風險'),links=indexed('官方網站');
 const ret=new Map(returns.filter(r=>String(r[5])===referenceDate).map(r=>[JSON.stringify([String(r[0]),String(r[3]||''),String(r[1]||'')]),r]));
 const seen=new Set(),funds=[],issues=[];
 for(const r of mpfBusinessRows_('基金資料')){
  const fundId=String(r[0]||''),schemeId=String(r[2]||''),fundClassId=String(r[1]||'');const key=JSON.stringify([fundId,schemeId,fundClassId]);
  if(!fundId||!schemeId||!r[4]||seen.has(key)){issues.push({fundId,code:'INVALID_OR_DUPLICATE_IDENTITY'});continue;}seen.add(key);
  const s=schemes.get(schemeId),pid=String(r[3]||s?.[1]||''),p=providers.get(pid),rr=ret.get(key),fee=fees.get(key),risk=risks.get(key),link=links.get(key);
  // Unknown provider remains an explicit group; never infer provider from a similar name.
  const providerId=pid||'unresolved:'+schemeId;
  const officialRisk=String(risk?.[4]||'');
  const f={fundId,fundClassId,schemeId,scheme:String(s?.[2]||schemeId),providerId,provider:String(p?.[1]||'供應商待配對'),name:String(r[4]),category:String(r[6]||'未分類'),referenceDate,inceptionDate:mpfDate_(String(r[7]))?String(r[7]):null,currency:r[8]||null,fer:mpfBusinessNumber_(fee?.[4]),ferReferenceDate:null,officialRisk,simplifiedRisk:['保守','中性','進取'].includes(risk?.[6])?risk[6]:null,riskReferenceDate:mpfDate_(String(risk?.[7]))?String(risk[7]):null,isAia:!!p&&/友邦|\bAIA\b/i.test(String(p[1])+' '+String(p[2])),fundUrl:link?.[4]&&mpfHttps_(link[4])?link[4]:(link?.[6]&&mpfMpfaUrl_(link[6])?link[6]:null),sourceUrl:rr?.[17]&&mpfMpfaUrl_(rr[17])?rr[17]:'https://mfp.mpfa.org.hk/tch/mpp_list.jsp',shortTermVerified:false,shortTerm:{'1m':null,'3m':null},returns:{annualized:{},cumulative:{}},fieldStatus:{provider:pid&&p?'available':'unresolved',shortTerm:'unverified',link:(link?.[4]&&mpfHttps_(link[4]))||(link?.[6]&&mpfMpfaUrl_(link[6]))?'available':'unavailable'}};
  for(const [period,c,a] of [['1',8,9],['5',10,11],['10',12,13],['inception',14,15]]){f.returns.cumulative[period]=mpfBusinessNumber_(rr?.[c]);f.returns.annualized[period]=mpfBusinessNumber_(rr?.[a]);}
  if(f.fer!=null&&(f.fer<0||f.fer>=100))f.fer=null;
  funds.push(f);
 }
 if(!funds.length)throw Error('No usable fund identities');
 return {referenceDate,expectedFundCount:funds.length,expectedProviderCount:new Set(funds.map(f=>f.providerId)).size,funds,issues};
}
// Append-only per-fund snapshots use the existing 歷史數據 schema. Active pointer
// moves only after full readback, so failed writes retain the previous snapshot.
function mpfSaveBusinessSnapshot_(dataset) {
 const props=mpfProperties_(),text=JSON.stringify(dataset.funds),hash=mpfDigest_(text),id='business:'+dataset.referenceDate+':'+hash;
 const tab=mpfSheet_().getSheetByName('歷史數據');if(!tab)throw Error('Missing 歷史數據');
 const prior=tab.getDataRange().getValues().slice(1).filter(r=>r[0]===id);
 const rows=dataset.funds.map(f=>[id,dataset.referenceDate.slice(0,7),'1',JSON.stringify([f.providerId,f.schemeId,f.fundId,f.fundClassId]),'x'+JSON.stringify(f),f.fer,JSON.stringify({officialRisk:f.officialRisk,simplifiedRisk:f.simplifiedRisk}),f.sourceUrl,'官方欄位；缺失欄位獨立標示',hash,new Date()]);
 // A retry can finish a truncated prefix, but must never hide corruption or
 // activate a partial snapshot. Rows from any unrelated snapshot are untouched.
 if(prior.length>rows.length || prior.some((r,i)=>r[9]!==hash || r[4]!==rows[i][4] || r[3]!==rows[i][3]))throw Error('Conflicting partial snapshot');
 const remaining=rows.slice(prior.length);
 if(remaining.length){const start=tab.getLastRow()+1,needed=start+remaining.length-1;
  if(needed>tab.getMaxRows())tab.insertRowsAfter(tab.getMaxRows(),needed-tab.getMaxRows());
  tab.getRange(start,1,remaining.length,11).setValues(remaining);SpreadsheetApp.flush();}
 const read=mpfReadBusinessSnapshot_(id);if(JSON.stringify(read.funds)!==JSON.stringify(dataset.funds))throw Error('Business snapshot readback mismatch');
 const current=props.getProperty('MPF_BUSINESS_SNAPSHOT')||'';
 if(current!==id){props.setProperty('MPF_PREVIOUS_BUSINESS_SNAPSHOT',current);props.setProperty('MPF_BUSINESS_SNAPSHOT',id);}return id;
}
function mpfReadBusinessSnapshot_(id) {
 if(!id)throw Error('No business snapshot');const rows=mpfBusinessRows_('歷史數據').filter(r=>r[0]===id);if(!rows.length)throw Error('Snapshot missing');
 const funds=rows.map(r=>{if(typeof r[4]!=='string'||!r[4].startsWith('x'))throw Error('Invalid snapshot payload');return JSON.parse(r[4].slice(1));});
 if(rows.some(r=>r[9]!==rows[0][9])||mpfDigest_(JSON.stringify(funds))!==rows[0][9])throw Error('Snapshot digest mismatch');
 const keys=funds.map(mpfKey_);if(new Set(keys).size!==keys.length)throw Error('Duplicate snapshot identity');
 const d={referenceDate:funds[0].referenceDate,expectedFundCount:funds.length,expectedProviderCount:new Set(funds.map(f=>f.providerId)).size,funds,issues:[]};
 // The full dataset digest includes issues, so also verify each row's stored
 // manifest count to reject a truncated append before activating it.
 const count=mpfProperties_().getProperty('MPF_BUSINESS_COUNT:'+id);if(count&&Number(count)!==funds.length)throw Error('Incomplete business snapshot');return d;
}
function mpfRefreshBusinessData() {
 mpfRequireOwner_();
 const lock=LockService.getScriptLock();lock.waitLock(30000);try{const d=mpfBusinessDataset_();const id='business:'+d.referenceDate+':'+mpfDigest_(JSON.stringify(d.funds));mpfProperties_().setProperty('MPF_BUSINESS_COUNT:'+id,String(d.funds.length));return {ok:true,snapshotId:mpfSaveBusinessSnapshot_(d),issues:d.issues};}finally{lock.releaseLock();}
}
function mpfRollbackBusinessSnapshot(id) {mpfRequireOwner_();const lock=LockService.getScriptLock();lock.waitLock(30000);try{const d=mpfReadBusinessSnapshot_(id);if(!mpfDate_(d.referenceDate))throw Error('Invalid snapshot date');mpfProperties_().setProperty('MPF_BUSINESS_SNAPSHOT',id);return {ok:true};}finally{lock.releaseLock();}}
