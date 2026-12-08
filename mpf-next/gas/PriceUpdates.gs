/* Import official raw prices without claiming unverified return calculations. */
function mpfPriceCell_(v) {
 if(typeof v==='string' && /^[\s]*[=+\-@]/.test(v)) return "'"+v;
 return v==null?'':v;
}
function mpfAppendOfficialPrices_(parsed) {
 const tab=mpfSheet_().getSheetByName('每月基金價格');if(!tab)throw Error('Missing 每月基金價格');
 const expected=['基金ID','基金類別ID','計劃ID','供應商ID','資料月份','實際價格日期','原始單位價格','已調整單位價格','貨幣','分派調整','單位調整','價格計算方法','官方來源','核實狀態','更新日期'];
 const existing=tab.getDataRange().getValues();
 if(expected.some((v,i)=>existing[0]?.[i]!==v))throw Error('Unexpected price sheet headers');
 const seen=new Set(existing.slice(1).map(r=>JSON.stringify([String(r[0]),String(r[4]),String(r[12])]))),rows=[];
 for(const p of parsed.records){
  const name='暫定原文:'+(p.schemeZh||p.schemeEn)+' | '+(p.fundZh||p.fundEn);
  const key=JSON.stringify([name,parsed.month,p.sourceUrl]);if(seen.has(key))continue;seen.add(key);
  rows.push([name,'','','',parsed.month,'',p.price,'',p.currency||'','','','表頭日期 '+p.headingDate+'；備註 '+p.notes,p.sourceUrl,'原始價格；身份及實際價格日待核實',''].map(mpfPriceCell_));
 }
 if(!rows.length)return 0;
 const start=tab.getLastRow()+1,needed=start+rows.length-1;
 if(needed>tab.getMaxRows())tab.insertRowsAfter(tab.getMaxRows(),needed-tab.getMaxRows());
 tab.getRange(start,1,rows.length,15).setValues(rows);SpreadsheetApp.flush();
 const check=tab.getRange(start,1,rows.length,15).getValues();
 if(check.length!==rows.length||check.some((r,i)=>String(r[0])!==String(rows[i][0])||Number(r[6])!==rows[i][6]))throw Error('Price readback failed');
 return rows.length;
}
function mpfUpdateOfficialPrices_() {
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const target=mpfTarget_(new Date());
  const candidates=mpfDiscoverPriceFiles_(mpfFetchOfficialText_(MPF_PRICE_INDEX));
  const candidate=candidates.find(x=>x.month===target);
  if(!candidate)return {ok:false,status:'PENDING',target};
  const parsed=mpfParsePriceWorkbook_(mpfConvertOfficialPriceFile_(candidate.url),target,candidate.url);
  const inserted=mpfAppendOfficialPrices_(parsed);
  return {ok:true,status:'PRICES_IMPORTED',target,inserted,issues:parsed.issues};
 } finally {lock.releaseLock();}
}
// Installable trigger calls this private handler; failed checks are retried on
// the next daily run. This does not claim to update the fund-return snapshot.
function mpfDailyPriceUpdate_() { return mpfUpdateOfficialPrices_(); }
function mpfRefreshOfficialPrices() { mpfRequireOwner_();return mpfUpdateOfficialPrices_(); }
function mpfInstallPriceUpdate() {
 mpfRequireOwner_();const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const triggers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='mpfDailyPriceUpdate_');
  if(!triggers.length)ScriptApp.newTrigger('mpfDailyPriceUpdate_').timeBased().everyDays(1).atHour(9).inTimezone('Asia/Hong_Kong').create();
  for(const trigger of triggers.slice(1))ScriptApp.deleteTrigger(trigger);
 } finally {lock.releaseLock();}
}
