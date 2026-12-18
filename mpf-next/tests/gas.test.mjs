import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import crypto from 'node:crypto';
const code=fs.readFileSync(new URL('../gas/Code.gs',import.meta.url),'utf8');
function fixture(){
 let values=new Map([['MPF_SHEET_ID','x']]), tabs={};
 class Sheet{constructor(rows=[['header']]){this.rows=rows}getLastRow(){return this.rows.length}getDataRange(){return {getValues:()=>this.rows.map(r=>r.slice())}}getRange(row,col,numRows,numCols){return {setValues:data=>{for(let i=0;i<numRows;i++)this.rows[row-1+i]=data[i].slice()},getValues:()=>this.rows.slice(row-1,row-1+numRows).map(r=>[r[col-1]??''])}}appendRow(r){this.rows.push(r)}}
 const props={getProperty:k=>values.get(k),setProperty:(k,v)=>values.set(k,v)};
 const ctx=vm.createContext({console,Set,Date,JSON,Number,String,Error,DriveApp:{getFileById:()=>({getOwner:()=>({getEmail:()=> 'owner@example.test'})})},PropertiesService:{getScriptProperties:()=>props},SpreadsheetApp:{openById:()=>({getSheetByName:n=>tabs[n]}),flush(){}},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(alg,s)=>[...crypto.createHash(alg).update(s).digest()],formatDate:(d,tz,pattern)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',...(pattern==='yyyy-MM-dd'?{day:'2-digit'}:{})}).format(d)},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({text:t,setMimeType(){return this}})}});
 vm.runInContext(code,ctx);
 const date='2026-10-31';let f={providerId:'p1',provider:'測試公司',schemeId:'s1',scheme:'測試計劃',fundId:'f1',name:'測試基金',category:'測試',sourceUrl:'https://mfp.mpfa.org.hk/fund',fundUrl:'https://example.test/fund',referenceDate:date,fer:1,isAia:true,officialRisk:'1',simplifiedRisk:'保守',returns:{annualized:{1:-2,5:null,10:null,inception:5},cumulative:{1:-2,5:null,10:null,inception:10}}};
 let d={referenceDate:date,funds:[f],issues:[]};
 return {ctx,d,props,tabs};
}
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
 let calls=0;x.ctx.mpfReadBusinessSnapshot_=()=>{calls++;return {referenceDate:'2026-10-31',funds:[]}};
 assert.throws(()=>x.ctx.mpfPrivateSnapshot(),/PRIVATE_AUTH_REQUIRED/);assert.equal(calls,0);
 email='other@example.test';
 assert.throws(()=>x.ctx.mpfPrivateSnapshot(),/PRIVATE_AUTH_REQUIRED/);assert.equal(calls,0);
 email='OWNER@example.test';x.props.setProperty('MPF_BUSINESS_SNAPSHOT','approved');
 assert.equal(x.ctx.mpfPrivateSnapshot().ok,true);assert.equal(calls,1);
});

test('private reading uses existing business sheets when no snapshot is present',()=>{
 const x=fixture();x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'owner@example.test'})};
 vm.runInContext(fs.readFileSync(new URL('../gas/PrivateRead.gs',import.meta.url),'utf8'),x.ctx);
 let reads=0;x.ctx.mpfBusinessDataset_=()=>{reads++;return {funds:[{name:'existing'}]}};
 assert.equal(x.ctx.mpfPrivateSnapshot().dataset.funds[0].name,'existing');assert.equal(reads,1);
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
 const result=x.ctx.mpfParsePriceWorkbook_(cells,'2026-10','https://example.test');assert.equal(result.records.length,1);assert.equal(result.records[0].headingDate,'2026-10-30');assert.equal(result.records[0].actualPriceDate,null);assert.equal(result.records[0].currency,null);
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
 x.tabs['每月基金價格']=sheet([['header']]);x.tabs['基金費用']=sheet([['header'],['f1','','s1','',0.8]]);x.tabs['基金風險']=sheet([['header'],['f1','','s1','','5']]);x.tabs['官方網站']=sheet([['header']]);
 const d=x.ctx.mpfBusinessDataset_();assert.equal(d.funds.length,1);assert.equal(d.funds[0].returns.annualized['1'],10);assert.equal(d.funds[0].fer,0.8);assert.equal(d.funds[0].shortTerm['1m'],null);assert.equal(d.funds[0].fieldStatus.provider,'unresolved');
});
test('price parser preserves rows without translated names and records the missing field',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);
 const cells=Array.from({length:9},()=>[]);cells[0]=['Monthly Unit Prices of MPF Constituent Funds'];cells[4]=['','','','as at 30.10.2026'];cells[7]=['Trustee','Scheme','Fund',1];cells[8]=['','','',null];
 const result=x.ctx.mpfParsePriceWorkbook_(cells,'2026-10','https://www.mpfa.org.hk/source');assert.equal(result.records.length,1);assert.equal(result.issues[0].code,'MISSING_TRANSLATION');
});
test('business snapshot activation follows readback and corruption prevents rollback',()=>{
 const x=fixture();x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'owner@example.test'})};vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const rows=[['header']];x.tabs['歷史數據']={getLastRow:()=>rows.length,getMaxRows:()=>1000,getDataRange:()=>({getValues:()=>rows}),getRange:(start,col,count)=>({setValues:values=>values.forEach((v,i)=>rows[start-1+i]=v)})};
 const d={funds:x.d.funds,referenceDate:x.d.referenceDate,issues:[]};const id=x.ctx.mpfSaveBusinessSnapshot_(d);assert.equal(x.props.getProperty('MPF_BUSINESS_SNAPSHOT'),id);assert.equal(rows.length,2);
 x.ctx.mpfSaveBusinessSnapshot_(d);assert.equal(rows.length,2);rows[1][4]=rows[1][4].replace('測試基金','損壞基金');assert.throws(()=>x.ctx.mpfRollbackBusinessSnapshot(id),/digest mismatch/);assert.equal(x.props.getProperty('MPF_BUSINESS_SNAPSHOT'),id);
});

