import {startAdmin} from './admin.mjs';
import {createUserEdit} from './user-edit.mjs';
import {readOfficialDataset} from './official-data.mjs';
import { startRelease } from './release.mjs';
import { PUBLIC_DATA_URL } from './config.mjs';
import {previousMonth,weightedFer,simulate,periodStatus,validateDataset,sortedFunds,simplifiedRisk} from './core.mjs';
const page=document.querySelector('#page'), back=document.querySelector('#back');
let dataset=null, chosen=[], journey=0, filter={}, guided=false, currentPage='home', dataNotice='尚未接入基金資料';
const blankCustomer=()=>({age:'',start:'',retire:'',assets:'',expectations:[],monthly:'',netA:'',netB:''});
let customer=blankCustomer(), portfolio=null;
function resetCustomer(){customer=blankCustomer();portfolio=null;chosen=[];filter={};journey=0;guided=true;route('guide')}
function savePortfolio(){if(currentPage!=='transfer'||!page.querySelector('#existing-provider'))return;portfolio={};for(const id of ['existing-provider','existing-scheme','aia-scheme','assets','monthly','years','mode','gross','gross-aia'])portfolio[id]=page.querySelector('#'+id).value;for(const side of ['existing','aia'])portfolio[side]=[...page.querySelectorAll('#'+side+' .portfolio-row')].map(row=>({fund:row.querySelector('.fund-select').value,weight:row.querySelector('.weight').value}));portfolio.calculated=!!page.querySelector('#result h2')}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fundKey=f=>JSON.stringify([f.providerId,f.schemeId,f.fundId,f.fundClassId||'']);
const pct=n=>Number.isFinite(n)?`${n.toFixed(2)}%`:'—', money=n=>Number.isFinite(n)?'HK$ '+Math.round(n).toLocaleString('en-HK'):'—';
const selectedReturn=f=>['1m','3m'].includes(filter.period)?(f.shortTerm?.[filter.period]??null):f.returns?.[filter.type||'annualized']?.[filter.period||'1'];
const option=(v,t)=>`<option value="${esc(v)}">${esc(t)}</option>`;
const label=(id,title,html)=>`<label class="field" for="${id}"><span>${title}</span>${html}</label>`;
const explanation=(number,title,text)=>`<div class="explain"><span class="step-badge">${number}</span><div><strong>${title}</strong><p>${text}</p></div></div>`;
const heading=t=>`<h1 tabindex="-1">${t}</h1>`;
function route(name){if(currentPage==='transfer')savePortfolio();currentPage=name;back.hidden=name==='home';window.scrollTo(0,0);({home,advantages,funds,transfer,service,guide}[name]||home)()}
const entry=new URLSearchParams(location.search).get('avaEntry');
const webStorage=key=>({getItem:name=>window[key].getItem(name),setItem:(name,value)=>window[key].setItem(name,value),removeItem:name=>window[key].removeItem(name)});
const userEdit=createUserEdit({entry,storage:webStorage('localStorage'),draftStorage:webStorage('sessionStorage'),document,window,render:()=>route(currentPage),escape:esc});
document.querySelector('#home').onclick=()=>{if(guided){if(currentPage!=='guide'){route('guide');return}if(journey>0){journey--;route('guide')}else{guided=false;route('home')}}else route('home')};
function home(){page.innerHTML=`<div class="panel"><p class="muted">AVA MPF</p>${heading('讓強積金管理更清晰')}<p>${esc(dataset?.presentation?.['home.intro']||'探索基金、比較選擇，規劃未來。')}</p>${userEdit.note('home.note')}<button class="primary" id="start">開始強積金探索</button> <button id="new-customer">新客戶：清除資料並開始</button></div><div class="grid"><button class="card" data-route="advantages">AIA 強積金優勢 →</button><button class="card" data-route="funds">基金表現及對比 →</button><button class="card" data-route="transfer">轉入 AIA 的潛在效果 →</button><button class="card" data-route="service">持續管理服務 →</button></div>`;page.querySelector('#start').onclick=()=>{journey=0;guided=true;route('guide')};page.querySelector('#new-customer').onclick=resetCustomer;page.querySelectorAll('[data-route]').forEach(x=>x.onclick=()=>route(x.dataset.route))}
const steps=['多年工作的成果','你期望如何管理強積金？','現有強積金安排','未來資產的潛在差異','AIA 強積金優勢','持續管理及個人化總結'];
const expectations=['希望資產有長期增長','希望減少不必要的費用','希望有人定期協助檢視','希望退休時有更多資產','其他'];
const numberValue=v=>v===''?null:Number(v);
function ageError(){const {age,start,retire}=customer;const a=numberValue(age),b=numberValue(start),c=numberValue(retire);if([a,b,c].some(x=>x!==null&&(!Number.isInteger(x)||x<0||x>120)))return '請輸入 0 至 120 的有效年齡。';if(a!==null&&b!==null&&b>a)return '開始工作年齡不能大於現時年齡。';if(a!==null&&c!==null&&c<a)return '預計退休年齡不能小於現時年齡。';if(b!==null&&c!==null&&b>c)return '開始工作年齡不能大於退休年齡。';return ''}
function yearsLeft(){return !ageError()&&customer.age!==''&&customer.retire!==''?Number(customer.retire)-Number(customer.age):null}
function nav(){return `<div class="actions journey-nav"><button id="reset-customer">新客戶：清除資料並開始</button>${journey?'<button id="prev">上一步</button>':''}${journey<5?'<button class="primary" id="next">下一步</button>':''}</div>`}
function guide(){window.scrollTo(0,0);guided=true;currentPage='guide';back.hidden=false;let body='';
if(journey===0){body=`<div class="filters">${label('age','現時年齡','<input id="age" type="number" min="0" max="120" step="1">')}${label('start','開始工作年齡','<input id="start" type="number" min="0" max="120" step="1">')}${label('retire','預計退休年齡','<input id="retire" type="number" min="0" max="120" step="1">')}${label('customer-assets','現有強積金資產（HK$）','<input id="customer-assets" type="number" min="0" step="any">')}</div><div id="timeline" class="timeline" aria-live="polite"></div><p id="age-error" class="error" role="alert"></p><p>這筆多年累積的資產，未來可以如何管理得更好？</p>`}
if(journey===1)body=`${explanation('01','先想退休時想得到甚麼','例如希望退休時有更多資產，或希望有人定期檢視。可多選，也可以略過。')}<div class="grid">${expectations.map((x,i)=>`<button class="card expectation" data-index="${i}" aria-pressed="${customer.expectations.includes(x)}">${['↗','◎','◷','◇','＋'][i]}　${x}</button>`).join('')}</div>`;
if(journey===2)body=`${explanation('02','看看現有基金如何表現','先找出你持有的基金，再比較相同時段的回報、風險及每年基金開支。')}<div class="journey-example"><strong>比較時留意</strong><p>回報反映過去表現 · FER 反映年度基金開支 · 風險級別反映波動程度</p></div><button class="primary" id="open-funds">查看及比較基金 →</button>`;
if(journey===3)body=`${explanation('03','用同一筆資產試算退休差距','輸入兩個假設年度淨回報，看看不同回報對退休資產的影響。')}<p class="muted">淨回報已反映費用，不會再扣 FER。結果並非預測或保證。</p><div class="filters">${label('monthly-net','每月供款（HK$）','<input id="monthly-net" type="number" min="0">')}${label('net-a','情景 A 假設年度淨回報（%）','<input id="net-a" type="number" step="0.1">')}${label('net-b','情景 B 假設年度淨回報（%）','<input id="net-b" type="number" step="0.1">')}</div><div id="net-result" aria-live="polite"></div><button id="open-transfer">查看現有組合與 AIA 總回報及 FER 比較 →</button>`;
if(journey===4)body=`${explanation('04','看看 AIA 的管理選擇','了解基金選擇、費用及可商議的跟進服務，再按需要比較。')}<div id="embedded-advantages"></div>`;
if(journey===5)body=`<div class="grid"><div class="card">現有強積金資產<br><strong>${customer.assets!==''?money(Number(customer.assets)):'未提供'}</strong></div><div class="card">距離預計退休<br><strong>${yearsLeft()===null?'未提供':yearsLeft()+' 年'}</strong></div><div class="card">管理期望<br><strong>${customer.expectations.length?customer.expectations.map(esc).join('、'):'未有選擇'}</strong></div></div><p>可商議的跟進：每月基金更新、市場變化跟進、定期檢視投資組合及 WhatsApp 跟進，實際安排有待確認。</p><p>強積金不是一次性的安排，而是持續多年的資產管理。</p><button id="open-service">準備 WhatsApp 跟進訊息 →</button>`;
page.innerHTML=`<p class="muted">探索 ${journey+1} / 6</p><div class="panel">${heading(esc(dataset?.presentation?.['journey.'+journey]||steps[journey]))}${body}${userEdit.note('journey.'+journey+'.note')}${nav()}</div>`;
page.querySelector('#reset-customer').onclick=resetCustomer;
page.querySelector('#prev')?.addEventListener('click',()=>{journey--;guide()});page.querySelector('#next')?.addEventListener('click',()=>{if(journey===0&&(ageError()||(customer.assets!==''&&(!Number.isFinite(Number(customer.assets))||Number(customer.assets)<0)))){page.querySelector('#age-error').textContent=ageError()||'請輸入有效資產金額。';return}journey++;guide()});
if(journey===0){for(const [id,key] of [['age','age'],['start','start'],['retire','retire'],['customer-assets','assets']]){const el=page.querySelector('#'+id);el.value=customer[key];el.oninput=()=>{customer[key]=el.value;if(portfolio){if(key==='assets')portfolio.assets=el.value;if(key==='age'||key==='retire')portfolio.years=yearsLeft()??''}drawTimeline()}}drawTimeline()}
page.querySelectorAll('.expectation').forEach(el=>el.onclick=()=>{let x=expectations[Number(el.dataset.index)];customer.expectations=customer.expectations.includes(x)?customer.expectations.filter(v=>v!==x):[...customer.expectations,x];el.setAttribute('aria-pressed',customer.expectations.includes(x))});
for(const [id,routeName] of [['open-funds','funds'],['open-transfer','transfer'],['open-service','service']])page.querySelector('#'+id)?.addEventListener('click',()=>route(routeName));
if(journey===3){for(const [id,key] of [['monthly-net','monthly'],['net-a','netA'],['net-b','netB']]){let el=page.querySelector('#'+id);el.value=customer[key];el.oninput=()=>{customer[key]=el.value;if(key==='monthly'&&portfolio)portfolio.monthly=el.value;drawNet()}}drawNet()}
if(journey===4){const target=page.querySelector('#embedded-advantages');target.innerHTML=`<div class="grid"><div class="card">◇ 基金選擇<p>可按目標及風險選擇基金；請比較官方資料。</p></div><div class="card">◎ 管理成本<p>各基金費用不同，請查看基金開支比率及條款。</p></div><div class="card">✦ 積金智「邦」手<p>服務及投資建議由第三方提供。</p><a href="https://www.aia.com.hk/content/dam/hk/zh-hk/pdf/aia-mpf-personal-account-leaflet-appendix-chi.pdf" target="_blank" rel="noopener">查看 AIA 官方資料</a></div><div class="card">◷ 專人持續管理<p>可商議定期檢視及跟進。</p></div></div>`}}
function drawTimeline(){const error=ageError();page.querySelector('#age-error').textContent=error;const worked=!error&&customer.age!==''&&customer.start!==''?Number(customer.age)-Number(customer.start):null,left=yearsLeft();const total=worked!==null&&left!==null?worked+left:0;const visual=worked!==null&&left!==null&&total>0?`<div class="timeline-segments" role="img" aria-label="已工作 ${worked} 年，距離退休 ${left} 年"><span class="timeline-worked" style="width:${worked/total*100}%"></span><span class="timeline-left" style="width:${left/total*100}%"></span></div><p>藍色：已工作　綠色：距離退休</p>`:'<p class="muted">輸入三個年齡後顯示比例。</p>';page.querySelector('#timeline').innerHTML=`<div class="timeline-track"><span>開始工作 ${customer.start!==''?esc(customer.start)+' 歲':'未提供'}</span><span>現在 ${customer.age!==''?esc(customer.age)+' 歲':'未提供'}</span><span>退休 ${customer.retire!==''?esc(customer.retire)+' 歲':'未提供'}</span></div>${visual}<p>已工作：${worked===null?'未能計算':worked+' 年'}　｜　距離退休：${left===null?'未能計算':left+' 年'}</p>`}
function drawNet(){const result=page.querySelector('#net-result'),years=yearsLeft();if(customer.assets===''||years===null||years<1||customer.monthly===''||customer.netA===''||customer.netB===''){result.innerHTML='<p>請先輸入資產、退休年期、供款及兩個假設回報（年期須至少一年）。</p>';return}try{const args={assets:Number(customer.assets),monthly:Number(customer.monthly),years,fee:0};let a=simulate({...args,gross:Number(customer.netA)}),b=simulate({...args,gross:Number(customer.netB)}),chartMax=Math.max(...a.points.map(x=>x.value),...b.points.map(x=>x.value),1),barMax=Math.max(a.value,b.value),line=ps=>ps.map((p,i)=>`${i/(ps.length-1)*1000},${200-p.value/chartMax*190}`).join(' ');result.innerHTML=`<p>現有資產：${money(args.assets)}　供款總額：${money(args.monthly*years*12)}　本金及供款：${money(a.principal)}</p><p>情景 A：${money(a.value)}　情景 B：${money(b.value)}　差額（B − A）：${money(b.value-a.value)}</p><svg class="chart" viewBox="0 0 1000 210" role="img" aria-label="兩個假設淨回報情景資產增長"><polyline points="${line(a.points)}" fill="none" stroke="#1e3a8a" stroke-width="4"/><polyline points="${line(b.points)}" fill="none" stroke="#0f766e" stroke-width="4"/></svg><label class="field">查看年期 <input id="chart-year" type="range" min="0" max="${years}" step="1" value="${years}"></label><p id="chart-detail"></p><p>深藍：情景 A　綠：情景 B</p><div>情景 A：${money(a.value)}<div class="comparison-bar"><span style="width:${barMax?a.value/barMax*100:0}%"></span></div></div><div>情景 B：${money(b.value)}<div class="comparison-bar"><span style="width:${barMax?b.value/barMax*100:0}%"></span></div></div>`;const slider=result.querySelector('#chart-year'),detail=result.querySelector('#chart-detail');const show=()=>{let i=Number(slider.value);detail.textContent=`第 ${i} 年：情景 A ${money(a.points[i].value)}；情景 B ${money(b.points[i].value)}`};slider.oninput=show;show()}catch(e){result.innerHTML=`<p class="error">${esc(e.message)}</p>`}}
function advantages(){page.innerHTML=`<div class="panel">${heading('AIA 強積金優勢')}<div class="grid"><div><h2>基金選擇及表現</h2><p>可按目標及風險選擇基金；請比較官方資料。</p></div><div><h2>管理成本</h2><p>各基金費用不同，請查看基金開支比率及條款。</p></div><div><h2>積金智「邦」手</h2><p>登入 AIA+ →「全部」→「積金智『邦』手」。服務及投資建議由第三方提供。</p><a href="https://www.aia.com.hk/content/dam/hk/zh-hk/pdf/aia-mpf-personal-account-leaflet-appendix-chi.pdf" target="_blank" rel="noopener">查看 AIA 官方資料</a></div><div><h2>專人持續管理服務</h2><p>可商議定期檢視及跟進；實際安排待確認。</p></div></div></div>`}
function service(){page.innerHTML=`<div class="panel">${heading('持續管理服務')}<p>以下為可商議的跟進安排，實際服務及時間待確認。</p><ul><li>每月基金表現更新</li><li>重大市場變化通知</li><li>投資組合定期檢視</li><li>AI 智能分析：服務安排待確認</li><li>WhatsApp 專人跟進</li></ul>${dataset?.presentation?.['service.note']?`<p>${esc(dataset.presentation['service.note'])}</p>`:''}${userEdit.note('service.note')}${label('message','準備 WhatsApp 訊息','<textarea id="message">你好，我想同你定期檢視強積金投資組合及最新基金資料，有需要時可以再約時間詳談。</textarea>')}<button id="copy">複製訊息</button> <span id="copied" aria-live="polite"></span></div>`;page.querySelector('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(page.querySelector('#message').value);page.querySelector('#copied').textContent='已複製，請自行檢查及傳送。'}catch{page.querySelector('#copied').textContent='請選取文字後手動複製。'}}}
function funds(){
 const all=dataset?.funds||[],providers=[...new Map(all.map(f=>[f.providerId,f.provider])).entries()],categories=[...new Set(all.map(f=>f.category))];
 const status=dataset?`${esc(dataNotice)}；資料日期 ${esc(dataset.referenceDate)}；${periodStatus(dataset.referenceDate)==='current'?'已達上月':'上月資料待更新'}。`:`${esc(dataNotice)}；目標月份 ${previousMonth()}。`;
 page.innerHTML=`<div class="panel">${heading('基金表現及對比')}<p class="status">${status}</p>
 <p>先搜尋基金名稱或地區，再選最多四隻基金比較。北美基金在積金局可能列為「美國股票基金」，可搜尋「北美」。</p>
 <div class="filters">${label('fund-search','搜尋基金、計劃或地區','<input id="fund-search" type="search" placeholder="例如：北美、宏利、友邦">')}
 ${label('provider','受託人',`<select id="provider">${option('','全部')}${providers.map(([id,n])=>option(id,n)).join('')}</select>`)}
 ${label('scheme','計劃','<select id="scheme"></select>')}
 ${label('category','基金類別',`<select id="category">${option('','全部')}${categories.map(c=>option(c,c)).join('')}</select>`)}
 ${label('risk','風險分類','<select id="risk"><option value="">全部</option><option>保守</option><option>中性</option><option>進取</option></select>')}
 ${label('period','回報時段','<select id="period"><option value="1m">1個月</option><option value="3m">3個月</option><option value="1" selected>1年</option><option value="5">5年</option><option value="10">10年</option><option value="inception">成立至今</option></select>')}
 ${label('type','回報顯示','<select id="type"><option value="annualized">年率化回報</option><option value="cumulative">累積回報</option></select>')}
 ${label('sort','排序','<select id="sort"><option value="return">回報：高至低</option><option value="fer">FER：低至高</option></select>')}</div>
 <p class="muted">風險分類由 AVA 按官方級別分組。個別未提供的資料以 — 顯示。</p>
 <div class="actions"><button id="clear-filters">清除篩選</button><button class="primary" id="compare">比較所選基金（${chosen.length} / 4）</button></div>
 <div id="selected-funds" aria-live="polite"></div><div id="comparison"></div><p id="fund-count" class="muted" role="status"></p><div id="list" class="rows"></div></div>`;
 const refreshSchemes=()=>{const matches=all.filter(f=>!filter.provider||f.providerId===filter.provider),schemes=[...new Map(matches.map(f=>[f.schemeId,f.scheme])).entries()];if(filter.scheme&&!schemes.some(([id])=>id===filter.scheme))filter.scheme='';const el=page.querySelector('#scheme');el.innerHTML=option('','全部')+schemes.map(([id,n])=>option(id,n)).join('');el.value=filter.scheme||''};
 refreshSchemes();
 for(const k of ['provider','scheme','category','risk','period','type','sort','fund-search']){
  const el=page.querySelector('#'+k);if(filter[k])el.value=filter[k];
  const change=()=>{filter[k]=el.value;if(k==='provider')refreshSchemes();page.querySelector('#type').disabled=['1m','3m'].includes(filter.period);page.querySelector('#comparison').innerHTML='';drawFunds()};
  if(k==='fund-search')el.oninput=change;else el.onchange=change;
 }
 page.querySelector('#type').disabled=['1m','3m'].includes(filter.period);
 page.querySelector('#clear-filters').onclick=()=>{filter={};funds()};
 page.querySelector('#compare').onclick=compare;drawFunds();
}
function drawSelected(){
 const host=page.querySelector('#selected-funds');if(!host)return;
 const items=chosen.map(id=>(dataset?.funds||[]).find(f=>fundKey(f)===id)).filter(Boolean);
 host.innerHTML=items.length?`<div class="selected-list"><strong>已選基金</strong>${items.map(f=>`<button class="chip" data-remove="${esc(fundKey(f))}">${esc(f.provider)} · ${esc(f.name)} ×</button>`).join('')}</div>`:'';
 host.querySelectorAll('[data-remove]').forEach(el=>el.onclick=()=>{chosen=chosen.filter(id=>id!==el.dataset.remove);page.querySelector('#comparison').innerHTML='';drawFunds()});
 page.querySelector('#compare').textContent=`比較所選基金（${chosen.length} / 4）`;
}
function drawFunds(){
 const list=page.querySelector('#list'),query=String(filter['fund-search']||'').normalize('NFKC').trim().toLowerCase();
 const items=sortedFunds(dataset?.funds||[],filter).filter(f=>!query||[f.name,f.provider,f.scheme,f.category,f.name.includes('北美')?'北美 北美洲 North America':''].join(' ').normalize('NFKC').toLowerCase().includes(query));
 page.querySelector('#fund-count').textContent=`顯示 ${items.length} 隻基金`;
 list.innerHTML=items.length?items.map(f=>`<article class="fund"><div class="fundhead"><div><strong>${esc(f.name)}</strong><p>${esc(f.provider)} · ${esc(f.scheme)}<br>${esc(f.category)} · 風險：${esc(simplifiedRisk(f)?simplifiedRisk(f)+'（官方 '+f.officialRisk+' 級）':'未分類')}</p></div><label class="check-label"><input type="checkbox" data-id="${esc(fundKey(f))}" ${chosen.includes(fundKey(f))?'checked':''}> 比較</label></div>
 <div class="metrics"><div>所選回報<b>${pct(selectedReturn(f))}</b></div><div>年度 FER<b>${pct(f.fer)}</b></div></div>
 ${f.fundUrl?`<a href="${esc(f.fundUrl)}" target="_blank" rel="noopener">基金資料</a>`:''}</article>`).join(''):'<p class="status">沒有符合條件的基金。請清除篩選或改用基金名稱搜尋。</p>';
 list.querySelectorAll('[data-id]').forEach(el=>el.onchange=()=>{if(el.checked&&chosen.length>=4){el.checked=false;alert('最多比較四隻基金');return}chosen=el.checked?[...chosen,el.dataset.id]:chosen.filter(id=>id!==el.dataset.id);page.querySelector('#comparison').innerHTML='';drawSelected()});
 drawSelected();
}
function compare(){
 const a=chosen.map(id=>(dataset?.funds||[]).find(f=>fundKey(f)===id)).filter(Boolean);
 const el=page.querySelector('#comparison');
 el.innerHTML=a.length?`<section class="comparison"><h2>基金比較結果</h2><p>同一回報時段比較 · ${esc(page.querySelector('#period').selectedOptions[0].textContent)} · ${esc(page.querySelector('#type').disabled?'累積回報':page.querySelector('#type').selectedOptions[0].textContent)}</p>
 <div class="compare-grid">${a.map(f=>`<article class="fund"><p class="muted">${esc(f.provider)}</p><h3>${esc(f.name)}</h3><dl><dt>回報</dt><dd>${pct(selectedReturn(f))}</dd><dt>年度 FER</dt><dd>${pct(f.fer)}</dd><dt>風險</dt><dd>${esc(simplifiedRisk(f)||'未分類')}</dd><dt>計劃</dt><dd>${esc(f.scheme)}</dd></dl></article>`).join('')}</div><p class="muted">過往回報已扣除基金開支。不同類型及風險的基金未必適合直接比較。</p></section>`:'<p class="status">請先選擇基金。</p>';
 el.scrollIntoView({block:'start',behavior:'smooth'});
}
function transferResult(x,y,a,b,existing,aia,years){
 const max=Math.max(...x.points.map(p=>p.value),...y.points.map(p=>p.value),1);
 const line=ps=>ps.map((p,i)=>`${48+i/(ps.length-1)*900},${190-p.value/max*170}`).join(' ');
 const history=(side,rows)=>`<section class="history-side"><h3>${side}</h3>${rows.map(({fund:f,weight})=>`<article class="history-fund"><strong>${esc(f.name)}</strong><p class="muted">${esc(f.provider)} · 比重 ${weight}%</p><dl>${[['1','1年'],['5','5年'],['10','10年'],['inception','成立至今']].map(([p,label])=>`<div><dt>${label}</dt><dd>${pct(f.returns?.annualized?.[p])} / ${pct(f.returns?.cumulative?.[p])}</dd></div>`).join('')}<div><dt>年度 FER</dt><dd>${pct(f.fer)}</dd></div></dl></article>`).join('')}</section>`;
 const result=(title,cls,sim,fee)=>`<article class="result-card ${cls}"><h3><span class="legend-dot"></span>${title}</h3><strong class="result-amount">${money(sim.value)}</strong><dl><div><dt>加權年度 FER</dt><dd>${pct(fee)}</dd></div><div><dt>累積基金開支</dt><dd>${money(sim.expenses)}</dd></div></dl></article>`;
 return `<section class="transfer-results"><h2>${years} 年後的假設比較</h2>
 <p>以相同本金及供款試算，看看費用及假設回報如何影響結果。</p>
 <div class="compare-grid">${result('現有組合','existing-result',x,a)}${result('AIA 比較組合','aia-result',y,b)}</div>
 <div class="difference"><span>未來資產差額（AIA 減現有）</span><strong>${money(y.value-x.value)}</strong><span>累積開支差額（AIA 減現有）</span><strong>${money(y.expenses-x.expenses)}</strong></div>
 <p class="muted">本金及供款總額：${money(x.principal)}</p>
 <div class="result-legend"><span class="existing-result"><i class="legend-dot"></i>現有組合</span><span class="aia-result"><i class="legend-dot"></i>AIA 比較組合（虛線）</span></div>
 <svg class="result-chart" viewBox="0 0 1000 230" role="img" aria-label="現有組合及 AIA 比較組合的假設資產走勢，至第 ${years} 年">
 <path d="M48 20 V190 H948" fill="none" stroke="#94a3b8" stroke-width="2"/>
 <path d="M48 105 H948 M48 20 H948" fill="none" stroke="#e2e8f0" stroke-width="2"/>
 <polyline points="${line(x.points)}" fill="none" stroke="#334b85" stroke-width="5" vector-effect="non-scaling-stroke"/>
 <polyline points="${line(y.points)}" fill="none" stroke="#087f70" stroke-width="3" stroke-dasharray="8 5" vector-effect="non-scaling-stroke"/>
 <text x="48" y="220" font-size="22" fill="#475569">現在</text><text x="948" y="220" text-anchor="end" font-size="22" fill="#475569">第 ${years} 年</text></svg>
 <details class="history-details"><summary>查看個別基金歷史回報</summary><p class="muted">每行為年率化／累積回報。官方歷史回報已扣基金開支，並不代表將來表現。</p><div class="compare-grid">${history('現有組合',existing)}${history('AIA 比較組合',aia)}</div></details></section>`;
}
function transfer(){const available=dataset?.funds||[];page.innerHTML=`<div class="panel">${heading('轉入 AIA 的潛在效果')}<p class="warning">請先了解轉移資格、可能失去的保證及其他權益。模擬是假設，並非預測或保證。</p><div class="grid"><div><h2>1　現有組合</h2><p class="muted">選擇目前持有的基金及比重。</p><label class="field">供應商<select id="existing-provider"></select></label><label class="field">計劃<select id="existing-scheme"></select></label><div id="existing" class="rows"></div><button id="add-existing">＋ 加入基金</button></div><div><h2>2　AIA 比較組合</h2><p class="muted">選擇用作比較的 AIA 基金及比重。</p><label class="field">AIA 計劃<select id="aia-scheme"></select></label><div id="aia" class="rows"></div><button id="add-aia">＋ 加入基金</button></div></div><p class="muted">每個組合比重需等於 100%；FER 以已輸入基金按比重計算。不同基金類型不一定適合直接比較。</p><h2>3　試算設定</h2><div class="filters">${label('assets','現有強積金資產（HK$）','<input id="assets" type="number" min="0">')}${label('monthly','每月供款（HK$）','<input id="monthly" type="number" min="0">')}${label('years','尚餘投資年數','<input id="years" type="number" min="1" max="60" step="1">')}${label('mode','比較模式','<select id="mode"><option value="same">相同假設總回報、不同費用</option><option value="different">不同假設總回報及費用</option></select>')}${label('gross','現有組合假設年度總回報（%）','<input id="gross" type="number" step="0.01" value="5">')}${label('gross-aia','AIA 假設年度總回報（%）','<input id="gross-aia" type="number" step="0.01" value="5" disabled>')}</div><button class="primary" id="calculate">比較潛在效果</button><div id="result" role="status"></div><p class="muted">假設年度總回報與 FER 每月按等效比例計算；供款於每月月底投入。累積基金開支為各月扣除額之和，並不包括因此損失的潛在複利。官方歷史回報已扣費，不會用來再扣 FER。</p><p><a href="https://mfp.mpfa.org.hk/tch/mpp_list.jsp" target="_blank" rel="noopener">查看積金局基金資料</a></p></div>`;
page.querySelector('#assets').value=portfolio?.assets??customer.assets;page.querySelector('#monthly').value=portfolio?.monthly??customer.monthly;page.querySelector('#years').value=portfolio?.years??yearsLeft()??'';page.querySelector('#assets').oninput=e=>{customer.assets=e.target.value};page.querySelector('#monthly').oninput=e=>{customer.monthly=e.target.value};
function schemes(side){let pool=available.filter(f=>side==='aia'?f.isAia===true:(!page.querySelector('#existing-provider').value||f.providerId===page.querySelector('#existing-provider').value));return [...new Map(pool.map(f=>[f.schemeId,f.scheme])).entries()]}
const provider=page.querySelector('#existing-provider');provider.innerHTML=option('','全部')+[...new Map(available.map(f=>[f.providerId,f.provider])).entries()].map(([id,n])=>option(id,n)).join('');
function refreshSchemes(side){let el=page.querySelector('#'+side+'-scheme');el.innerHTML=option('','全部')+schemes(side).map(([id,n])=>option(id,n)).join('');page.querySelector('#'+side).innerHTML='';add(side)}
provider.onchange=()=>refreshSchemes('existing');for(const side of ['existing','aia'])page.querySelector('#'+side+'-scheme').onchange=()=>{page.querySelector('#'+side).innerHTML='';add(side)};
function add(side){const row=document.createElement('div');row.className='filters portfolio-row';let scheme=page.querySelector('#'+side+'-scheme').value,providerId=page.querySelector('#existing-provider').value;let fs=available.filter(f=>(side==='aia'?f.isAia===true:(!providerId||f.providerId===providerId))&&(!scheme||f.schemeId===scheme));row.innerHTML=`<label class="field">基金<select class="fund-select"><option value="">請選擇</option>${fs.map(f=>option(fundKey(f),f.provider+' · '+f.name)).join('')}</select></label><label class="field">比重（%）<input class="weight" type="number" min="0" max="100" value="100"></label><button class="remove" aria-label="移除基金">移除</button>`;row.querySelector('.remove').onclick=()=>row.remove();page.querySelector('#'+side).append(row)}
page.querySelector('#add-existing').onclick=()=>add('existing');page.querySelector('#add-aia').onclick=()=>add('aia');refreshSchemes('existing');refreshSchemes('aia');page.querySelector('#mode').onchange=e=>page.querySelector('#gross-aia').disabled=e.target.value==='same';
if(portfolio){const saved=portfolio;provider.value=saved['existing-provider'];refreshSchemes('existing');for(const side of ['existing','aia']){page.querySelector('#'+side+'-scheme').value=saved[side+'-scheme'];page.querySelector('#'+side).innerHTML='';for(const item of saved[side]){add(side);let row=page.querySelector('#'+side+' .portfolio-row:last-child');row.querySelector('.fund-select').value=item.fund;row.querySelector('.weight').value=item.weight}}for(const id of ['mode','gross','gross-aia'])page.querySelector('#'+id).value=saved[id];page.querySelector('#gross-aia').disabled=saved.mode==='same'}
page.querySelector('#calculate').onclick=(event)=>{try{const read=side=>[...page.querySelectorAll('#'+side+' .portfolio-row')].map(row=>{let f=available.find(x=>fundKey(x)===row.querySelector('select').value);return {weight:Number(row.querySelector('.weight').value),fer:f?.fer}});let a=weightedFer(read('existing')),b=weightedFer(read('aia'));if(a===null||b===null)throw Error('請選擇具有效 FER 的基金，並確保兩個組合比重各為 100%。');const val=id=>{let v=page.querySelector('#'+id).value;return v.trim()===''?NaN:Number(v)};let args={assets:val('assets'),monthly:val('monthly'),years:val('years'),gross:val('gross')};let x=simulate({...args,fee:a}),y=simulate({...args,fee:b,gross:page.querySelector('#mode').value==='same'?args.gross:val('gross-aia')});const selected=side=>[...page.querySelectorAll('#'+side+' .portfolio-row')].map(row=>({fund:available.find(f=>fundKey(f)===row.querySelector('select').value),weight:Number(row.querySelector('.weight').value)})).filter(r=>r.fund);
page.querySelector('#result').innerHTML=transferResult(x,y,a,b,selected('existing'),selected('aia'),args.years);
if(event?.isTrusted)page.querySelector('#result').scrollIntoView({block:'start',behavior:'smooth'});}catch(e){page.querySelector('#result').innerHTML=`<p class="error">${esc(e.message)}</p>`}};if(portfolio?.calculated)page.querySelector('#calculate').click();
page.querySelector('.panel').addEventListener('input',()=>{page.querySelector('#result').innerHTML=''});
page.querySelector('.panel').addEventListener('change',()=>{page.querySelector('#result').innerHTML=''});}
let privateLoadGeneration=0;
async function loadPublishedData(){
 const generation=++privateLoadGeneration;
 // Clear the old development cache; public source data stays in memory only.
 try{localStorage.removeItem('ava-mpf-verified-snapshot-v1')}catch{}
 const hadData=!!dataset;
 if(!hadData){dataNotice='正在載入基金資料';if(currentPage==='funds')funds()}
 try{
  const loaded=await readOfficialDataset({rpc:window.google?.script?.run,endpoint:PUBLIC_DATA_URL,validate:validateDataset});
  if(generation!==privateLoadGeneration)return;
  if(loaded){dataset=loaded;dataNotice='官方資料快照'}else if(!dataset)dataNotice='尚未接入基金資料';
 }catch{if(generation!==privateLoadGeneration)return;dataNotice=dataset?'顯示上次載入的資料；更新暫時失敗':'基金資料暫時無法讀取'}
 // Do not rebuild the portfolio or guided journey while the user is entering
 // data. Their current view retains its inputs until they navigate away.
 if(currentPage==='funds'){const wasComparing=!!page.querySelector('#comparison .compare-grid');funds();if(wasComparing)compare()}
}

userEdit.start();
if(entry==='admin'){startAdmin({page,endpoint:PUBLIC_DATA_URL})}else {route('home');loadPublishedData();startRelease();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')loadPublishedData()});setInterval(()=>{if(document.visibilityState==='visible')loadPublishedData()},15*60*1000)};
