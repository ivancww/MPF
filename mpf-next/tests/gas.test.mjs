import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import crypto from 'node:crypto';
const code=fs.readFileSync(new URL('../gas/Code.gs',import.meta.url),'utf8');
function fixture(){
 let values=new Map([['MPF_SHEET_ID','x']]), tabs={};
 class Sheet{constructor(rows=[['header']]){this.rows=rows}getLastRow(){return this.rows.length}getDataRange(){return {getValues:()=>this.rows.map(r=>r.slice())}}getRange(row,col,numRows,numCols){return {setValues:data=>{for(let i=0;i<numRows;i++)this.rows[row-1+i]=data[i].slice()},getValues:()=>this.rows.slice(row-1,row-1+numRows).map(r=>[r[col-1]??''])}}appendRow(r){this.rows.push(r)}}
 for(const name of ['待核實資料','獨立核對名冊','系統快照分段','系統執行日誌'])tabs[name]=new Sheet();
 const props={getProperty:k=>values.get(k),setProperty:(k,v)=>values.set(k,v)};
 const ctx=vm.createContext({console,Set,Date,JSON,Number,String,Error,PropertiesService:{getScriptProperties:()=>props},SpreadsheetApp:{openById:()=>({getSheetByName:n=>tabs[n]}),flush(){}},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(alg,s)=>[...crypto.createHash(alg).update(s).digest()],formatDate:d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit'}).format(d)},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({text:t,setMimeType(){return this}})}});
 vm.runInContext(code,ctx);
 const date='2026-10-31';let f={providerId:'p1',provider:'測試公司',schemeId:'s1',scheme:'測試計劃',fundId:'f1',name:'測試基金',category:'測試',sourceUrl:'https://mfp.mpfa.org.hk/fund',fundUrl:'https://example.test/fund',referenceDate:date,fer:1,isAia:true,officialRisk:'1',simplifiedRisk:'保守',returns:{annualized:{1:-2,5:null,10:null,inception:5},cumulative:{1:-2,5:null,10:null,inception:10}}};
 let d={referenceDate:date,reviewedBy:'reviewer',reviewedOn:'2026-11-30',sourceUrl:'https://mfp.mpfa.org.hk/list',funds:[f]},registry={referenceDate:date,checkedBy:'checker',checkedOn:'2026-11-30',sourceUrl:'https://mfp.mpfa.org.hk/list',aiaProviderIds:['p1'],riskMapping:{1:'保守'},riskMappingReviewedBy:'reviewer',riskMappingReviewedOn:'2026-11-30',keys:[JSON.stringify(['p1','s1','f1',''])]};
 function stage(){tabs['待核實資料'].rows=[['JSON'],['x'+JSON.stringify(d)]];tabs['獨立核對名冊'].rows=[['JSON'],['x'+JSON.stringify(registry)]]}
 return {ctx,d,registry,props,tabs,stage};
}
test('publication is disabled until explicitly enabled',()=>{let x=fixture();x.stage();assert.throws(()=>x.ctx.mpfPublishManualSnapshot(),/disabled/);assert.equal(JSON.parse(x.ctx.doGet().text).code,'PRIVATE_AUTH_REQUIRED')});
test('reviewed manual snapshots are read back, duplicate rejected and corrupted data fails closed',()=>{let x=fixture();x.stage();x.props.setProperty('MPFA_COMMERCIAL_PERMISSION','CONFIRMED');x.props.setProperty('ENABLE_VERIFIED_PUBLICATION','YES');let id=x.ctx.mpfPublishManualSnapshot();assert.equal(x.props.getProperty('MPF_ACTIVE_SNAPSHOT'),id);assert.equal(x.ctx.mpfReadSnapshot_(id).funds[0].name,'測試基金');assert.throws(()=>x.ctx.mpfPublishManualSnapshot(),/already exists/);x.tabs['系統快照分段'].rows[1][5]+='x';assert.throws(()=>x.ctx.mpfReadSnapshot_(id),/hash mismatch/)});
test('independent fund coverage, reviewed mapping, and return dates are enforced',()=>{let x=fixture();let errs=x.ctx.mpfValidate_(x.d,x.registry,new Date('2026-12-07T00:00:00Z'));assert.deepEqual([...errs],[]);x.registry.keys.push('["other"]');assert.ok(x.ctx.mpfValidate_(x.d,x.registry,new Date('2026-12-07T00:00:00Z')).includes('Dataset does not match independent registry'));x.d.funds[0].referenceDate='2026-09-30';assert.ok(x.ctx.mpfValidate_(x.d,x.registry,new Date('2026-12-07T00:00:00Z')).includes('Mixed return dates'));x.d.funds[0].simplifiedRisk='進取';assert.ok(x.ctx.mpfValidate_(x.d,x.registry,new Date('2026-12-07T00:00:00Z')).includes('Unverified risk mapping'))});
test('failed validation preserves last verified snapshot and rollback restores prior snapshot',()=>{let x=fixture();x.props.setProperty('MPFA_COMMERCIAL_PERMISSION','CONFIRMED');x.props.setProperty('ENABLE_VERIFIED_PUBLICATION','YES');x.stage();let first=x.ctx.mpfPublishManualSnapshot();x.d.funds[0].referenceDate='wrong';x.stage();assert.throws(()=>x.ctx.mpfPublishManualSnapshot(),/Mixed return dates/);assert.equal(x.props.getProperty('MPF_ACTIVE_SNAPSHOT'),first);x.d.funds[0].referenceDate=x.d.referenceDate;x.d.funds[0].fer=1.5;x.stage();let second=x.ctx.mpfPublishManualSnapshot();assert.notEqual(first,second);x.ctx.mpfRollbackSnapshot(first);assert.equal(x.ctx.mpfReadSnapshot_(first).funds[0].fer,1)});
test('daily check reports pending without overwriting snapshot',()=>{let x=fixture();x.props.setProperty('MPFA_COMMERCIAL_PERMISSION','CONFIRMED');x.props.setProperty('ENABLE_VERIFIED_PUBLICATION','YES');x.stage();let id=x.ctx.mpfPublishManualSnapshot();x.ctx.mpfDailyCheck();assert.equal(x.props.getProperty('MPF_ACTIVE_SNAPSHOT'),id);assert.equal(x.tabs['系統執行日誌'].rows.at(-1)[1],'PENDING')});
test('failed staging and invalid source cannot replace published data',()=>{let x=fixture();x.props.setProperty('MPFA_COMMERCIAL_PERMISSION','CONFIRMED');x.props.setProperty('ENABLE_VERIFIED_PUBLICATION','YES');x.stage();let id=x.ctx.mpfPublishManualSnapshot();x.d.funds[0].sourceUrl='javascript:alert(1)';x.stage();assert.throws(()=>x.ctx.mpfPublishManualSnapshot(),/source or individual link invalid/);assert.equal(x.props.getProperty('MPF_ACTIVE_SNAPSHOT'),id)});

test('publication rejects short returns before price reconciliation exists',()=>{let x=fixture();x.d.funds[0].shortTermVerified=true;x.d.funds[0].shortTerm={'1m':5};assert.ok(x.ctx.mpfValidate_(x.d,x.registry,new Date('2026-12-07T00:00:00Z')).includes('Short-term return evidence is not integrated'))});

test('status-only trigger cannot be installed as automatic retrieval',()=>{let x=fixture();assert.throws(()=>x.ctx.mpfInstallDailyCheck(),/status-only trigger disabled/)});

test('GET does not disclose data even when publication flag is set',()=>{let x=fixture();x.stage();x.props.setProperty('ENABLE_VERIFIED_PUBLICATION','YES');x.ctx.mpfPublishManualSnapshot();assert.deepEqual(JSON.parse(x.ctx.doGet().text),{ok:false,code:'PRIVATE_AUTH_REQUIRED'})});

test('official price discovery deduplicates and orders links and rejects other hosts',()=>{
 let x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);
 let path='/en/-/media/files/information-centre/fund-information/monthly-fund-price/consolidated_list_for_';
 let html=`<a href="${path}oct_26_read_only.xls">x</a><a href="${path}oct_26_read_only.xls">x</a><a href="https://www.mpfa.org.hk${path}nov_25_read_only.xls">x</a><a href="https://evil.test${path}nov_26_read_only.xls">x</a>`;
 let files=x.ctx.mpfDiscoverPriceFiles_(html);assert.equal(files.length,2);assert.equal(files[0].month,'2026-10');assert.equal(files[1].month,'2025-11');
 assert.throws(()=>x.ctx.mpfDiscoverPriceFiles_(null),/Missing/);
});

test('private snapshot RPC requires the configured active owner before reading',()=>{
 const x=fixture();let email='';x.ctx.Session={getActiveUser:()=>({getEmail:()=>email})};
 vm.runInContext(fs.readFileSync(new URL('../gas/PrivateRead.gs',import.meta.url),'utf8'),x.ctx);
 let calls=0;x.ctx.mpfReadSnapshot_=()=>{calls++;return {referenceDate:'2026-10-31',funds:[]}};
 assert.throws(()=>x.ctx.mpfPrivateSnapshot(),/PRIVATE_AUTH_REQUIRED/);assert.equal(calls,0);
 x.props.setProperty('MPF_OWNER_EMAIL','owner@example.test');email='other@example.test';
 assert.throws(()=>x.ctx.mpfPrivateSnapshot(),/PRIVATE_AUTH_REQUIRED/);assert.equal(calls,0);
 email='OWNER@example.test';x.props.setProperty('MPF_ACTIVE_SNAPSHOT','approved');
 assert.equal(x.ctx.mpfPrivateSnapshot().ok,true);assert.equal(calls,1);
});

test('official XLS conversion uses Drive v3 and removes only its temporary file',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);
 const url='https://www.mpfa.org.hk/en/-/media/files/information-centre/fund-information/monthly-fund-price/consolidated_list_for_oct_26_read_only.xls';
 x.ctx.mpfFetchOfficialText_=()=>`<a href="${url}">file</a>`;
 let removed=[],bytes=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];
 const blob={getBytes:()=>bytes,setContentType:()=>blob};
 x.ctx.UrlFetchApp={fetch:()=>({getResponseCode:()=>200,getBlob:()=>blob})};
 x.ctx.Drive={Files:{create:(meta,b,opts)=>{assert.equal(meta.mimeType,'application/vnd.google-apps.spreadsheet');assert.equal(opts.fields,'id');return {id:'temporary'}},remove:id=>removed.push(id)}};
 let values=Array.from({length:8},()=>['','','','','']);values[0][0]='Monthly Unit Prices of MPF Constituent Funds (October 2026)';
 x.ctx.SpreadsheetApp.openById=()=>({getSheets:()=>[{getLastRow:()=>8,getLastColumn:()=>5,getRange:()=>({getValues:()=>values})}]});
 assert.equal(x.ctx.mpfConvertOfficialPriceFile_(url).length,8);assert.deepEqual(removed,['temporary']);
 assert.throws(()=>x.ctx.mpfConvertOfficialPriceFile_('https://evil.test/file.xls'),/not in official index/);
 values[0][0]='unexpected';assert.throws(()=>x.ctx.mpfConvertOfficialPriceFile_(url),/Unexpected workbook title/);assert.deepEqual(removed,['temporary','temporary']);
 bytes=[1,2,3];assert.throws(()=>x.ctx.mpfConvertOfficialPriceFile_(url),/Invalid XLS payload/);assert.equal(removed.length,2);
});