test('business refresh and rollback reject callers without owner identity',()=>{
 const x=fixture();x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'other@example.test'})};
 vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 assert.throws(()=>x.ctx.mpfRefreshBusinessData(),/PRIVATE_AUTH_REQUIRED/);
 assert.throws(()=>x.ctx.mpfRollbackBusinessSnapshot('x'),/PRIVATE_AUTH_REQUIRED/);
});

test('price refresh waits for target and releases lock without replacing existing data',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);vm.runInContext(fs.readFileSync(new URL('../gas/PriceUpdates.gs',import.meta.url),'utf8'),x.ctx);
 let release=0;x.ctx.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){release++}})};
 x.ctx.mpfTarget_=()=> '2026-11';x.ctx.mpfFetchOfficialText_=()=>'';x.ctx.mpfDiscoverPriceFiles_=()=>[{month:'2026-10',url:'x'}];
 const r=x.ctx.mpfUpdateOfficialPrices_();assert.equal(r.status,'PENDING');assert.equal(release,1);
});
test('price import is idempotent and preserves unverified price dates',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/PriceUpdates.gs',import.meta.url),'utf8'),x.ctx);
 const header=['基金ID','基金類別ID','計劃ID','供應商ID','資料月份','實際價格日期','原始單位價格','已調整單位價格','貨幣','分派調整','單位調整','價格計算方法','官方來源','核實狀態','更新日期'];const rows=[header];
 x.tabs['每月基金價格']={getDataRange:()=>({getValues:()=>rows}),getLastRow:()=>rows.length,getMaxRows:()=>100,getRange:(start,col,n)=>({setValues:v=>v.forEach((r,i)=>rows[start-1+i]=r),getValues:()=>rows.slice(start-1,start-1+n)})};
 const parsed={month:'2026-10',records:[{schemeZh:'計劃',fundZh:'基金',price:1.2,headingDate:'2026-10-30',notes:'3a',sourceUrl:'https://www.mpfa.org.hk/file.xls'}]};
 assert.equal(x.ctx.mpfAppendOfficialPrices_(parsed),1);assert.equal(rows[1][5],'');assert.equal(rows[1][7],'');assert.equal(x.ctx.mpfAppendOfficialPrices_(parsed),0);
 rows[1][4]=new Date('2026-09-30T16:00:00Z');assert.equal(x.ctx.mpfAppendOfficialPrices_(parsed),0,'native Sheet dates must deduplicate against the month string');
});

test('single GAS bundle matches source files',()=>{
 const parts=['Code.gs','OfficialSources.gs','BusinessDatabase.gs','PrivateRead.gs','PublicRead.gs','PriceUpdates.gs','FundUpdates.gs','Admin.gs'];
 const expected='// Generated by scripts/build-gas-bundle.mjs; see project status before deployment.\n'+parts.map(name=>`\n// ===== ${name} =====\n`+fs.readFileSync(new URL('../gas/'+name,import.meta.url),'utf8')).join('\n');
 assert.equal(fs.readFileSync(new URL('../gas-bundle/Code.gs',import.meta.url),'utf8'),expected);
});

