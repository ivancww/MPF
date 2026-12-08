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