test('converted price parser preserves unverified dates and rejects inconsistent data',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);
 const cells=Array.from({length:10},()=>['','','','','']);cells[0][0]='Monthly Unit Prices of MPF Constituent Funds (October 2026)';cells[4][3]='as at 30.10.2026';
 cells[7]=['Trustee','Scheme','Fund A',1.25,'3a'];cells[8]=['','計劃','基金 A 類','','4d'];
 const result=x.ctx.mpfParsePriceWorkbook_(cells,'2026-10','https://example.test');assert.equal(result.records.length,1);assert.equal(result.records[0].headingDate,'2026-10-30');assert.equal(result.records[0].actualPriceDate,null);assert.equal(result.records[0].currency,null);assert.equal(result.records[0].identityVerified,false);assert.equal(result.records[0].adjustmentVerified,false);
 assert.throws(()=>x.ctx.mpfParsePriceWorkbook_(cells,'2026-09','x'),/month mismatch/);
 cells.push(cells[7],cells[8]);assert.throws(()=>x.ctx.mpfParsePriceWorkbook_(cells,'2026-10','x'),/Duplicate/);
});

 test('price identity matching rejects ambiguous names and keeps matches provisional',()=>{
 const x=fixture(); vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx); const prices=[{schemeZh:'計劃 A',fundZh:'基金一'},{schemeZh:'計劃 A',fundZh:'基金二'},{schemeZh:'計劃 B',fundZh:'不存在'}];
 const funds=[{scheme:'計劃 A',name:'基金一',fundId:'1'},{scheme:'計劃 A',name:'基金二',fundId:'2'},{scheme:'計劃 A',name:'基金二',fundId:'3'}];
 const result=x.ctx.mpfMatchPriceCandidates_(prices,funds); assert.deepEqual(Array.from(result,r=>r.status),['candidate','ambiguous','unmatched']);assert.equal(result[0].fundId,'1');assert.equal(result[1].fundId,null);
 });