test('official table parser preserves unavailable values and rejects duplicate row IDs',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 const cells=['<input name="sortlist_checkbox" value="1520">','計劃','<a href="https://www.mpfa.org.hk/x?schId=SCH000000000046">x</a>','基金','<div title="官方測試受託人有限公司">測試受託人</div>','股票','01-04-2017','0','4','0.8','1','2','n.a.','4','5','6','n.a.','8'];
 const row='<tr class="wr">'+cells.map((c,i)=>(i===8?'<!-- <td>999</td> -->':'')+'<td>'+c+'</td>').join('')+'<td><input cfid="1520"></td></tr>'; 
 const html='最新資料截至2026年10月31日'+row;
 const data=x.ctx.mpfParseFundTable_(html);assert.equal(data.referenceDate,'2026-10-31');assert.equal(data.records[0].officialRisk,'4');assert.equal(data.records[0].fer,0.8);assert.equal(data.records[0].trustee,'測試受託人');assert.match(data.records[0].trusteeId,/^MPFA-TRUSTEE:[0-9a-f]{24}$/);assert.equal(data.records[0].annualized[2],null);assert.equal(data.records[0].cumulative[3],8);assert.equal(data.records[0].schemeId,'SCH000000000046');
 assert.throws(()=>x.ctx.mpfParseFundTable_(html+row),/Duplicate/);
});
test('monthly update leaves snapshot untouched when source or price is pending',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.mpfTarget_=()=> '2026-11';x.props.setProperty('MPF_BUSINESS_SNAPSHOT','previous');x.ctx.mpfFetchOfficialText_=()=>'';
 x.ctx.mpfParseFundTable_=()=>({referenceDate:'2026-10-31',records:[]});assert.equal(x.ctx.mpfRunMonthlyUpdate_().status,'PENDING_FUND_TABLE');
 x.ctx.mpfParseFundTable_=()=>({referenceDate:'2026-11-30',records:[]});x.ctx.mpfUpdateOfficialPrices_=()=>({ok:false,status:'PENDING'});x.ctx.mpfImportFundTable_=()=>({});x.ctx.mpfBusinessDataset_=()=>({referenceDate:'2026-11-30',funds:[{name:'fund'}]});x.ctx.mpfSaveBusinessSnapshot_=()=> 'new';x.ctx.mpfLogUpdate_=()=>{};assert.equal(x.ctx.mpfRunMonthlyUpdate_().status,'PRICE_PENDING');assert.equal(x.props.getProperty('MPF_LAST_COMPLETE_MONTH'),undefined);
});

test('monthly update activates a snapshot once and skips subsequent runs',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.mpfTarget_=()=> '2026-11';x.ctx.mpfFetchOfficialText_=()=>'';x.ctx.mpfParseFundTable_=()=>({referenceDate:'2026-11-30',records:[]});let writes=0,imports=0;
 x.ctx.mpfUpdateOfficialPrices_=()=>({ok:true,inserted:3});x.ctx.mpfImportFundTable_=()=>{imports++;return {funds:1}};
 x.ctx.mpfBusinessDataset_=()=>({referenceDate:'2026-11-30',funds:[{name:'test'}]});x.ctx.mpfSaveBusinessSnapshot_=()=>{writes++;return 'snapshot'};x.ctx.mpfLogUpdate_=()=>{};
 assert.equal(x.ctx.mpfRunMonthlyUpdate_().status,'UPDATED');assert.equal(x.props.getProperty('MPF_LAST_COMPLETE_MONTH'),'2026-11');assert.equal(x.ctx.mpfRunMonthlyUpdate_().status,'ALREADY_CURRENT');assert.equal(writes,1);assert.equal(imports,1);
});

test('snapshot retry completes a partial prefix and expands only the required rows',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const rows=[['header']], d={referenceDate:x.d.referenceDate,issues:[],funds:[x.d.funds[0],{...x.d.funds[0],fundId:'second'}]};let capacity=2,fail=true;
 x.tabs['歷史數據']={getLastRow:()=>rows.length,getMaxRows:()=>capacity,insertRowsAfter:(at,n)=>{assert.equal(at,capacity);capacity+=n},getDataRange:()=>({getValues:()=>rows}),getRange:(start,col)=>({setValues:values=>{rows[start-1]=values[0];if(fail){fail=false;throw Error('interrupted')}values.forEach((v,i)=>rows[start-1+i]=v)}})};
 x.props.setProperty('MPF_BUSINESS_SNAPSHOT','previous');assert.throws(()=>x.ctx.mpfSaveBusinessSnapshot_(d),/interrupted/);assert.equal(x.props.getProperty('MPF_BUSINESS_SNAPSHOT'),'previous');
 const id=x.ctx.mpfSaveBusinessSnapshot_(d);assert.equal(rows.length,3);assert.equal(capacity,3);assert.equal(x.props.getProperty('MPF_BUSINESS_SNAPSHOT'),id);assert.equal(x.props.getProperty('MPF_PREVIOUS_BUSINESS_SNAPSHOT'),'previous');
 x.ctx.mpfSaveBusinessSnapshot_(d);assert.equal(x.props.getProperty('MPF_PREVIOUS_BUSINESS_SNAPSHOT'),'previous');
});

