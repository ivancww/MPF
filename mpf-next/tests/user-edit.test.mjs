import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readUserNotes,saveUserNotes,USER_KEY,EDITABLE_FIELDS,LIMIT} from '../user-edit.mjs';
const mem=()=>{const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
test('only explicitly owned note fields are persisted and official-looking fields are ignored',()=>{
 const store=mem();store.setItem('official-fixture','untouched');
 const written=saveUserNotes(store,{'home.note':' 純文字 <script> ','service.note':' 持續服務 ','journey.0.note':' 新旅程 ',return:5,fee:1,role:'admin',unknown:'ignored'});
 assert.deepEqual(written,{'home.note':'純文字 <script>','service.note':'持續服務','journey.0.note':'新旅程'});
 assert.deepEqual(readUserNotes(store),written);assert.equal(store.getItem('official-fixture'),'untouched');
 assert.deepEqual(Object.keys(JSON.parse(store.getItem(USER_KEY))),['home.note','service.note','journey.0.note']);
});
test('non-string and oversized notes are not persisted',()=>{const store=mem();assert.deepEqual(saveUserNotes(store,{'home.note':'z'.repeat(LIMIT+1),'service.note':42}),{});});
test('failed write/readback leaves previous local data recoverable',()=>{
 const backing=mem();saveUserNotes(backing,{'home.note':'saved'});
 const rejects={...backing,setItem:()=>{throw Error('quota')}};
 assert.throws(()=>saveUserNotes(rejects,{'home.note':'pending'}),/quota/);
 const mismatch={...backing,setItem:(k,v)=>backing.setItem(k,v.includes('pending')?'mismatch':v)};
 assert.throws(()=>saveUserNotes(mismatch,{'home.note':'pending'}),/readback/);
 assert.deepEqual(readUserNotes(backing),{'home.note':'saved'});
});
test('capability is honest and mirrors the independent allowlist',()=>{
 const manifest=JSON.parse(fs.readFileSync(new URL('../user-edit-capability.json',import.meta.url),'utf8'));
 assert.deepEqual(manifest.entries,{frontend:true,user:true,admin:true});
 assert.deepEqual(manifest.userEdit.editableFields,EDITABLE_FIELDS);
});
