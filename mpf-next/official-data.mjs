// Public MPFA-only dataset uses the same JSONP read pattern as AVA Medical.
// No credentials, user data or administrative operations are sent here.
export async function readOfficialDataset({rpc, endpoint, validate, windowObject=window, documentObject=document, timeoutMs=15000}) {
 let body;
 if(rpc) {
  body=await new Promise((resolve,reject)=>rpc.withSuccessHandler(resolve).withFailureHandler(reject).mpfPublicFundDataset());
 } else {
  if(!endpoint)return null;
  const url=new URL(endpoint);
  if(url.protocol!=='https:'||url.hostname!=='script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname))throw Error('Invalid official endpoint');
  body=await new Promise((resolve,reject)=>{
   const bytes=new Uint8Array(16);windowObject.crypto.getRandomValues(bytes);
   const callback='mpf_'+[...bytes].map(v=>v.toString(16).padStart(2,'0')).join('');
   const script=documentObject.createElement('script');let timer;
   const cleanup=()=>{clearTimeout(timer);delete windowObject[callback];script.remove()};
   windowObject[callback]=result=>{cleanup();resolve(result)};
   script.onerror=()=>{cleanup();reject(Error('Official data unavailable'))};
   timer=setTimeout(()=>{cleanup();reject(Error('Official data request timed out'))},timeoutMs);
   url.searchParams.set('callback',callback);script.src=url.href;documentObject.head.appendChild(script);
  });
 }
 if(!body||body.ok!==true)throw Error('Official data unavailable');
 const errors=validate(body.dataset);if(errors.length)throw Error('Invalid official dataset');
 return body.dataset;
}