test('short-term returns use comparable adjusted prices only, with unavailable fields isolated',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const row=(month,date,price)=>['f1','A','s1','',month,date,price,price,'HKD','','','total-return-adjusted','https://www.mpfa.org.hk/source'];
 const identity={fundId:'f1',schemeId:'s1',fundClassId:'A'},a=row('2026-10','2026-10-30',110),b=row('2026-09','2026-09-30',100),c=row('2026-07','2026-07-31',80);
 assert.ok(Math.abs(x.ctx.mpfBusinessShortReturn_([a,b,c],identity,'2026-10-31',1)-10)<1e-9);
 assert.ok(Math.abs(x.ctx.mpfBusinessShortReturn_([a,b,c],identity,'2026-10-31',3)-37.5)<1e-9);
 assert.equal(x.ctx.mpfBusinessShortReturn_([a,b,b],identity,'2026-10-31',1),null);
 const other=b.slice();other[8]='USD';assert.equal(x.ctx.mpfBusinessShortReturn_([a,other],identity,'2026-10-31',1),null);
 const changed=b.slice();changed[11]='raw';assert.equal(x.ctx.mpfBusinessShortReturn_([a,changed],identity,'2026-10-31',1),null);
});

test('compatible raw NAV requires evidence of no unit-deducted fees and no other adjustments',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const row=(month,date,price)=>['f1','A','s1','',month,date,price,'','HKD',0,0,'raw-nav-no-unit-deduction','https://www.mpfa.org.hk/source'];
 const a=row('2026-10','2026-10-30',110),b=row('2026-09','2026-09-30',100),id={fundId:'f1',schemeId:'s1',fundClassId:'A'};
 assert.ok(Math.abs(x.ctx.mpfBusinessShortReturn_([a,b],id,'2026-10-31',1)-10)<1e-9);
 const noFeeProof=a.slice();noFeeProof[11]='raw-nav';assert.equal(x.ctx.mpfBusinessShortReturn_([noFeeProof,b],id,'2026-10-31',1),null);
 const july=row('2026-07','2026-07-31',90),aug=row('2026-08','2026-08-31',95);assert.equal(x.ctx.mpfBusinessShortReturn_([a,b,july],id,'2026-10-31',3),null);assert.ok(Number.isFinite(x.ctx.mpfBusinessShortReturn_([a,b,aug,july],id,'2026-10-31',3)));aug[10]='';assert.equal(x.ctx.mpfBusinessShortReturn_([a,b,aug,july],id,'2026-10-31',3),null);
 b[9]='';assert.equal(x.ctx.mpfBusinessShortReturn_([a,b],id,'2026-10-31',1),null);
});

test('source price names map only to one matching scheme and fund',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const schemes=new Map([['s1',['s1','','計劃']]]),fund=['f1','A','s1','','基金'];
 const row=['暫定原文:計劃 | 基金','','','','2026-10'];
 const mapped=x.ctx.mpfMapPriceRows_([row],[fund],schemes);assert.equal(mapped[0][0],'f1');assert.equal(mapped[0][1],'A');assert.equal(mapped[0][15],'UNCONFIRMED_PRICE_IDENTITY');assert.equal(row[0],'暫定原文:計劃 | 基金');
 const ambiguous=x.ctx.mpfMapPriceRows_([row],[fund,['f2','B','s1','','基金']],schemes);assert.equal(ambiguous[0][0],row[0]);
});

test('public read returns only explicitly allowed MPFA fields and omits private data',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/PublicRead.gs',import.meta.url),'utf8'),x.ctx);
 const row={fundId:'MPFA-TABLE-ROW:123',schemeId:'SCH123',scheme:'官方計劃',name:'基金',category:'股票',referenceDate:'2026-10-31',sourceUrl:'https://mfp.mpfa.org.hk/tch/mpp_list.jsp',privateNote:'SECRET',provider:'PRIVATE',fundUrl:'https://private.example',fer:1,returns:{annualized:{1:2},cumulative:{1:2}},shortTerm:{}};
 x.ctx.mpfBusinessDataset_=()=>({referenceDate:'2026-10-31',funds:[row,{...row,fundId:'private-user-id'}],issues:[{secret:'HIDDEN'}],privateSettings:'SECRET'});
 const result=x.ctx.mpfPublicFundDataset();assert.equal(result.dataset.funds.length,1);const output=JSON.stringify(result);assert.ok(!output.includes('SECRET'));assert.ok(!output.includes('PRIVATE'));assert.ok(!output.includes('private.example'));assert.ok(!output.includes('HIDDEN'));assert.equal(result.dataset.funds[0].fundUrl,'https://mfp.mpfa.org.hk/tch/cf_detail.jsp?cf_id=123');
});
test('public JSONP rejects executable callback injection',()=>{
 const x=fixture();x.ctx.ContentService.MimeType.JAVASCRIPT='js';x.ctx.mpfPublicFundDataset=()=>({ok:true,dataset:{funds:[]}});
 assert.equal(JSON.parse(x.ctx.doGet({parameter:{callback:'x);alert(1)//'}}).text).code,'INVALID_CALLBACK');
 assert.match(x.ctx.doGet({parameter:{callback:'callback_1'}}).text,/^callback_1\(/);
});

test('public fund data retains an available risk classification without exposing other fields',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/PublicRead.gs',import.meta.url),'utf8'),x.ctx);
 const row={fundId:'MPFA-TABLE-ROW:1',schemeId:'SCH1',scheme:'計劃',name:'基金',category:'股票',sourceUrl:'https://mfp.mpfa.org.hk/tch/mpp_list.jsp',officialRisk:'4',simplifiedRisk:'中性',returns:{annualized:{},cumulative:{}},shortTerm:{}};
 x.ctx.mpfBusinessDataset_=()=>({referenceDate:'2026-10-31',funds:[row]});const f=x.ctx.mpfPublicFundDataset().dataset.funds[0];assert.equal(f.officialRisk,'4');assert.equal(f.simplifiedRisk,'中性');
 row.simplifiedRisk='private free text';assert.equal(x.ctx.mpfPublicFundDataset().dataset.funds[0].simplifiedRisk,null);
});

