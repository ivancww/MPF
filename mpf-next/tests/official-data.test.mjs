import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readOfficialDataset} from '../official-data.mjs';
test('ordinary RPC reads the official dataset',async()=>{
 const dataset={funds:[{name:'fund'}]};const rpc={withSuccessHandler(fn){this.ok=fn;return this},withFailureHandler(fn){this.fail=fn;return this},mpfPublicFundDataset(){this.ok({ok:true,dataset})}};
 assert.equal(await readOfficialDataset({rpc,validate:()=>[],windowObject:{},documentObject:{}}),dataset);
});
test('JSONP permits only the configured Google Apps Script domain and cleans up',async()=>{
 const win={crypto:webcrypto};let removed=false;
 const doc={createElement:()=>({remove(){removed=true}}),head:{appendChild(script){const cb=new URL(script.src).searchParams.get('callback');win[cb]({ok:true,dataset:{funds:[1]}})}}};
 const result=await readOfficialDataset({endpoint:'https://script.google.com/macros/s/abc_123/exec',validate:()=>[],windowObject:win,documentObject:doc});
 assert.equal(result.funds.length,1);assert.equal(removed,true);assert.deepEqual(Object.keys(win),['crypto']);
 await assert.rejects(readOfficialDataset({endpoint:'https://evil.test/macros/s/abc/exec',validate:()=>[],windowObject:win,documentObject:doc}),/Invalid/);
});
