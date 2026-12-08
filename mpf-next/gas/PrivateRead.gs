/* Read the latest complete snapshot, or the existing business data before the
 * first snapshot. The caller must be the configured owner in both cases. */
function mpfPrivateSnapshot() {
 mpfRequireOwner_();
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const id=mpfProperties_().getProperty('MPF_BUSINESS_SNAPSHOT');
  return {ok:true,dataset:id?mpfReadBusinessSnapshot_(id):mpfBusinessDataset_()};
 } finally {lock.releaseLock();}
}