test('public reads use the previous snapshot after an interrupted update',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/PublicRead.gs',import.meta.url),'utf8'),x.ctx);
 x.props.setProperty('MPF_UPDATE_IN_PROGRESS','1');x.props.setProperty('MPF_BUSINESS_SNAPSHOT','previous');
 x.ctx.mpfBusinessDataset_=()=>{throw Error('partial data must not be read')};
 x.ctx.mpfReadBusinessSnapshot_=id=>({referenceDate:'2026-10-31',funds:[{fundId:'MPFA-TABLE-ROW:1',schemeId:'SCH1',scheme:'計劃',name:'基金',category:'股票',sourceUrl:'https://mfp.mpfa.org.hk/tch/mpp_list.jsp',returns:{annualized:{},cumulative:{}},shortTerm:{}}]});
 assert.equal(x.ctx.mpfPublicFundDataset().dataset.funds.length,1);
});

test('published raw prices distinguish NAV and bid/offer, and daily from weekly dates',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);
 const cells=Array.from({length:15},()=>['','','','','']);cells[0][0]='Monthly Unit Prices of MPF Constituent Funds (October 2026)';cells[4][3]='as at 30.10.2026';cells[6][3]=' (HK$)';
 cells[7]=['Trustee','Scheme','Fund A',1.25,'3a'];cells[8]=['','計劃','基金 A','',''];
 cells[9]=['','','Fund B',1.50,'2, 3a'];cells[10]=['','','基金 B','',''];
 cells[11]=['','','Fund C',1.80,'3b, 3c'];cells[12]=['','','基金 C','',''];
 const out=x.ctx.mpfParsePriceWorkbook_(cells,'2026-10','https://www.mpfa.org.hk/price.xls');
 assert.equal(out.records[0].currency,'HKD');assert.equal(out.records[0].actualPriceDate,'2026-10-30');assert.equal(out.records[0].priceBasis,'nav-per-unit');
 assert.equal(out.records[1].actualPriceDate,null);assert.equal(out.records[2].priceBasis,'bid-offer');assert.equal(out.records[0].distributionAdjustment,undefined);
});
test('monthly price imports include lookbacks without treating missing history as zero',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/OfficialSources.gs',import.meta.url),'utf8'),x.ctx);vm.runInContext(fs.readFileSync(new URL('../gas/PriceUpdates.gs',import.meta.url),'utf8'),x.ctx);
 assert.deepEqual(Array.from(x.ctx.mpfPriceWindowMonths_('2026-02')),['2026-02','2026-01','2025-12','2025-11']);
 x.ctx.mpfTarget_=()=> '2026-11';
 x.ctx.mpfFetchOfficialText_=()=>'';
 x.ctx.mpfDiscoverPriceFiles_=()=>['2026-11','2026-10','2026-08'].map(month=>({month,url:month}));
 let converted=[];x.ctx.mpfConvertOfficialPriceFile_=(url)=>{converted.push(url);return []};
 x.ctx.mpfParsePriceWorkbook_=(_,month)=>({month,issues:[]});x.ctx.mpfAppendOfficialPrices_=()=>449;
 const status=x.ctx.mpfUpdateOfficialPrices_();
 assert.deepEqual(converted,['2026-11','2026-10','2026-08']);assert.equal(status.status,'PRICE_WINDOW_PENDING');
 assert.equal(status.inserted,1347);
});
test('existing mpfRunAll trigger invokes monthly update and rejects unknown trigger IDs',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.Utilities.getUuid=()=> 'run-1';x.ctx.ScriptApp={getProjectTriggers:()=>[{getHandlerFunction:()=> 'mpfRunAll',getUniqueId:()=> '123'}]};
 let calls=0;x.ctx.mpfRunMonthlyUpdate_=()=>{calls++;return {ok:true,status:'ALREADY_CURRENT'}};
 assert.equal(x.ctx.mpfRunAll({triggerUid:'123'}).status,'ALREADY_CURRENT');assert.equal(calls,1);
 assert.throws(()=>x.ctx.mpfRunAll({triggerUid:'wrong'}),/UNKNOWN_TRIGGER/);assert.equal(calls,1);
 assert.throws(()=>x.ctx.mpfRunAll(),/Session is not defined|PRIVATE_AUTH_REQUIRED/);
});
test('installer preserves the existing mpfRunAll trigger without creating another',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.mpfRequireOwner_=()=>{};let created=0,deleted=0;
 x.ctx.ScriptApp={getProjectTriggers:()=>[{getHandlerFunction:()=> 'mpfRunAll'}],newTrigger:()=>{created++;throw Error('unexpected')},deleteTrigger:()=>deleted++};
 const result=x.ctx.mpfInstallDailyUpdate();assert.equal(result.status,'EXISTING');assert.equal(result.count,1);assert.equal(created,0);assert.equal(deleted,0);
});
test('concurrent update is skipped and lease clears after failure',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);x.ctx.Utilities.getUuid=()=> 'lease';
 x.props.setProperty('MPF_UPDATE_LEASE_UNTIL',String(Date.now()+60000));let calls=0;x.ctx.mpfRunMonthlyUpdate_=()=>{calls++;return {ok:true}};
 assert.equal(x.ctx.mpfDailyUpdate_().status,'ALREADY_RUNNING');assert.equal(calls,0);
 x.props.setProperty('MPF_UPDATE_LEASE_UNTIL','');x.ctx.mpfRunMonthlyUpdate_=()=>{throw Error('network')};x.ctx.mpfLogUpdate_=()=>{};
 assert.throws(()=>x.ctx.mpfDailyUpdate_(),/network/);assert.equal(x.props.getProperty('MPF_UPDATE_LEASE_TOKEN'),'');assert.equal(x.props.getProperty('MPF_UPDATE_LEASE_UNTIL'),'');
});

