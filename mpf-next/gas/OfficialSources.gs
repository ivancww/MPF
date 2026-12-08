/* Source discovery only; no private data is activated or published. */
const MPF_PRICE_INDEX = 'https://www.mpfa.org.hk/en/info-centre/fund-information/monthly-fund-price/monthly-unit-prices-of-mpf-constituent-funds';
const MPF_FUND_TABLE = 'https://mfp.mpfa.org.hk/tch/mpp_list.jsp';
function mpfFetchOfficialText_(url) {
  if (url !== MPF_PRICE_INDEX && url !== MPF_FUND_TABLE) throw Error('Unapproved source URL');
  const response = UrlFetchApp.fetch(url, {muteHttpExceptions:true, followRedirects:false});
  if (response.getResponseCode() !== 200) throw Error('Official source HTTP '+response.getResponseCode());
  return response.getContentText();
}
// Filenames are candidates only; their content and dates must be independently verified.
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
function mpfConvertOfficialPriceFile_(url) {
  const candidates=mpfDiscoverPriceFiles_(mpfFetchOfficialText_(MPF_PRICE_INDEX));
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

// Source cells are staged for later reconciliation, not published. The heading
// date is not an asserted actual dealing date or a total-return adjustment.
function mpfParsePriceWorkbook_(cells, month, sourceUrl) {
  if (!Array.isArray(cells) || cells.length<8 || !/^\d{4}-\d{2}$/.test(month || '')) throw Error('Invalid price workbook');
  if (!String(cells[0][0]||'').startsWith('Monthly Unit Prices of MPF Constituent Funds')) throw Error('Invalid price workbook title');
  const match=String((cells[4]||[])[3]||'').match(/as at\s+(\d{2})\.(\d{2})\.(\d{4})/i);
  if (!match) throw Error('Price heading date missing');
  const date=match[3]+'-'+match[2]+'-'+match[1];
  if (!mpfDate_(date) || date.slice(0,7)!==month) throw Error('Price heading month mismatch');
  const text=x=>String(x==null?'':x).trim().replace(/\s+/g,' ');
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
    records.push({trusteeEn,trusteeZh,schemeEn,schemeZh,fundEn,fundZh,price:row[3],currency:null,headingDate:date,actualPriceDate:null,notes:text(row[4]),sourceUrl,identityVerified:false,adjustmentVerified:false});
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
