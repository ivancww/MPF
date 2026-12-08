/* Private snapshot RPC building block. Do not deploy the project until every
 * other public Apps Script entry point has equivalent authorization. */
function mpfPrivateSnapshot() {
  const expected = String(PropertiesService.getScriptProperties().getProperty('MPF_OWNER_EMAIL') || '').trim().toLowerCase();
  const actual = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  if (!expected || !actual || expected !== actual) throw Error('PRIVATE_AUTH_REQUIRED');
  const businessId = PropertiesService.getScriptProperties().getProperty('MPF_BUSINESS_SNAPSHOT');
  if(businessId)return {ok:true,dataset:mpfReadBusinessSnapshot_(businessId)};
  const id = PropertiesService.getScriptProperties().getProperty('MPF_ACTIVE_SNAPSHOT');
  const snapshot = mpfReadSnapshot_(id);
  // Snapshots created by the editor validation flow are separate from the
  // provisional business-sheet rows. Never return those rows as verified.
  return {ok:true, dataset:snapshot};
}
