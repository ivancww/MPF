// Pure domain functions. Percentages are represented as percentage points.
export function previousMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit'}).formatToParts(now);
  let y=Number(parts.find(p=>p.type==='year').value), m=Number(parts.find(p=>p.type==='month').value)-1;
  if (!m) { y--; m=12; }
  return `${y}-${String(m).padStart(2,'0')}`;
}
export function weightedFer(items) {
  if (!items.length || items.some(x=>!Number.isFinite(x.weight)||x.weight<0||!Number.isFinite(x.fer)||x.fer<0||x.fer>=100)) return null;
  if (Math.abs(items.reduce((a,x)=>a+x.weight,0)-100)>1e-8) return null;
  return items.reduce((a,x)=>a+x.weight*x.fer/100,0);
}
export function simulate({assets, monthly, years, gross, fee}) {
  for (const n of [assets,monthly,years,gross,fee]) if (!Number.isFinite(n)) throw new Error('請輸入有效數字');
  if (assets<0||monthly<0||!Number.isInteger(years)||years<1||years>60||gross<=-100||gross>100||fee<0||fee>=100) throw new Error('請檢查輸入範圍');
  const growth=Math.pow(1+gross/100,1/12), retention=Math.pow(1-fee/100,1/12);
  let value=assets, expenses=0; const points=[{year:0,value}];
  for(let m=1;m<=years*12;m++) { const beforeFee=value*growth; const charge=beforeFee*(1-retention); expenses+=charge; value=beforeFee-charge+monthly; if(m%12===0) points.push({year:m/12,value}); }
  return {value,expenses,principal:assets+monthly*years*12,points};
}
export function periodStatus(date, now=new Date()) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')) return 'invalid';
  const parsed=new Date(`${date}T00:00:00Z`);
  if(Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,10)!==date) return 'invalid';
  const target=previousMonth(now); return date.slice(0,7)===target?'current':date.slice(0,7)<target?'pending':'future';
}
export function validateDataset(d) {
  const problems=[];
  if (!d||typeof d!=='object'||!Array.isArray(d.funds)||!d.funds.length) return ['沒有基金資料'];
  if (periodStatus(d.referenceDate)==='invalid'||periodStatus(d.referenceDate)==='future') problems.push('資料日期無效');
  else { const dt=new Date(`${d.referenceDate}T00:00:00Z`); const next=new Date(dt); next.setUTCDate(dt.getUTCDate()+1); if(next.getUTCMonth()===dt.getUTCMonth()) problems.push('回報日期必須是月結日'); }
  const ids=new Set();
  for(const f of d.funds){
    const id=JSON.stringify([f.providerId,f.schemeId,f.fundId,f.fundClassId||'']);
    if (!f.providerId||!f.provider||!f.schemeId||!f.scheme||!f.fundId||!f.name||!f.category||ids.has(id)) problems.push('基金識別或資料重複／不足');
    ids.add(id);
    if(f.referenceDate!==d.referenceDate) problems.push('不可混合回報日期');
    if(f.fer!==null&&f.fer!==undefined&&(!Number.isFinite(f.fer)||f.fer<0||f.fer>=100)) problems.push('FER 無效');
    for (const type of ['annualized','cumulative']) for(const p of ['1','5','10','inception']) {const v=f.returns?.[type]?.[p]; if(v!==null&&v!==undefined&&!Number.isFinite(v)) problems.push('回報格式無效');}
    for (const url of [f.sourceUrl,f.fundUrl].filter(Boolean)) {try {if(new URL(url).protocol!=='https:') problems.push('只接受 HTTPS 網址')}catch{problems.push('網址無效')}}
  }
  return [...new Set(problems)];
}
// AVA presentation grouping, not an official MPFA three-tier classification.
export function simplifiedRisk(fund) {
  const level=String(fund?.officialRisk??'').trim();
  return /^[1-7]$/.test(level)?(Number(level)<=2?'保守':Number(level)<=4?'中性':'進取'):null;
}
export function sortedFunds(funds, {provider='',scheme='',category='',risk='',period='1',type='annualized',sort='return'}={}) {
  return funds.filter(f=>(!provider||f.providerId===provider)&&(!scheme||f.schemeId===scheme)&&(!category||f.category===category)&&(!risk||simplifiedRisk(f)===risk)).slice().sort((a,b)=>{
    const value=f=>['1m','3m'].includes(period)?(f.shortTerm?.[period]??null):f.returns?.[type]?.[period]; const x=sort==='fer'?a.fer:value(a), y=sort==='fer'?b.fer:value(b);
    if(x==null&&y==null) return a.name.localeCompare(b.name,'zh-HK'); if(x==null)return 1;if(y==null)return -1;
    return sort==='fer'?x-y:y-x;
  });
}

// Compare compatible source prices; unknown adjustments remain unavailable.
export function shortReturn(latest, earlier, months, between=[]) {
  if (![1,3].includes(months)||!latest||!earlier) return null;
  if(!latest.methodologyId||latest.methodologyId!==earlier.methodologyId||!latest.fundKey||latest.fundKey!==earlier.fundKey||!latest.currency||latest.currency!==earlier.currency) return null;
  const adjusted=latest.methodologyId==='total-return-adjusted';
  if(!Number.isFinite(latest.price)||!Number.isFinite(earlier.price)||latest.price<=0||earlier.price<=0)return null;
  if(!Object.hasOwn(latest,'fundClassId')||!Object.hasOwn(earlier,'fundClassId')||latest.fundClassId!==earlier.fundClassId)return null;
  if(!latest.sourceUrl||!earlier.sourceUrl)return null;
  for(const x of [latest,earlier]){if(!/^\d{4}-\d{2}-\d{2}$/.test(x.date||''))return null;const d=new Date(x.date+'T00:00:00Z');if(Number.isNaN(d.valueOf())||d.toISOString().slice(0,10)!==x.date)return null;}
  const [ly,lm]=latest.date.split('-').map(Number),[ey,em]=earlier.date.split('-').map(Number);
  if((ly-ey)*12+lm-em!==months)return null;
  // Raw NAV is not an official performance measure where relevant fees are
  // deducted through member units (MPF PPS B12/C6), including within the window.
  if(!adjusted){
    if(latest.methodologyId!=='raw-nav-no-unit-deduction'||!Array.isArray(between)||between.length!==months-1)return null;
    const seen=new Set();
    for(const row of [earlier,...between,latest]){
      if(!row||row.methodologyId!==latest.methodologyId||row.fundClassId!==latest.fundClassId||row.fundKey!==latest.fundKey||row.currency!==latest.currency||!row.sourceUrl)return null;
      if(row.distributionAdjustment!==0||row.unitAdjustment!==0||row.memberUnitDeductionAdjustment!==0)return null;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date||''))return null;
      const date=new Date(row.date+'T00:00:00Z');if(Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==row.date)return null;
      const [y,m]=row.date.split('-').map(Number),offset=(y-ey)*12+m-em;if(offset<0||offset>months||seen.has(offset))return null;seen.add(offset);
    }
  }
  return (latest.price/earlier.price-1)*100;
}
