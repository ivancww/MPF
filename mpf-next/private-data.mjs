// Private snapshots are held in memory only. A failed or unauthorized read must
// never reveal a previous user's cached dataset on a shared device.
export async function readPrivateDataset({rpc, endpoint, fetcher=fetch, validate}) {
 let body;
 if (rpc) {
  body=await new Promise((resolve,reject)=>rpc.withSuccessHandler(resolve).withFailureHandler(reject).mpfPrivateSnapshot());
 } else {
  if(!endpoint) return null;
  const url=new URL(endpoint);
  if(url.protocol!=='https:') throw Error('Only HTTPS endpoints are allowed');
  const response=await fetcher(url.href,{cache:'no-store',credentials:'same-origin'});
  if(!response.ok) throw Error('Private data request failed');
  body=await response.json();
 }
 if(!body || body.ok!==true) throw Error('Private data unavailable');
 const errors=validate(body.dataset);if(errors.length)throw Error('Invalid private dataset');
 return body.dataset;
}
