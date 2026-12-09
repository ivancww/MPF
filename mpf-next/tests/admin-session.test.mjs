import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAdminConnector} from '../ava-admin-connector.mjs';
const endpoint='https://script.google.com/macros/s/test/exec';
function context(){
 const expiresAt=new Date(Date.now()+60000).toISOString(),ticket='ticket',nonce='nonce';
 const browser={type:'ava-admin-session-context',appId:'mpf',launchTicket:ticket,launchNonce:nonce,browserProof:'browser-proof',expiresAt,contract:'ava-admin-session-v1'};
 const windowObject={name:'ava-admin-session-v1:'+JSON.stringify(browser),opener:null};
 const locationObject={href:`https://example.test/MPF/?avaEntry=admin&avaAdminLaunch=${ticket}&avaAdminLaunchNonce=${nonce}`},historyObject={replaceState(){}};
 const requests=[];const fetchImpl=async(_url,init)=>{const body=JSON.parse(init.body);requests.push(body);return {ok:true,json:async()=>body.action==='exchangeAdminSession'?{success:true,appId:'mpf',adminSessionProof:'proof',expiresAt,contract:'ava-admin-session-v1'}:{success:true,presentation:{'home.intro':'new'}}}};
 return {windowObject,locationObject,historyObject,fetchImpl,requests};
}
test('AVA Studio session exchanges a one-time browser context and signs presentation writes',async()=>{
 const o=context(),connector=createAdminConnector({appId:'mpf',gasEndpoint:endpoint,...o});await connector.initialize();assert.equal(o.windowObject.name,'');
 const response=await connector.authorizedRequest({action:'publishPresentation',operation:'official-write',body:{changes:{'home.intro':'new'}}});
 assert.equal(response.presentation['home.intro'],'new');assert.equal(o.requests.length,2);assert.equal(o.requests[1].adminSessionProof,'proof');assert.equal(o.requests[1].appId,'mpf');
 connector.clearSession();await assert.rejects(connector.authorizedRequest({action:'publishPresentation',operation:'official-write'}),/authorization/i);
});
test('copied Admin URL without browser binding cannot authorize',async()=>{
 const o=context();o.windowObject.name='';const connector=createAdminConnector({appId:'mpf',gasEndpoint:endpoint,...o});
 await assert.rejects(connector.initialize(),/binding/i);assert.equal(o.requests.length,0);
});
