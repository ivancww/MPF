import {createAdminConnector} from './ava-admin-connector.mjs';
const fields=[['home.intro','首頁介紹'],['service.note','持續服務'],['guide.0','引導：現有受託人'],['guide.1','引導：基金表現'],['guide.2','引導：轉移比較'],['guide.3','引導：AIA 優勢'],['guide.4','引導：持續管理'],...['多年工作的成果','管理期望','現有安排','潛在差異','AIA 優勢','個人化總結'].map((name,i)=>['journey.'+i,'旅程：'+name])];
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function startAdmin({page,endpoint}) {
 const connector=createAdminConnector({appId:'mpf',gasEndpoint:endpoint});
 page.innerHTML='<div class="panel"><h1>AVA MPF 管理</h1><p role="status">正在確認 AVA Studio 授權…</p></div>';
 try{
  await connector.initialize();
  const response=await connector.authorizedRequest({action:'getPresentation',operation:'official-read'});
  let published=response.presentation||{},draft={...published};
  function render(edit=true){
   page.innerHTML=`<div class="panel"><h1>AVA MPF 管理</h1><p>只修改展示和引導文字；基金官方資料與計算不會更改。</p><div id="admin-fields">${fields.map(([id,label])=>edit?`<label class="field">${escape(label)}<textarea data-field="${escape(id)}" maxlength="1000">${escape(draft[id]||'')}</textarea></label>`:`<section><h2>${escape(label)}</h2><p>${escape(draft[id]||'—')}</p></section>`).join('')}</div><div class="actions">${edit?'<button id="preview">預覽</button><button id="publish" class="primary">儲存並發布</button><button id="refresh">更新基金資料</button>':'<button id="edit">返回編輯</button>'} <a class="button" href="${escape(connector.buildReturnUrl())}">返回 AVA Studio</a></div><p id="admin-status" role="status"></p></div>`;
   page.querySelectorAll('[data-field]').forEach(el=>el.addEventListener('input',()=>{draft[el.dataset.field]=el.value}));
   page.querySelector('#preview')?.addEventListener('click',()=>render(false));page.querySelector('#edit')?.addEventListener('click',()=>render(true));
   page.querySelector('#publish')?.addEventListener('click',async()=>{const status=page.querySelector('#admin-status');try{const result=await connector.authorizedRequest({action:'publishPresentation',operation:'official-write',body:{changes:draft}});published=result.presentation||{};draft={...published};status.textContent='已儲存並發布。'}catch{status.textContent='儲存失敗，請確認授權後重試。'}});
   page.querySelector('#refresh')?.addEventListener('click',async()=>{const status=page.querySelector('#admin-status');status.textContent='正在更新…';try{const result=await connector.authorizedRequest({action:'refreshFundData',operation:'official-write'});status.textContent=result.result?.ok?'更新完成。':'資料尚未更新，系統會繼續重試。'}catch{status.textContent='更新失敗，請稍後重試。'}});
  }
  render();
 }catch{connector.clearSession();page.innerHTML='<div class="panel"><h1>管理授權未完成</h1><p>請從 AVA Studio 開啟此頁，並確認管理權限。</p><a class="button" href="https://ivancww.github.io/avaplatform/?avaSurface=admin">返回 AVA Studio</a></div>';}
}
