# AVA MPF — isolated GAS draft and reviewed manual workflow

Status: development only. No GAS project, Sheet, trigger, endpoint or production deployment has been created or tested by this PR. No automatic official data retrieval is implemented. No browser-facing Admin writer exists. The AVA Admin session contract is NOT implemented; `avaEntry=admin` fails closed.

## Prerequisites before real use

1. Obtain and document MPFA's prior written commercial-use permission, including reproduction, automatic access, storage, monthly snapshots and distribution, or establish that a different primary source and licence genuinely permit the intended use. A manual import does not bypass permission.
2. Independently document every provider, scheme, fund and share class from the official source at the reporting date. Confirm each value, reporting date, identifiers and individual URLs. Obtain review of the proposed official-risk-to-three-label mapping. Never infer that a missing value is zero. Record an independent verifier, source and verification date.
3. Create a NEW private spreadsheet and NEW Apps Script project. Set script timezone to Asia/Hong_Kong. Copy only this repo's `gas/Code.gs` into that project. In Script Properties set `MPF_SHEET_ID` to the new spreadsheet's ID. Run `mpfInitializeTabs` once from the editor, granting Google permissions yourself. Existing sheets of the same name are deliberately not overwritten; use a new dedicated sheet.
4. Leave `ENABLE_VERIFIED_PUBLICATION` unset until source verification is completed. Production publication is disabled by default; the owner may set it to `YES` after review. This switch does not establish any copyright permission.
5. The script's editor-only manual publication and rollback run as the authorized script owner. They are NOT AVA Studio Admin. No public `doPost` and no frontend password is provided. Do not claim AVA Admin compatibility until the full app-bound, retained-opener, one-time proof and server-side verification contract is implemented and independently tested.

## Review and import

All input content is UTF-8 JSON. For each of `待核實資料` and `獨立核對名冊`, split the JSON into consecutive chunks of at most 29,000 UTF-16 characters, without splitting surrogate pairs, prefix each chunk with literal `x`, and paste chunks into column A starting at A2 in sequence. Remove obsolete extra staging rows when preparing a new import. Prefixing prevents Sheets from interpreting a chunk beginning with `=` as a formula; the script removes prefixes. Do not put credentials in any cell.

`待核實資料` object must contain `referenceDate` (`YYYY-MM-DD`, month end), `reviewedBy`, `reviewedOn`, `sourceUrl`, and `funds` array. Every fund contains `providerId`, `provider`, `schemeId`, `scheme`, `fundId`, optional `fundClassId`, `name`, `category`, `referenceDate`, `sourceUrl`, nullable `fundUrl`, nullable `inceptionDate`, nullable numeric `fer`, nullable `ferReferenceDate`, nullable original `officialRisk` (string), nullable `riskReferenceDate`, nullable `simplifiedRisk`, `isAia` (boolean independently reviewed), and `returns`. `returns` has `annualized` and `cumulative` objects, each with keys `1`, `5`, `10`, `inception`; every value must be a percentage-point number or JSON `null`. Missing properties are invalid. Keep official risk and FER source dates separate; use null if unknown.

`獨立核對名冊` object must contain matching `referenceDate`, `checkedBy`, `checkedOn`, `sourceUrl`, `aiaProviderIds` as the independently verified AIA provider ID array, `riskMapping` mapping original risk strings to 保守／中性／進取, `riskMappingReviewedBy`, `riskMappingReviewedOn`, and `keys`: the independently checked complete list. Each key is the JSON-encoded array `[providerId, schemeId, fundId, fundClassId or empty string]` encoded as a string. IDs must be stable verified source identifiers, not names. Missing risk classifications remain null; do not guess.

The two reviews should use independently checked sources; matching counts and matching keys alone do not prove source accuracy, rights or completeness. Check all values and links separately. In the Apps Script editor run `mpfPublishManualSnapshot`. It validates structural and coverage equality, dates, duplicates, URLs and approved mapping, appends hashed chunks under a snapshot ID, reads them back and only then changes the active pointer. Failed imports retain the previous active snapshot. For a deliberate rollback, invoke `mpfRollbackSnapshot` from a private editor wrapper with the exact snapshot ID from `系統快照分段`; do not expose this as a public endpoint. Snapshots are append-only by this script but spreadsheet editors can still alter rows: use access controls and external audit protections.

## Read and schedule

After legal, security and source sign-off only, the owner may deploy a *read-only* Apps Script web app using an independently reviewed deployment identity and access policy. Configure only the resulting public endpoint in `config.mjs`; it is not a secret. The GET response is `{ok,targetMonth,pending,dataset}` or an error code. Recheck that public publication is lawful and deliberate. A successful response may be cached on devices for offline fallback; disabling server publication cannot immediately revoke already cached offline copies.

`mpfInstallDailyCheck` is disabled until actual retrieval exists; it cannot install a misleading status-only trigger. The diagnostic `mpfDailyCheck` only logs CURRENT/PENDING and preserves snapshots. **It does not fetch, retry downloads, import, or publish new monthly data.** True automated retrieval remains blocked pending a verified structured source, technical connection and permitted usage; this script does not silently scrape.

## Tests and unverified gates

Run `npm test` locally. GAS tests use an in-memory mock; they do not prove real Google authorization, Sheet API behavior, network access, triggers, source accuracy, permissions, browser Admin security or deployed reads. Owner must verify all those on the isolated non-production project before release, including a failed staged import, duplicate, historical rollback, timezone boundary, concurrent requests, public read access and retry. Any incomplete source/permission/admin check remains BLOCKED.

The technical snapshot and execution-log tabs are separate from the user-facing 歷史數據 and 更新記錄 worksheets. This avoids writing chunk data beneath incompatible Chinese database headers. These technical tabs are created only by running the initializer in an authorized, independent test project; no actual integration has been verified.
