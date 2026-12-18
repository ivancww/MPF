// Development-only browser smoke test. Never deploys data or calls live GAS.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url), webRoot=process.env.MPF_ROOT_RELEASE==='1'?new URL('../../',import.meta.url):root, source='https://mfp.mpfa.org.hk/tch/mpp_list.jsp';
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
  const names=['北美股票測試基金','測試基金乙','測試基金丙','測試基金丁','測試基金戊'];
  return '最新資料截至2026年10月31日'+names.map((name,i)=>{
    const id=1000+i, scheme='SCH'+(10+Math.floor(i/2)), trustee='測試受託人'+(i<4?'甲':'乙');
    const cells=[`<input name="sortlist_checkbox" value="${id}">`,'測試計劃'+scheme,`<a href="/?schId=${scheme}">資料</a>`,name,`<div title="${trustee}">${trustee}</div>`,'股票','01-04-2017','1,200','4','0.9','1.5','2','n.a.','4','1.5','6','n.a.','8',`<input cfid="${id}">`];
    return '<tr class="wr">'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
  }).join('');
}
let origin='synthetic fixture', raw=fixture();
try {
  if(process.env.MPF_ROOT_RELEASE==='1')throw Error('Root release smoke uses local fixture');
  const r=await fetch(source,{signal:AbortSignal.timeout(18000)});
  if(r.ok){const text=await r.text();if(text.includes('最新資料截至')&&text.includes('sortlist_checkbox')){raw=text;origin='live public MPFA HTML'}}
} catch(e){console.log('Live MPFA HTML unavailable on CI runner:',e.message)}
const parsed=ctx.mpfParseFundTable_(raw);
ctx.mpfImportFundTable_(parsed);
const response=ctx.mpfPublicFundDataset(), all=response.dataset.funds;
assert.ok(all.length>=5);
assert.ok(response.dataset.expectedProviderCount>1);
assert.ok(all.every(f=>f.fundUrl?.startsWith('https://mfp.mpfa.org.hk/')));
if(origin==='live public MPFA HTML'){assert.ok(all.length>300);assert.ok(all.filter(f=>f.providerId.startsWith('MPFA-TRUSTEE:')).length/all.length>0.8)}
else {assert.equal(response.dataset.expectedProviderCount,2);assert.ok(all.every(f=>f.providerId.startsWith('MPFA-TRUSTEE:')));}
console.log(JSON.stringify({origin,funds:all.length,trustees:response.dataset.expectedProviderCount,referenceDate:response.dataset.referenceDate}));
const entry=new Set(['index.html','app.mjs','core.mjs','config.mjs','release.mjs','official-data.mjs','private-data.mjs','user-edit.mjs','admin.mjs','ava-admin-connector.mjs','release.json','manifest.webmanifest','sw.js','tokens.css','components.css','style.css','icon-192.png','icon-512.png']);
const types={html:'text/html; charset=utf-8',mjs:'text/javascript',js:'text/javascript',css:'text/css',png:'image/png',json:'application/json',webmanifest:'application/manifest+json'};
const rpc='<script>const run={withSuccessHandler:s=>({withFailureHandler:f=>({mpfPublicFundDataset:()=>fetch("/rpc",{cache:"no-store"}).then(r=>r.json()).then(s,f)})})};window.google={script:{run}};</script>';
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(path==='rpc'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(response));return}
  if(!entry.has(path)){res.writeHead(404);res.end();return}
  try{let bytes=await readFile(new URL(path,webRoot));if(path==='index.html')bytes=bytes.toString().replace('</head>',rpc+'</head>');res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]});res.end(bytes)}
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
    // Exercise the six-stage conversation, age validation, state transfer, and reset.
    await page.locator('#start').click();
    await page.locator('#age').fill('40');await page.locator('#start').fill('45');await page.locator('#retire').fill('65');
    await page.locator('#next').click();assert.match(await page.locator('#age-error').innerText(),/不能大於/);
    await page.locator('#start').fill('20');await page.locator('#customer-assets').fill('100000');
    assert.match(await page.locator('#timeline').innerText(),/已工作：20 年/);
    assert.ok(Math.abs(await page.locator('.timeline-worked').evaluate(e=>parseFloat(e.style.width))-20/45*100)<0.001);
    await page.locator('#next').click();await page.locator('.expectation').first().click();await page.locator('.expectation').first().click();
    assert.equal(await page.locator('.expectation').first().getAttribute('aria-pressed'),'false');await page.locator('#next').click();
    await page.locator('#open-funds').click();await page.locator('.fund').first().waitFor();await page.locator('.fund input[type=checkbox]').first().check();await page.locator('#home').click();
    await page.locator('#next').click();await page.locator('#monthly-net').fill('1000');await page.locator('#net-a').fill('0');await page.locator('#net-b').fill('-2');
    assert.match(await page.locator('#net-result').innerText(),/HK\$ 400,000/);
    let width=await page.locator('.comparison-bar span').first().evaluate(e=>parseFloat(e.style.width));assert.equal(width,100);
    await page.locator('#net-b').fill('3');assert.ok(await page.locator('.comparison-bar span').last().evaluate(e=>parseFloat(e.style.width))===100);
    await page.locator('#chart-year').fill('10');assert.match(await page.locator('#chart-detail').innerText(),/第 10 年/);
    await page.locator('#open-transfer').click();assert.equal(await page.locator('#assets').inputValue(),'100000');assert.equal(await page.locator('#monthly').inputValue(),'1000');assert.equal(await page.locator('#years').inputValue(),'25');
    await page.locator('#gross').fill('7');await page.locator('#mode').selectOption('different');await page.locator('#gross-aia').fill('2');
    await page.locator('#existing .fund-select').first().selectOption({index:1});await page.locator('#home').click();
    await page.locator('#open-transfer').click();assert.equal(await page.locator('#gross').inputValue(),'7');assert.equal(await page.locator('#mode').inputValue(),'different');assert.notEqual(await page.locator('#existing .fund-select').first().inputValue(),'');
    await page.locator('#home').click();await page.locator('#next').click();await page.locator('#next').click();assert.match(await page.locator('#page').innerText(),/距離預計退休/);
    await page.locator('#prev').click();await page.locator('#prev').click();assert.equal(await page.locator('#net-b').inputValue(),'3');
    await page.locator('#reset-customer').click();assert.equal(await page.locator('#age').inputValue(),'');assert.equal(await page.locator('#customer-assets').inputValue(),'');
    await page.locator('#next').click();assert.equal(await page.locator('[aria-pressed=true]').count(),0);await page.locator('#next').click();
    await page.locator('#open-funds').click();assert.equal(await page.locator('.fund input:checked').count(),0);await page.locator('#home').click();
    await page.locator('#next').click();assert.equal(await page.locator('#monthly-net').inputValue(),'');assert.equal(await page.locator('#net-a').inputValue(),'');
    await page.locator('#home').click();await page.locator('#home').click();await page.locator('#home').click();await page.locator('#home').click();
    console.log(name+': six stages, validation, state, reset and simulations PASS');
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
    assert.equal(await page.locator('#comparison .compare-grid .fund').count(),2);
    const comparisonRefresh=page.waitForResponse(r=>r.url().endsWith('/rpc'));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await comparisonRefresh;await page.waitForTimeout(100);
    assert.equal(await page.locator('#comparison .compare-grid .fund').count(),2);
    await page.locator('#clear-filters').click();
    await page.locator('#fund-search').fill('北美');
    assert.ok(await page.locator('.fund').count()>0);
    assert.equal(await page.locator('#selected-funds .chip').count(),2);
    await page.locator('#clear-filters').click();
    await page.locator('#period').selectOption('1m');
    assert.equal(await page.locator('#type').isDisabled(),true);
    assert.match(await page.locator('.fund .metrics b').first().innerText(),/—/);
    await page.locator('#home').click();
    await page.getByRole('button',{name:'轉入 AIA 的潛在效果 →'}).click();
    await page.locator('#assets').fill('234567');
    const refresh=page.waitForResponse(r=>r.url().endsWith('/rpc'));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await refresh;await page.waitForTimeout(100);
    assert.equal(await page.locator('#assets').inputValue(),'234567');
    await page.locator('#home').click();
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:12000});
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'讓強積金管理更清晰'}).waitFor();
    await page.locator('#start').click();await page.locator('#age').fill('40');await page.locator('#start').fill('20');await page.locator('#retire').fill('65');await page.locator('#customer-assets').fill('100000');await page.locator('#next').click();await page.locator('#next').click();await page.locator('#next').click();await page.locator('#monthly-net').fill('100');await page.locator('#net-a').fill('0');await page.locator('#net-b').fill('-2');assert.match(await page.locator('#net-result').innerText(),/HK\$ 130,000/);
    assert.deepEqual(errors,[]);
    console.log(name+': data, filters, compare, unavailable short return, offline shell PASS');
    await context.setOffline(false);
    const base='http://127.0.0.1:'+server.address().port;
    const methods=[];page.on('request',r=>methods.push(r.method()));
    await page.goto(base+'/?avaEntry=user');
    await page.getByText('編輯模式',{exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'← 返回 AVA'}).isVisible(),false);
    await page.locator('#header-toggle').click();
    assert.equal(await page.getByRole('link',{name:'← 返回 AVA'}).isVisible(),true);
    await page.locator('#header-toggle').click();
    await page.getByLabel('編輯 強積金介紹補充（自訂）').fill('本機測試 <img src=x>');
    await page.locator('#start').click();await page.getByLabel('編輯 旅程第 1 頁補充（自訂）').fill('旅程本機提示');await page.locator('#home').click();
    await page.getByRole('button',{name:'持續管理服務 →'}).click();
    await page.getByLabel('編輯 持續服務補充（自訂）').fill('跟進提示');
    await page.getByRole('button',{name:'預覽',exact:true}).click();
    assert.equal(await page.locator('[data-mpf-user-note]').count(),0);
    await page.getByText('跟進提示',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('ava-mpf-user-notes-v1')),null);
    await page.getByRole('button',{name:'返回編輯'}).click();
    assert.equal(await page.getByLabel('編輯 持續服務補充（自訂）').inputValue(),'跟進提示');
    await page.getByRole('button',{name:'儲存修改'}).click();
    await page.getByText('儲存成功，只儲存於此裝置。',{exact:true}).waitFor();
    await page.goto(base+'/?avaEntry=frontend');
    await page.getByText('本機測試 <img src=x>',{exact:true}).waitFor();
    assert.equal(await page.locator('img[src=x]').count(),0);
    assert.equal(await page.getByRole('button',{name:'預覽',exact:true}).isVisible(),false);
    await page.locator('#start').click();await page.getByText('旅程本機提示',{exact:false}).waitFor();await page.locator('#home').click();
    await page.goto(base+'/?avaEntry=user');
    await page.getByLabel('編輯 強積金介紹補充（自訂）').fill('不保留此修改');
    await page.getByRole('button',{name:'取消修改'}).click();
    await page.getByRole('button',{name:'繼續編輯'}).click();
    assert.equal(await page.getByLabel('編輯 強積金介紹補充（自訂）').inputValue(),'不保留此修改');
    await page.getByRole('button',{name:'取消修改'}).click();
    await page.getByRole('button',{name:'放棄修改'}).click();
    await page.getByText('本機測試 <img src=x>',{exact:true}).waitFor();
    await page.goto(base+'/?avaEntry=admin');
    await page.getByRole('heading',{name:'管理授權未完成'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'儲存修改'}).isVisible(),false);
    assert.equal(methods.includes('POST'),false);
    assert.deepEqual(errors,[]);
    console.log(name+': User Edit/Preview, literal text, Save Local/reload, Cancel and denied Admin PASS');
    await context.close();
  }
  // Simulated AVA browser-bound session: no live Admin writes are performed.
  const adminContext=await browser.newContext(),adminPage=await adminContext.newPage();
  const expiry=new Date(Date.now()+60000).toISOString(), ticket='test-ticket', nonce='test-nonce';
  await adminContext.addInitScript(({expiry,ticket,nonce})=>{window.name='ava-admin-session-v1:'+JSON.stringify({type:'ava-admin-session-context',appId:'mpf',launchTicket:ticket,launchNonce:nonce,browserProof:'test-browser-proof',expiresAt:expiry,contract:'ava-admin-session-v1'});},{expiry,ticket,nonce});
  let published={};
  await adminPage.route('https://script.google.com/macros/**',async route=>{
   const request=JSON.parse(route.request().postData()||'{}');let body;
   if(request.action==='exchangeAdminSession')body={success:true,appId:'mpf',contract:'ava-admin-session-v1',adminSessionProof:'test-proof',expiresAt:expiry};
   else if(request.adminSessionProof!=='test-proof')body={success:false};
   else if(request.action==='getPresentation')body={success:true,presentation:published};
   else if(request.action==='publishPresentation'){published=request.changes;body={success:true,presentation:published};}
   else if(request.action==='refreshFundData')body={success:true,result:{ok:true}};
   else body={success:false};
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await adminPage.goto('http://127.0.0.1:'+server.address().port+'/?avaEntry=admin&avaAdminLaunch='+ticket+'&avaAdminLaunchNonce='+nonce);
  await adminPage.getByRole('heading',{name:'AVA MPF 管理'}).waitFor();
  await adminPage.locator('[data-field="home.intro"]').fill('展示內容測試');await adminPage.locator('[data-field="journey.0"]').fill('旅程標題測試');await adminPage.getByRole('button',{name:'預覽',exact:true}).click();
  await adminPage.getByText('展示內容測試',{exact:true}).waitFor();await adminPage.getByRole('button',{name:'返回編輯'}).click();
  await adminPage.getByRole('button',{name:'儲存並發布'}).click();await adminPage.getByText('已儲存並發布。').waitFor();assert.equal(published['home.intro'],'展示內容測試');assert.equal(published['journey.0'],'旅程標題測試');
  await adminPage.getByRole('button',{name:'更新基金資料'}).click();await adminPage.getByText('更新完成。').waitFor();
  await adminContext.close();console.log('Simulated AVA Admin exchange, preview, publish and refresh PASS');
  // A newer release must keep the mandatory-update dialog open on Escape.
  const updateContext=await browser.newContext(), updatePage=await updateContext.newPage();
  const currentRelease=JSON.parse(await readFile(new URL('release.json',webRoot),'utf8'));
  const upgrade=currentRelease.version.split('.').map(Number);upgrade[0]++;upgrade[1]=0;upgrade[2]=0;const nextVersion=upgrade.join('.');
  await updatePage.route('**/release.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:nextVersion,notes:['測試更新']})}));
  await updatePage.goto('http://127.0.0.1:'+server.address().port);
  await updatePage.getByText('必須更新至 v'+nextVersion,{exact:true}).waitFor();
  await updatePage.keyboard.press('Escape');
  assert.equal(await updatePage.locator('#release-dialog').evaluate(d=>d.open),true);
  await updateContext.close();console.log('Mandatory-update dialog rejects dismissal PASS');
  const platformContext=await browser.newContext(), platformPage=await platformContext.newPage();
  await platformContext.addInitScript(()=>{localStorage.setItem('ava-mpf-observed-release','1.0.1');localStorage.setItem('ava:mpf:observed-release','1.0.1')});
  await platformPage.goto('http://127.0.0.1:'+server.address().port);await platformPage.getByRole('heading',{name:'更新通知 v'+currentRelease.version}).waitFor();await platformPage.getByRole('button',{name:'知道了'}).click();assert.equal(await platformPage.evaluate(()=>localStorage.getItem('ava:mpf:observed-release')),currentRelease.version);await platformContext.close();console.log('Platform observed-release notification contract PASS');
} finally {if(browser)await browser.close();server.close()}
