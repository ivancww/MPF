import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPrivateDataset} from '../private-data.mjs';
const validate=d=>d?.funds?.length?[]:['invalid'];
test('private RPC returns only a validated successful dataset',async()=>{
 const data={funds:[{name:'test'}]};
 const rpc={withSuccessHandler(fn){this.success=fn;return this},withFailureHandler(fn){this.failure=fn;return this},mpfPrivateSnapshot(){this.success({ok:true,dataset:data})}};
 assert.equal(await readPrivateDataset({rpc,validate}),data);
 rpc.mpfPrivateSnapshot=function(){this.success({ok:false,code:'PRIVATE_AUTH_REQUIRED'})};
 await assert.rejects(readPrivateDataset({rpc,validate}),/unavailable/);
});
test('private reads reject insecure URLs, failures and malformed data',async()=>{
 await assert.rejects(readPrivateDataset({endpoint:'http://example.test',validate}),/HTTPS/);
 await assert.rejects(readPrivateDataset({endpoint:'https://example.test',validate,fetcher:async()=>({ok:true,json:async()=>({ok:true,dataset:{funds:[]}})})}),/Invalid/);
 assert.equal(await readPrivateDataset({validate}),null);
});
