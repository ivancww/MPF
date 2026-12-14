// MPF-owned presentation notes only. This module never reads/writes Official data.
export const USER_KEY='ava-mpf-user-notes-v1';
export const DRAFT_KEY='ava-mpf-user-notes-draft-v1';
export const EDITABLE_FIELDS=Object.freeze(['home.note','service.note',...Array.from({length:6},(_,i)=>'journey.'+i+'.note')]);
const byField=Object.freeze({'home.note':'強積金介紹補充','service.note':'持續服務補充',...Object.fromEntries(Array.from({length:6},(_,i)=>['journey.'+i+'.note','旅程第 '+(i+1)+' 頁補充']))});
export const LIMIT=320;
const allowed=key=>EDITABLE_FIELDS.includes(key);
const canonical=data=>{
 const out={};for(const key of EDITABLE_FIELDS){
  let value=data && Object.hasOwn(data,key)?data[key]:undefined;
  if(typeof value==='string'&&value.length<=LIMIT&&value.trim())out[key]=value.trim();
 }return out;
};
const parse=raw=>{try{return canonical(JSON.parse(raw))}catch{return {}}};
export function readUserNotes(storage) {
 try{return parse(storage.getItem(USER_KEY))}catch{return {}}
}
export function saveUserNotes(storage,notes) {
 const desired=JSON.stringify(canonical(notes)), old=storage.getItem(USER_KEY);
 try{
  storage.setItem(USER_KEY,desired);
  if(storage.getItem(USER_KEY)!==desired)throw Error('User note readback did not match');
 }catch(e){
  try{old===null?storage.removeItem(USER_KEY):storage.setItem(USER_KEY,old)}catch{}
  throw e;
 }
 return JSON.parse(desired);
}
export function createUserEdit({entry,storage,draftStorage,document,window,render,escape}) {
 let saved=readUserNotes(storage),mode=entry==='user'?'edit':'use',draft={...saved};
 if(mode==='edit')try{const active=draftStorage.getItem(DRAFT_KEY);if(active!==null)draft=parse(active)}catch{}
 const whenDirty=()=>JSON.stringify(canonical(draft))!==JSON.stringify(saved);
 const find=id=>document.getElementById(id);
 const snapshot=()=>{try{draftStorage.setItem(DRAFT_KEY,JSON.stringify(canonical(draft)))}catch{}};
 const clean=()=>{try{draftStorage.removeItem(DRAFT_KEY)}catch{}};
 const status=(message,failed=false)=>{
  const el=find('mpf-user-status');el.hidden=!message;el.setAttribute('role',failed?'alert':'status');el.textContent=message;
 };
 function change(next,message){
  mode=next;drawBar();render();status(message||'');
  (find('mpf-user-mode')?.hidden?document.querySelector('#page h1'):find('mpf-user-mode'))?.focus();
 }
 function save(){
  try{saved=saveUserNotes(storage,draft);draft={...saved};clean();change('use','儲存成功，只儲存於此裝置。')}
  catch{status('儲存失敗，修改仍保留，請重試。',true)}
 }
 function confirmDiscard(done){
  if(!whenDirty()){done();return}
  const modal=find('mpf-user-discard'), cancel=find('mpf-user-keep'), discard=find('mpf-user-drop');
  const prior=document.activeElement;
  const restore=()=>{if(prior&&document.contains(prior))prior.focus()};
  cancel.onclick=()=>{modal.close();restore()};
  discard.onclick=()=>{modal.close();done()};
  modal.oncancel=event=>{event.preventDefault();modal.close();restore()};
  modal.showModal();cancel.focus();
 }
 function drawBar(){
  const bar=find('mpf-user-bar'),label=find('mpf-user-mode'),instructions=find('mpf-user-instructions');
  label.hidden=mode==='use';bar.hidden=mode==='use';instructions.hidden=mode!=='edit'||!!instructions.dataset.dismissed;
  label.textContent=mode==='preview'?'預覽':'編輯模式';
  find('mpf-user-preview').hidden=mode!=='edit';find('mpf-user-resume').hidden=mode!=='preview';
  find('mpf-user-cancel').hidden=mode!=='edit';
 }
 function start(){
  drawBar();
  find('mpf-user-dismiss').onclick=()=>{const p=find('mpf-user-instructions');p.dataset.dismissed='1';p.hidden=true;find('mpf-user-mode').focus()};
  find('mpf-user-preview').onclick=()=>{snapshot();change('preview')};
  find('mpf-user-resume').onclick=()=>change('edit');
  find('mpf-user-save').onclick=save;
  find('mpf-user-cancel').onclick=()=>confirmDiscard(()=>{draft={...saved};clean();change('use')});
  document.addEventListener('input',event=>{
   const key=event.target.dataset?.mpfUserNote;
   if(mode==='edit'&&allowed(key)&&typeof event.target.value==='string'&&event.target.value.length<=LIMIT){
    draft[key]=event.target.value;snapshot();
   }
  });
  find('mpf-return-ava').addEventListener('click',event=>{
   if(mode==='use'||!whenDirty())return;
   event.preventDefault();const href=event.currentTarget.href;
   confirmDiscard(()=>{draft={...saved};clean();mode='use';window.location.assign(href)});
  });
  window.addEventListener('beforeunload',event=>{
   if(mode==='use'||!whenDirty())return;
   event.preventDefault();event.returnValue=true;
  });
 }
 function note(key){
  if(!allowed(key))return '';
  const value=(mode==='use'?saved:draft)[key]||'';
  if(mode==='edit')return `<label class="ava-editable field mpf-user-note"><span><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6 4 4M4 20l4-1L20 7l-3-3L5 16l-1 4Z"/></svg> 編輯 ${byField[key]}（自訂）</span><textarea rows="3" maxlength="${LIMIT}" data-mpf-user-note="${key}">${escape(value)}</textarea></label>`;
  return value?`<div class="mpf-user-note"><b>${byField[key]}（自訂）</b><p>${escape(value)}</p></div>`:'';
 }
 return {start,note};
}