test('business adapter retains official returns when provider and prices are unresolved',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const sheet=rows=>({getDataRange:()=>({getValues:()=>rows})});
 x.tabs['強積金計劃']=sheet([['header'],['s1','','計劃一']]);x.tabs['供應商']=sheet([['header']]);
 x.tabs['基金資料']=sheet([['header'],['f1','','s1','','基金一','','股票基金','2020-01-01']]);
 x.tabs['基金回報']=sheet([['header'],['f1','','','s1','2026-10','2026-10-31',null,null,10,10,30,5,null,null,50,6,'未核實','https://mfp.mpfa.org.hk/tch/mpp_list.jsp']]);
 x.tabs['基金費用']=sheet([['header'],['f1','','s1','',0.8]]);x.tabs['基金風險']=sheet([['header'],['f1','','s1','','5']]);x.tabs['官方網站']=sheet([['header']]);
 const d=x.ctx.mpfBusinessDataset_();assert.equal(d.funds.length,1);assert.equal(d.funds[0].returns.annualized['1'],10);assert.equal(d.funds[0].fer,0.8);assert.equal(d.funds[0].shortTerm['1m'],null);assert.equal(d.funds[0].fieldStatus.provider,'unresolved');
});
test('price parser preserves rows without translated names and records the missing field',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);
 const cells=Array.from({length:9},()=>[]);cells[0]=['Monthly Unit Prices of MPF Constituent Funds'];cells[4]=['','','','as at 30.10.2026'];cells[7]=['Trustee','Scheme','Fund',1];cells[8]=['','','',null];
 const result=x.ctx.mpfParsePriceWorkbook_(cells,'2026-10','https://www.mpfa.org.hk/source');assert.equal(result.records.length,1);assert.equal(result.issues[0].code,'MISSING_TRANSLATION');assert.equal(result.records[0].identityVerified,false);
});
test('business snapshot activation follows readback and corruption prevents rollback',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const rows=[['header']];x.tabs['歷史數據']={getLastRow:()=>rows.length,getDataRange:()=>({getValues:()=>rows}),getRange:(start,col,count)=>({setValues:values=>values.forEach((v,i)=>rows[start-1+i]=v)})};
 const d={funds:x.d.funds,referenceDate:x.d.referenceDate,issues:[]};const id=x.ctx.mpfSaveBusinessSnapshot_(d);assert.equal(x.props.getProperty('MPF_BUSINESS_SNAPSHOT'),id);assert.equal(rows.length,2);
 x.ctx.mpfSaveBusinessSnapshot_(d);assert.equal(rows.length,2);rows[1][4]=rows[1][4].replace('測試基金','損壞基金');assert.throws(()=>x.ctx.mpfRollbackBusinessSnapshot(id),/digest mismatch/);assert.equal(x.props.getProperty('MPF_BUSINESS_SNAPSHOT'),id);
});
