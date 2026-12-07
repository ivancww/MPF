# AVA MPF — source verification and development gates

Checked 2026-12-07 HKT, MPFA Fund Information Table: https://mfp.mpfa.org.hk/tch/mpp_list.jsp

* On inspection the table reports 382 selected constituent funds, reference 2026-10-31. This is a point-in-time page count, NOT a verified completeness audit or a dataset shipped with this preview. November 2026 is pending on that observed page. Date can change.
* Official table displays 1/5/10 year and since launch, separately annualized and cumulative. Returns are already net of fees. The FER and risk fields can lag and refer to different periods; preserve their own provenance/reference dates, do not impute dates.
* Official class and MPFA numeric fund identifier appear, but provider/scheme ID stability and fund-specific third-party URLs need further inspection. Risk 1–7 to conservative/neutral/aggressive is NOT yet mapped or approved.
* MPFA terms at https://mfp.mpfa.org.hk/eng/mpp_index.jsp require attribution for non-commercial reproduction and **prior written consent for commercial reproduction/adaptation/distribution/dissemination/making available**. The requested agent sales application may be commercial: do not ingest or republish MPFA data until the owner confirms the required consent or another legally usable source and terms are verified. No MPFA numerical fund records are included in this repository. A manual import does not bypass this requirement.
* The public website has an HTML fund table and per-fund pages; verified structured downloadable return dataset/API, published terms for automated access, and Apps Script connectivity are NOT established. DATA.GOV.HK's similarly named net-assets dataset is aggregate net asset values by category, not monthly per-fund unit-price history; do not use it as fund returns/NAV history.
* AIA official leaflet https://www.aia.com.hk/content/dam/hk/zh-hk/pdf/aia-mpf-personal-account-leaflet-appendix-chi.pdf documents the AIA+ route; the service/advice are by a third party. No API connection is asserted.

## Existing repository and release

Main at 56cf51b already hosts an older operational app showing v1.1 and connecting to an existing GAS, Firebase and Sheet. This PR places a non-production development preview under mpf-next/ without changing the existing index, endpoints, notification service worker or storage. The requested V1.0.0 conflicts with the Mother Standard's strictly increasing release version for this existing app; obtain owner decision before choosing a public release identity and migrating the entry point. The preview label is not a published release.

## What the preview actually does

Implements a shell, four cards, a simple exploration navigation, local JSON test import, filters, ranking and four-fund comparison, two allocation inputs and assumptions calculator, plus copyable manual message. Imported values are explicitly unverified and exist in browser memory only; structural/count checks do not prove source integrity, legal permission, current market completeness or correct simplified risk mapping. There is no shipped data. No approved historical portfolio backtesting.

## Explicit blockers before release

1. Confirm MPFA commercial terms/permission and verify download/API, format, automation policy, completeness and fund-by-fund accuracy; independently reconcile every provider, scheme and constituent fund, reference dates, URLs and risk mapping. The local JSON test importer is not a verified production manual-import fallback.
2. Implement independently owned Sheet/GAS, snapshot transactions, concurrency, retries, authoritative validation, provenance, immutable rollback, read-back and monitoring. No GAS code, spreadsheet or automated updates exist in this preview. Never expose a write secret to the browser. The independent App admin must implement ava-admin-session-v1 and server-side authorization; the preview intentionally rejects the admin route. Connect only after authorized backend verification.
3. Implement same-origin published release manifest, semantic-version CI, required forced update and release notice, automatic PWA shell lifecycle and installation. This preview is not a PWA and does not claim release compliance.
4. Full five-stage flow must preserve progress while viewing functions, comprehensive portfolio controls, accessible comparison/chart, data import and ongoing management, all QA and deployment acceptance still need completion. AI analysis and automated WhatsApp are not implemented.
5. The existing app contains a client-side password gate and calls a push endpoint. Its security and server-side authorization are not established. Do not copy this pattern or assume the password protects backend operations; owner should review the live GAS independently. No production service was modified.
6. Existing user data, original app, firebase notifications and legacy app migration need explicit end-to-end compatibility checks before changing the main entry. Physical device and installed-PWA tests are not implied by viewport emulation.

## Candidate Sheet structure (design only)

供應商(provider_id, name, source, verified_at); 基金資料(provider_id, scheme_id, fund_id, name, category, inception, source); 每月基金回報(scheme_id, fund_id, reference_date, period, return_type, value); 基金費用及風險(scheme_id, fund_id, FER, FER reference date, official risk, risk reference date, source); 官方基金連結(scheme_id, fund_id, URL, verified_at); 歷史數據(snapshot_id, source_hash, timestamp); 更新記錄(run_id, target_month, status, counts, errors); 系統設定(schema_version, current_snapshot, immutable audit reference). Do not store credentials in public code or Sheet cells.

## Local verification

Run `cd mpf-next && npm test`. For browser smoke tests use a local HTTP server; never interpret screenshot/demo records as production data. See PR results for actual executed tests.