test('price trigger installer does not duplicate an existing full-update trigger',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/PriceUpdates.gs',import.meta.url),'utf8'),x.ctx);x.ctx.mpfRequireOwner_=()=>{};
 let created=0;x.ctx.ScriptApp={getProjectTriggers:()=>[{getHandlerFunction:()=> 'mpfRunAll'}],newTrigger:()=>{created++;throw Error('unexpected')}};
 assert.equal(x.ctx.mpfInstallPriceUpdate().status,'EXISTING');assert.equal(created,0);
});
test('installer reports an existing price-only trigger without changing it',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);x.ctx.mpfRequireOwner_=()=>{};
 let created=0;x.ctx.ScriptApp={getProjectTriggers:()=>[{getHandlerFunction:()=> 'mpfDailyPriceUpdate_'}],newTrigger:()=>{created++;throw Error('unexpected')}};
 assert.equal(x.ctx.mpfInstallDailyUpdate().status,'PRICE_ONLY');assert.equal(created,0);
});

test('legacy and new trigger executions share one run lease',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 let next=0;x.ctx.Utilities.getUuid=()=>String(++next);x.ctx.ScriptApp={getProjectTriggers:()=>[{getHandlerFunction:()=> 'mpfRunAll',getUniqueId:()=> '42'}]};
 let imports=0;x.ctx.mpfRunMonthlyUpdate_=()=>{imports++;assert.equal(x.ctx.mpfDailyUpdate_().status,'ALREADY_RUNNING');return {ok:true,status:'UPDATED'}};
 assert.equal(x.ctx.mpfRunAll({triggerUid:'42'}).status,'UPDATED');assert.equal(imports,1);assert.equal(x.props.getProperty('MPF_UPDATE_LEASE_UNTIL'),'');
});

test('legacy setup runs once and retains existing mpfRunAll trigger',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'owner@example.test'})};let ran=0,created=0;
 x.ctx.mpfDailyUpdate_=()=>{ran++;return {ok:true,status:'ALREADY_CURRENT'}};
 x.ctx.ScriptApp={getProjectTriggers:()=>[{getHandlerFunction:()=> 'mpfRunAll',getUniqueId:()=> '42'}],newTrigger:()=>{created++;throw Error('unexpected')}};
 const result=x.ctx.mpfSetupAndRun();assert.equal(result.status,'ALREADY_CURRENT');assert.equal(result.trigger.status,'EXISTING');assert.equal(ran,1);assert.equal(created,0);
});
test('legacy setup denies non-owner before updates or trigger creation',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'other@example.test'})};let ran=0;x.ctx.mpfDailyUpdate_=()=>{ran++;return {ok:true}};
 assert.throws(()=>x.ctx.mpfSetupAndRun(),/PRIVATE_AUTH_REQUIRED/);assert.equal(ran,0);
});
test('new legacy schedule uses 08:00 HKT when no trigger exists',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'owner@example.test'})};let config={};
 const builder={timeBased(){return this},everyDays(n){config.days=n;return this},atHour(h){config.hour=h;return this},inTimezone(t){config.zone=t;return this},create(){config.created=true}};
 x.ctx.ScriptApp={getProjectTriggers:()=>[],newTrigger:name=>{config.name=name;return builder}};
 assert.equal(x.ctx.mpfInstallDailyUpdate().status,'CREATED');assert.equal(config.name,'mpfRunAll');assert.equal(config.hour,8);assert.equal(config.zone,'Asia/Hong_Kong');assert.equal(config.days,1);
});
test('owner check fails closed if Google does not expose a spreadsheet owner',()=>{
 const x=fixture();x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'owner@example.test'})};x.ctx.DriveApp={getFileById:()=>({getOwner:()=>null})};
 assert.throws(()=>x.ctx.mpfRequireOwner_(),/PRIVATE_AUTH_REQUIRED/);
});

