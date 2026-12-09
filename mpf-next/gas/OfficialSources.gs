/* Source discovery only; no private data is activated or published. */
const MPF_PRICE_INDEX = 'https://www.mpfa.org.hk/en/info-centre/fund-information/monthly-fund-price/monthly-unit-prices-of-mpf-constituent-funds';
const MPF_FUND_TABLE = 'https://mfp.mpfa.org.hk/tch/mpp_list.jsp';
function mpfFetchOfficialText_(url) {
  if (url !== MPF_PRICE_INDEX && url !== MPF_FUND_TABLE) throw Error('Unapproved source URL');
  const response = UrlFetchApp.fetch(url, {muteHttpExceptions:true, followRedirects:false});
  if (response.getResponseCode() !== 200) throw Error('Official source HTTP '+response.getResponseCode());
  return response.getContentText();
}
// Dates in filenames are checked against the workbook heading.
function mpfDiscoverPriceFiles_(html) {
  if (typeof html !== 'string') throw Error('Missing price index');
  const re=/href\s*=\s*["']((?:https:\/\/www\.mpfa\.org\.hk)?\/en\/-\/media\/files\/information-centre\/fund-information\/monthly-fund-price\/consolidated_list_for_([a-z]{3})_(\d{2})_read_only\.xls)["']/gi;
  const months={jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12'};
  const seen=new Set(), files=[]; let m;
  while ((m=re.exec(html))) {
    const month=months[m[2].toLowerCase()]; if (!month) continue;
    const url=m[1].startsWith('/')?'https://www.mpfa.org.hk'+m[1]:m[1];
    if (seen.has(url)) continue; seen.add(url);
    files.push({month:'20'+m[3]+'-'+month,url:url});
  }
  return files.sort((a,b)=>b.month.localeCompare(a.month));
}
function mpfInspectOfficialSources() {
  const files=mpfDiscoverPriceFiles_(mpfFetchOfficialText_(MPF_PRICE_INDEX));
  if (!files.length) throw Error('No recognised official price links; inspect source format');
  const table=mpfFetchOfficialText_(MPF_FUND_TABLE);
  if (!table.trim()) throw Error('Empty official fund table');
  return {priceCandidates:files, fundTableCharacters:table.length, targetMonth:mpfTarget_(new Date())};
}

// Convert a file that was actually linked by the official index. This helper
// returns source cells for validation only; it never publishes a snapshot.
// Requires Advanced Drive service v3. The temporary converted file is removed.
function mpfConvertOfficialPriceFile_(url, knownCandidates) {
  const candidates=knownCandidates||mpfDiscoverPriceFiles_(mpfFetchOfficialText_(MPF_PRICE_INDEX));
  if (!candidates.some(item=>item.url===url)) throw Error('Price URL not in official index');
  const response=UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:false});
  if(response.getResponseCode()!==200) throw Error('Price download HTTP '+response.getResponseCode());
  const blob=response.getBlob(), bytes=blob.getBytes();
  const signature=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];
  if(bytes.length<8 || bytes.length>12*1024*1024 || signature.some((v,i)=>(bytes[i]&255)!==v)) throw Error('Invalid XLS payload');
  if(typeof Drive==='undefined' || !Drive.Files || !Drive.Files.create || !Drive.Files.remove) throw Error('Advanced Drive v3 is required');
  let id;
  try {
    blob.setContentType('application/vnd.ms-excel');
    const created=Drive.Files.create({name:'AVA MPF temporary source conversion',mimeType:'application/vnd.google-apps.spreadsheet'},blob,{fields:'id'});
    id=created && created.id;if(!id) throw Error('Conversion did not return a file ID');
    const book=SpreadsheetApp.openById(id), sheets=book.getSheets();
    if(!sheets.length) throw Error('Converted workbook has no worksheets');
    const tab=sheets[0], rowCount=tab.getLastRow(), columnCount=tab.getLastColumn();
    if(rowCount<8 || rowCount>5000 || columnCount<5 || columnCount>50) throw Error('Unexpected workbook dimensions');
    const values=tab.getRange(1,1,rowCount,5).getValues();
    if(!String(values[0][0]).startsWith('Monthly Unit Prices of MPF Constituent Funds')) throw Error('Unexpected workbook title');
    return values;
  } finally {
    if(id) Drive.Files.remove(id);
  }
}

