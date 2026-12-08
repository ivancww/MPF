/* Owner-bound access to the current business snapshot. */
function mpfPrivateSnapshot() {
 mpfRequireOwner_();
 const id=mpfProperties_().getProperty('MPF_BUSINESS_SNAPSHOT');
 if(!id) throw Error('No business snapshot');
 return {ok:true,dataset:mpfReadBusinessSnapshot_(id)};
}
