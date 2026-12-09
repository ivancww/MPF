// Development-only browser smoke test. Never deploys data or calls live GAS.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url), source='https://mfp.mpfa.org.hk/tch/mpp_list.jsp';
const bundle=await readFile(new URL('gas-bundle/Code.gs',root),'utf8');
const tabs=new Map();
const ctx=vm.createContext({
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='MPF_SHEET_ID'?'in-memory':null})},
  SpreadsheetApp:{openById:()=>({getSheetByName:n=>({getDataRange:()=>({getValues:()=>[[],...(tabs.get(n)||[])]})})})},
  Utilities:{DigestAlgorithm:{SHA_256:'SHA-256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>[...createHash('sha256').update(s).digest()]},
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
});
vm.runInContext(bundle,ctx);
ctx.mpfAppendUniqueRows_=(n,h,rows)=>{tabs.set(n,rows);return rows.length};
function fixture() {
  const names=['測試基金甲','測試基金乙','測試基金丙','測試基金丁','測試基金戊'];
  return '最新資料截至2026年10月31日'+names.map((name,i)=>{
    const id=1000+i, scheme='SCH'+(10+Math.floor(i/2)), trustee='測試受託人'+(i<4?'甲':'乙');
    const cells=[`<input name="sortlist_checkbox" value="${id}">`,'測試計劃'+scheme,`<a href="/?schId=${scheme}">資料</a>`,name,`<div title="${trustee}">${trustee}</div>`,'股票','01-04-2017','1,200','4','0.9','1.5','2','n.a.','4','1.5','6','n.a.','8',`<input cfid="${id}">`];
    return '<tr class="wr">'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
  }).join('');
}
let origin='synthetic fixture', raw=fixture();
try {
  const r=await fetch(source,{signal:AbortSignal.timeout(18000)});
  if(r.ok){const text=await r.text();if(text.includes('最新資料截至')&&text.includes('sortlist_checkbox')){raw=text;origin='live public MPFA HTML'}}
} catch(e){console.log('Live MPFA HTML unavailable on CI runner:',e.message)}
const parsed=ctx.mpfParseFundTable_(raw);
ctx.mpfImportFundTable_(parsed);
const response=ctx.mpfPublicFundDataset(), all=response.dataset.funds;
assert.ok(all.length>=5);
assert.ok(response.dataset.expectedProviderCount>1);
assert.ok(all.every(f=>f.fundUrl?.startsWith('https://mfp.mpfa.org.hk/')));
if(origin==='live public MPFA HTML')assert.ok(all.length>300);
console.log(JSON.stringify({origin,funds:all.length,trustees:response.dataset.expectedProviderCount,referenceDate:response.dataset.referenceDate}));
const entry=new Set(['index.html','app.mjs','core.mjs','config.mjs','release.mjs','official-data.mjs','private-data.mjs','release.json','manifest.webmanifest','sw.js','tokens.css','components.css','style.css','icon-192.png','icon-512.png']);
const types={html:'text/html; charset=utf-8',mjs:'text/javascript',js:'text/javascript',css:'text/css',png:'image/png',json:'application/json',webmanifest:'application/manifest+json'};
const rpc='<script>const run={withSuccessHandler:s=>({withFailureHandler:f=>({mpfPublicFundDataset:()=>fetch("/rpc",{cache:"no-store"}).then(r=>r.json()).then(s,f)})})};window.google={script:{run}};</script>';
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(path==='rpc'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(response));return}
  if(!entry.has(path)){res.writeHead(404);res.end();return}
  try{let bytes=await readFile(new URL(path,root));if(path==='index.html')bytes=bytes.toString().replace('</head>',rpc+'</head>');res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]});res.end(bytes)}
  catch{res.writeHead(500);res.end()}
});
await new Promise((resolve,reject)=>{server.on('error',reject);server.listen(0,'127.0.0.1',resolve)});
let browser;
try{
  browser=await chromium.launch({headless:true,channel:'chrome'});
  for (const [name,viewport] of [['iPad',{width:1024,height:768}],['phone',{width:390,height:844}],['HONOR unfolded',{width:768,height:900}]]){
    const context=await browser.newContext({viewport}), page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.getByRole('button',{name:'基金表現及對比 →'}).click();
    await page.locator('.fund').first().waitFor();
    assert.equal(await page.locator('.fund').count(),all.length);
    assert.equal(await page.locator('#period').inputValue(),'1');
    assert.match(await page.locator('.fund .metrics b').first().innerText(),/%/);
    const pick=all.find(f=>all.filter(x=>x.providerId===f.providerId&&x.schemeId===f.schemeId).length>=2);
    await page.locator('#provider').selectOption(pick.providerId);
    await page.locator('#scheme').selectOption(pick.schemeId);
    assert.equal(await page.locator('.fund').count(),all.filter(x=>x.providerId===pick.providerId&&x.schemeId===pick.schemeId).length);
    await page.locator('.fund input[type=checkbox]').nth(0).check();
    await page.locator('.fund input[type=checkbox]').nth(1).check();
    await page.locator('#compare').click();
    assert.equal(await page.locator('#comparison thead tr th, #comparison table tr:first-child th').count(),3);
    await page.locator('#period').selectOption('1m');
    assert.equal(await page.locator('#type').isDisabled(),true);
    assert.match(await page.locator('.fund .metrics b').first().innerText(),/—/);
    await page.locator('#home').click();
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:12000});
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'讓強積金管理更清晰'}).waitFor();
    assert.deepEqual(errors,[]);
    console.log(name+': data, filters, compare, unavailable short return, offline shell PASS');
    await context.close();
  }
} finally {if(browser)await browser.close();server.close()}
