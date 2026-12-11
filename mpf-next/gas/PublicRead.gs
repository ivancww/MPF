/* Public-source MPFA information only. Never return whole sheet rows, settings,
 * user content, audit logs, credentials or administrative actions here. */
function mpfPublicFundDataset() {
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const props=mpfProperties_(), updating=props.getProperty('MPF_UPDATE_IN_PROGRESS')==='1'||props.getProperty('MPF_ROLLBACK_ACTIVE')==='1';
  let data;
  if(updating){
   try { data=mpfReadBusinessSnapshot_(props.getProperty('MPF_BUSINESS_SNAPSHOT')); }
   catch(_) { data=mpfBusinessDataset_(props.getProperty('MPF_UPDATE_TARGET_MONTH')||mpfTarget_(new Date())); }
  } else data=mpfBusinessDataset_();
  const number=x=>Number.isFinite(x)?x:null;
  const text=(x,max)=>typeof x==='string'?x.slice(0,max):'';
  const funds=data.funds.filter(f=>/^MPFA-TABLE-ROW:\d+$/.test(f.fundId||'')&&/^SCH\d+$/.test(f.schemeId||'')&&f.sourceUrl==='https://mfp.mpfa.org.hk/tch/mpp_list.jsp').map(f=>{
   const id=f.fundId.slice('MPFA-TABLE-ROW:'.length),scheme=text(f.scheme,300),name=text(f.name,300),category=text(f.category,300),periods=['1','5','10','inception'];
   const annualized={},cumulative={};for(const p of periods){annualized[p]=number(f.returns?.annualized?.[p]);cumulative[p]=number(f.returns?.cumulative?.[p]);}
   const sourcedTrustee=/^MPFA-TRUSTEE:[0-9a-f]{24}$/.test(f.providerId||'')&&f.fieldStatus?.provider==='available';
   return {fundId:f.fundId,fundClassId:'',schemeId:f.schemeId,scheme,providerId:sourcedTrustee?f.providerId:'scheme:'+f.schemeId,provider:sourcedTrustee?text(f.provider,300):'受託人未提供',name,category,referenceDate:data.referenceDate,inceptionDate:mpfDate_(f.inceptionDate)?f.inceptionDate:null,fer:number(f.fer),ferReferenceDate:mpfDate_(f.ferReferenceDate)?f.ferReferenceDate:null,officialRisk:/^[1-7]$/.test(String(f.officialRisk||''))?String(f.officialRisk):null,riskReferenceDate:mpfDate_(f.riskReferenceDate)?f.riskReferenceDate:null,simplifiedRisk:['保守','中性','進取'].includes(f.simplifiedRisk)?f.simplifiedRisk:null,isAia:/^友邦/.test(scheme),sourceUrl:'https://mfp.mpfa.org.hk/tch/mpp_list.jsp',fundUrl:'https://mfp.mpfa.org.hk/tch/cf_detail.jsp?cf_id='+id,shortTerm:{'1m':number(f.shortTerm?.['1m']),'3m':number(f.shortTerm?.['3m'])},returns:{annualized,cumulative}};
  });
  if(!funds.length)throw Error('No public source data');
  let presentation={};try{presentation=mpfAdminRead_();}catch(_){}
  return {ok:true,dataset:{referenceDate:data.referenceDate,expectedFundCount:funds.length,expectedProviderCount:new Set(funds.map(f=>f.providerId)).size,funds,presentation}};
 }finally{lock.releaseLock();}
}