test('editor owner authorization uses the configured sheet ownership, not an email property',()=>{
 const x=fixture();x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'OWNER@example.test'})};
 assert.equal(x.props.getProperty('MPF_OWNER_EMAIL'),undefined);assert.doesNotThrow(()=>x.ctx.mpfRequireOwner_());
 x.ctx.Session={getActiveUser:()=>({getEmail:()=> ''})};assert.throws(()=>x.ctx.mpfRequireOwner_(),/PRIVATE_AUTH_REQUIRED/);
});

test('setup retains a daily retry when the initial update fails',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 x.ctx.Session={getActiveUser:()=>({getEmail:()=> 'owner@example.test'})};let installed=0;
 x.ctx.mpfDailyUpdate_=()=>{throw Error('source failure')};x.ctx.mpfInstallDailyUpdate=()=>{installed++;return {ok:true}};
 assert.throws(()=>x.ctx.mpfSetupAndRun(),/source failure/);assert.equal(installed,1);
});

test('AVA Admin backend requires app-bound proof for presentation operations',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/Admin.gs',import.meta.url),'utf8'),x.ctx);
 x.props.setProperty('AVA_PLATFORM_ADMIN_ENDPOINT','https://script.google.com/macros/s/test/exec');let operation='official-write',appId='mpf',expiry=new Date(Date.now()+60000).toISOString(),calls=0;
 x.ctx.UrlFetchApp={fetch:(url,opts)=>{calls++;let req=JSON.parse(opts.payload);assert.equal(req.action,'verifyAdminSession');return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({success:true,appId,operation,expiresAt:expiry,contract:'ava-admin-session-v1'})}}};
 let saved=0;x.ctx.mpfAdminSave_=changes=>{saved++;return changes};
 assert.throws(()=>x.ctx.mpfAdminAction_({action:'publishPresentation',appId:'mpf',changes:{'home.intro':'text'}}),/UNAUTHORIZED/);assert.equal(calls,0);
 const response=x.ctx.mpfAdminAction_({action:'publishPresentation',appId:'mpf',adminSessionProof:'proof',changes:{'home.intro':'text'}});assert.equal(response.success,true);assert.equal(saved,1);
 appId='other';assert.throws(()=>x.ctx.mpfAdminAction_({action:'publishPresentation',appId:'mpf',adminSessionProof:'proof',changes:{'home.intro':'x'}}),/UNAUTHORIZED/);assert.equal(saved,1);
 appId='mpf';operation='official-read';assert.throws(()=>x.ctx.mpfAdminAction_({action:'publishPresentation',appId:'mpf',adminSessionProof:'proof',changes:{'home.intro':'x'}}),/UNAUTHORIZED/);
 operation='official-write';expiry=new Date(Date.now()-1000).toISOString();assert.throws(()=>x.ctx.mpfAdminAction_({action:'publishPresentation',appId:'mpf',adminSessionProof:'proof',changes:{'home.intro':'x'}}),/UNAUTHORIZED/);assert.equal(saved,1);
});
test('presentation fields do not allow official fund facts or calculations',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/Admin.gs',import.meta.url),'utf8'),x.ctx);
 assert.throws(()=>x.ctx.mpfAdminSave_({'returns.1y':'99'}),/INVALID_PRESENTATION_DATA/);
 assert.throws(()=>x.ctx.mpfAdminSave_({'home.intro':'x'.repeat(1001)}),/INVALID_PRESENTATION_DATA/);
});

test('presentation save edits only allowlisted settings and reads them back',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/Admin.gs',import.meta.url),'utf8'),x.ctx);
 const rows=[['設定項目','設定值','說明'],['existing','keep','untouched']];
 x.tabs['系統設定']={getDataRange:()=>({getValues:()=>rows.map(r=>r.slice())}),getMaxRows:()=>100,getRange:(row,col,n,w)=>({setValues:data=>{for(let i=0;i<n;i++){rows[row-1+i]??=[];for(let j=0;j<w;j++)rows[row-1+i][col-1+j]=data[i][j]}},clearContent:()=>{for(let i=0;i<n;i++)for(let j=0;j<w;j++)rows[row-1+i][col-1+j]=''}})};
 const saved=x.ctx.mpfAdminSave_({'home.intro':'hello','journey.0':'多年工作的成果'});assert.equal(saved['home.intro'],'hello');assert.equal(saved['journey.0'],'多年工作的成果');assert.equal(rows[1][1],'keep');assert.equal(rows[2][0],'MPF_PRESENTATION:home.intro');
});
test('public POST rejects unknown actions without touching sheets',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/Admin.gs',import.meta.url),'utf8'),x.ctx);
 const response=JSON.parse(x.ctx.doPost({postData:{contents:JSON.stringify({appId:'mpf',action:'deleteFund'})}}).text);assert.equal(response.success,false);
});