// The current standard heading quotes HK-dollar prices at its stated date.
// Note 2 (weekly dealing) is an explicit exception: row-specific date is unknown.
// Neither heading nor NAV basis establishes a dividend or unit-split adjustment.
function mpfParsePriceWorkbook_(cells, month, sourceUrl) {
  if (!Array.isArray(cells) || cells.length<8 || !/^\d{4}-\d{2}$/.test(month || '')) throw Error('Invalid price workbook');
  if (!String(cells[0][0]||'').startsWith('Monthly Unit Prices of MPF Constituent Funds')) throw Error('Invalid price workbook title');
  const match=String((cells[4]||[])[3]||'').match(/as at\s+(\d{2})\.(\d{2})\.(\d{4})/i);
  if (!match) throw Error('Price heading date missing');
  const date=match[3]+'-'+match[2]+'-'+match[1];
  if (!mpfDate_(date) || date.slice(0,7)!==month) throw Error('Price heading month mismatch');
  const text=x=>String(x==null?'':x).trim().replace(/\s+/g,' ');
  const currency=/^(?:\(\s*)?(?:HK\$|HKD)(?:\s*\))?$/i.test(text((cells[6]||[])[3]))?'HKD':null;
  let trusteeEn='',trusteeZh='',schemeEn='',schemeZh=''; const records=[],seen=new Set(),issues=[];
  for(let i=7;i<cells.length;i++) {
    const row=cells[i]||[], next=cells[i+1]||[];
    if (/^note:/i.test(text(row[0]))) break;
    if(typeof row[3]!=='number') continue;
    if(!Number.isFinite(row[3]) || row[3]<=0) throw Error('Invalid price at row '+(i+1));
    if(text(row[0])) {trusteeEn=text(row[0]);trusteeZh=text(next[0]);}
    if(text(row[1])) {schemeEn=text(row[1]);schemeZh=text(next[1]);}
    const fundEn=text(row[2]),fundZh=text(next[2]);
    if (![trusteeEn,schemeEn,fundEn].every(Boolean)) {issues.push({row:i+1,code:'MISSING_IDENTITY'});continue;}
    if(!schemeZh||!fundZh)issues.push({row:i+1,code:'MISSING_TRANSLATION'});
    const key=JSON.stringify([trusteeEn,trusteeZh,schemeEn,schemeZh,fundEn,fundZh]);
    if(seen.has(key)) throw Error('Duplicate price identity');seen.add(key);
    const notes=text(row[4]), tags=notes.toLowerCase().split(/[,;、\s]+/).filter(Boolean);
    const priceBasis=tags.includes('3b')||tags.includes('3c')?'bid-offer':tags.includes('3a')?'nav-per-unit':null;
    const actualPriceDate=currency&&priceBasis&&!tags.includes('2')?date:null;
    records.push({trusteeEn,trusteeZh,schemeEn,schemeZh,fundEn,fundZh,price:row[3],currency,headingDate:date,actualPriceDate,priceBasis,notes,sourceUrl});
  }
  if(!records.length) throw Error('No numeric price records');
  return {month,headingDate:date,records,issues};
}

// Join only unambiguous scheme/fund names; a name match is a candidate, not
// proof of fund-class identity or a basis for publishing investment returns.
function mpfMatchPriceCandidates_(prices, funds) {
  const norm = value => String(value == null ? '' : value).normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const key = (scheme, fund) => JSON.stringify([norm(scheme), norm(fund)]);
  const index = new Map();
  funds.forEach(f => {
    if (!norm(f.scheme) || !norm(f.name) || !f.fundId) return;
    const k = key(f.scheme, f.name), matches = index.get(k) || [];
    matches.push(f); index.set(k, matches);
  });
  return prices.map(p => {
    const matches = index.get(key(p.schemeZh, p.fundZh)) || [];
    return {price:p, status:matches.length === 1 ? 'candidate' : matches.length ? 'ambiguous' : 'unmatched', fundId:matches.length === 1 ? matches[0].fundId : null};
  });
}
