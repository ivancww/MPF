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
 const monthKey=v=>Object.prototype.toString.call(v)==='[object Date]'&&!isNaN(v.getTime())?Utilities.formatDate(v,'Asia/Hong_Kong','yyyy-MM'):String(v??'');
 const seen=new Set(existing.slice(1).map(r=>JSON.stringify([String(r[0]),monthKey(r[4]),String(r[12])]))),rows=[];
 for(const p of parsed.records){
  const name='暫定原文:'+(p.schemeZh||p.schemeEn)+' | '+(p.fundZh||p.fundEn);
  const key=JSON.stringify([name,parsed.month,p.sourceUrl]);if(seen.has(key))continue;seen.add(key);
  const basis=p.priceBasis==='nav-per-unit'?'NAV':p.priceBasis==='bid-offer'?'買入／賣出':'基礎未提供';
  rows.push([name,'','','',parsed.month,p.actualPriceDate||'',p.price,'',p.currency||'','','','原始'+basis+'；表頭日期 '+p.headingDate+'；備註 '+p.notes,p.sourceUrl,'原始價格；可比較性及調整待官方依據',''].map(mpfPriceCell_));
 }
 if(!rows.length)return 0;
 const start=tab.getLastRow()+1,needed=start+rows.length-1;
 if(needed>tab.getMaxRows())tab.insertRowsAfter(tab.getMaxRows(),needed-tab.getMaxRows());
 tab.getRange(start,1,rows.length,15).setValues(rows);SpreadsheetApp.flush();
 const check=tab.getRange(start,1,rows.length,15).getValues();
 if(check.length!==rows.length||check.some((r,i)=>String(r[0])!==String(rows[i][0])||Number(r[6])!==rows[i][6]))throw Error('Price readback failed');
 return rows.length;
}
function mpfPriceWindowMonths_(target) {
 if(!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(target))throw Error('Invalid price window');
 const [year,month]=target.split('-').map(Number);
 return [0,1,2,3].map(offset=>new Date(Date.UTC(year,month-1-offset,1)).toISOString().slice(0,7));
}
function mpfUpdateOfficialPrices_() {
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const target=mpfTarget_(new Date());
  const candidates=mpfDiscoverPriceFiles_(mpfFetchOfficialText_(MPF_PRICE_INDEX));
  const byMonth=new Map(candidates.map(c=>[c.month,c]));
  if(!byMonth.has(target))return {ok:false,status:'PENDING',target};
  const months=[],issues=[];let inserted=0;
  for (const month of mpfPriceWindowMonths_(target)) {
   const candidate=byMonth.get(month);
   if(!candidate){months.push({month,status:'PENDING'});continue}
   try{
    const parsed=mpfParsePriceWorkbook_(mpfConvertOfficialPriceFile_(candidate.url,candidates),month,candidate.url);
    const n=mpfAppendOfficialPrices_(parsed);inserted+=n;months.push({month,status:'IMPORTED',inserted:n});
    issues.push(...parsed.issues.map(issue=>({...issue,month})));
   }catch(e){months.push({month,status:'RETRY'});issues.push({month,code:'PRICE_SOURCE_RETRY',error:String(e.message||e).slice(0,200)})}
  }
  const ok=months.every(m=>m.status==='IMPORTED');
  return {ok,status:ok?'PRICES_IMPORTED':'PRICE_WINDOW_PENDING',target,inserted,months,issues};
 } finally {lock.releaseLock();}
}
// Installable trigger calls this private handler; failed checks are retried on
// the next daily run. This does not claim to update the fund-return snapshot.
function mpfDailyPriceUpdate_() { return mpfUpdateOfficialPrices_(); }
function mpfRefreshOfficialPrices() { mpfRequireOwner_();return mpfUpdateOfficialPrices_(); }
function mpfInstallPriceUpdate() {
 mpfRequireOwner_();const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const triggers=ScriptApp.getProjectTriggers().filter(t=>['mpfRunAll','mpfDailyUpdate_','mpfDailyPriceUpdate_'].includes(t.getHandlerFunction()));
  if(triggers.length)return {ok:true,status:'EXISTING',count:triggers.length,handlers:triggers.map(t=>t.getHandlerFunction())};
  ScriptApp.newTrigger('mpfDailyPriceUpdate_').timeBased().everyDays(1).atHour(9).inTimezone('Asia/Hong_Kong').create();
  return {ok:true,status:'CREATED',count:1,handlers:['mpfDailyPriceUpdate_']};
 } finally {lock.releaseLock();}
}