test('Sheet dates select the latest month and duplicate checks normalize date values',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);vm.runInContext(fs.readFileSync(new URL('../gas/FundUpdates.gs',import.meta.url),'utf8'),x.ctx);
 const sheet=rows=>({getDataRange:()=>({getValues:()=>rows})});
 x.tabs['強積金計劃']=sheet([['h'],['s1','','計劃']]);x.tabs['供應商']=sheet([['h']]);x.tabs['基金資料']=sheet([['h'],['f1','','s1','','基金','','股票']]);
 const source='https://mfp.mpfa.org.hk/tch/mpp_list.jsp',oct=['f1','','','s1','2026-10','2026-10-31',null,null,1,1,null,null,null,null,null,null,'',source],nov=['f1','','','s1',new Date('2026-10-31T16:00:00Z'),new Date('2026-11-29T16:00:00Z'),null,null,2,2,null,null,null,null,null,null,'',source];
 x.tabs['基金回報']=sheet([['h'],oct,nov]);for(const n of ['每月基金價格','基金費用','基金風險','官方網站'])x.tabs[n]=sheet([['h']]);
 assert.equal(x.ctx.mpfBusinessDataset_().referenceDate,'2026-11-30');assert.equal(x.ctx.mpfBusinessDataset_().funds[0].returns.annualized['1'],2);assert.equal(x.ctx.mpfBusinessDataset_('2026-11').referenceDate,'2026-10-31');
 x.tabs['dups']=sheet([['id','date'],['a',new Date('2026-11-29T16:00:00Z')]]);assert.equal(x.ctx.mpfAppendUniqueRows_('dups',['id','date'],[['a','2026-11-30']],[0,1]),0);
});
test('interrupted first update falls back to prior completed month without a snapshot',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/PublicRead.gs',import.meta.url),'utf8'),x.ctx);x.props.setProperty('MPF_UPDATE_IN_PROGRESS','1');x.ctx.mpfTarget_=()=> '2026-11';x.ctx.mpfReadBusinessSnapshot_=()=>{throw Error('No business snapshot')};
 let before;x.ctx.mpfBusinessDataset_=month=>{before=month;return {referenceDate:'2026-10-31',funds:[{fundId:'MPFA-TABLE-ROW:1',schemeId:'SCH1',scheme:'計劃',name:'基金',category:'股票',sourceUrl:'https://mfp.mpfa.org.hk/tch/mpp_list.jsp',returns:{annualized:{},cumulative:{}},shortTerm:{}}]}};
 assert.equal(x.ctx.mpfPublicFundDataset().dataset.referenceDate,'2026-10-31');assert.equal(before,'2026-11');
});

test('risk level remains available when a later row has no official level',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const sheet=rows=>({getDataRange:()=>({getValues:()=>rows})});
 x.tabs['強積金計劃']=sheet([['h'],['s1','','計劃']]);x.tabs['供應商']=sheet([['h']]);x.tabs['基金資料']=sheet([['h'],['f1','','s1','','基金','','股票']]);
 x.tabs['基金回報']=sheet([['h'],['f1','','','s1','2026-11','2026-11-30',,,,,,,,,,,,,'https://mfp.mpfa.org.hk/tch/mpp_list.jsp']]);
 x.tabs['基金風險']=sheet([['h'],['f1','','s1','',5,'','','2026-09-30','','https://www.bcthk.com/test.pdf'],['f1','','s1','','','','','','https://mfp.mpfa.org.hk/tch/mpp_list.jsp']]);
 for(const n of ['每月基金價格','基金費用','官方網站'])x.tabs[n]=sheet([['h']]);
 const d=x.ctx.mpfBusinessDataset_();assert.equal(d.funds[0].officialRisk,'5');assert.equal(d.funds[0].riskReferenceDate,'2026-09-30');
 x.tabs['基金風險']=sheet([['h'],['f1','','s1','','','','','','https://mfp.mpfa.org.hk/tch/mpp_list.jsp']]);assert.equal(x.ctx.mpfBusinessDataset_().funds[0].officialRisk,'');
});

test('duplicate monthly returns preserve available fields and suppress conflicting values',()=>{
 const x=fixture();vm.runInContext(fs.readFileSync(new URL('../gas/BusinessDatabase.gs',import.meta.url),'utf8'),x.ctx);
 const base=['id','','p','scheme','2026-11','2026-11-30','','',1,1,5,5,null,null,-3.54,null,'','https://mfp.mpfa.org.hk/tch/mpp_list.jsp'];
 const empty=base.slice();empty[14]='';empty[10]=8;
 const again=base.slice();
 const row=[...x.ctx.mpfMergeReturnRows_([base,empty,again],'2026-11-30').values()][0];
 assert.equal(row[8],1);assert.equal(row[14],-3.54);assert.equal(row[10],'');
 assert.equal(x.ctx.mpfBusinessNumber_('  '),null);
});
