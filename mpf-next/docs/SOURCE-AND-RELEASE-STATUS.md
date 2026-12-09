# AVA MPF — source verification and development gates

Checked 2026-12-07 HKT, MPFA Fund Information Table: https://mfp.mpfa.org.hk/tch/mpp_list.jsp

* The table reported 382 selected constituent-fund records, return reference 2026-10-31. This is a point-in-time visible page count, NOT a verified provider/fund-class coverage audit, and is not shipped with this preview. November 2026 data was pending on the page.
* The source provides 1/5/10 year and since launch, separately annualized and cumulative. Returns are already net of fees. FER and official risk can lag and refer to different periods; preserve their own provenance/reference dates, do not impute dates.
* The official risk class and MPFA numeric fund identifier appear, but provider/scheme/fund-class ID stability and fund-specific third-party URLs need further inspection. Risk 1–7 to conservative/neutral/aggressive is NOT yet mapped or approved.
* MPFA terms at https://mfp.mpfa.org.hk/eng/mpp_index.jsp require attribution for non-commercial reproduction and **prior written consent for commercial reproduction/adaptation/distribution/dissemination/making available**. The requested agent sales application may be commercial: no actual MPFA dataset is committed or published pending permission. Manual import does not bypass permission.
* Separately, MPFA publishes monthly constituent-fund unit-price spreadsheets for the past 12 months at https://www.mpfa.org.hk/en/info-centre/fund-information/monthly-fund-price/monthly-unit-prices-of-mpf-constituent-funds and says it updates them by mid-month (https://www.mpfa.org.hk/en/info-centre/fund-information/monthly-fund-price). On 2026-12-07 the newest listed file was the 31 October 2026 XLS: https://www.mpfa.org.hk/en/-/media/files/information-centre/fund-information/monthly-fund-price/consolidated_list_for_oct_26_read_only.xls. The search service exposed the download URL but could not access its contents; file contents, automated GAS retrieval and schema are NOT verified. Unit prices are not the published 1/5/10-year and since-inception return fields; do not substitute a calculation without separate verification.
* An HTML fund table and per-fund pages are available. An official structured downloadable per-fund return dataset/API, published terms for automated access, and Apps Script connectivity have NOT been established. DATA.GOV.HK's similarly named net-assets dataset is aggregate net asset values by category, not monthly per-fund unit-price history; do not use it as fund returns/NAV history. Automated retrieval is not implemented.
* AIA official leaflet https://www.aia.com.hk/content/dam/hk/zh-hk/pdf/aia-mpf-personal-account-leaflet-appendix-chi.pdf documents the AIA+ route; the service/advice are by a third party. No API connection is asserted.

## Existing repository and release

Main at 56cf51b hosts an older operational app showing v1.1 and connecting to an existing GAS, Firebase and Sheet. This PR places a non-production development app under mpf-next/ without changing the existing index, endpoints, notification service worker or storage. Owner has explicitly requested V1.0.0 as the target for the new app. Treat it as a new independent app; replacing the old root app and adopting its existing deployment would require a separately verified migration/version-governance decision. No migration or deployment is included.

## Present implementation

Four home cards and guided flow; in-memory JSON test import, filters, ranking and comparison, weighted FER, illustrative simulation and user-reviewed WhatsApp copy. The business-sheet adapter and snapshot code are under development. Individual missing fields remain unavailable. Data integration, automatic retrieval and authenticated hosting are not yet complete or live-tested.

## Explicit blockers before release

1. Reconcile source identifiers, fund classes, dates and price adjustments; unavailable fields must not prevent valid records from being displayed.
2. Complete and test official retrieval, automated updates, private App access, snapshot recovery and real Google integration.
3. Verify PWA offline shell, updates including multi-tab/offline/failure and version governance CI in browser, deployed and physical-device conditions. `release.json` and draft SW are code, not proof of compliance. Forced-update and release notice behavior need full tests and review. App retains a development-preview label.
4. Full end-to-end sales-flow and comparison acceptance and independent data checks remain required. AI analysis is not implemented and the service label explicitly says arrangements are unconfirmed. WhatsApp is manual.
5. The existing app contains a client-side password gate and calls a push endpoint. Its security and server-side authorization are not established. Do not copy this pattern or assume the password protects backend operations; owner should review the live GAS independently. No production service was modified.
6. Existing user data, original app, firebase notifications and legacy app migration need explicit end-to-end compatibility checks before changing the main entry. Physical device and installed-PWA tests are not implied by viewport emulation.

See `GAS-SETUP.md` for the actual draft Sheet structures, staged review schema, limits and setup. Source data/rights and Google authorization cannot be established by automated mocks. Run `cd mpf-next && npm test` for local checks. Browser environment: previous Cloud Browser attempt against the local development server returned `ERR_CONNECTION_REFUSED`; local `/usr/bin/chromium` points to a missing executable. No app screenshots or browser QA have been produced.

## Indexed table coverage check (2026-12-08 HKT)

Read the search service's indexed text of the Traditional Chinese Fund Information Table (https://mfp.mpfa.org.hk/tch/mpp_list.jsp) in line windows and deduplicated source line numbers. Observed 451 contiguous displayed table rows, 24 distinct displayed scheme names and 11 distinct trustee labels, while the page reports 382 constituent funds. The MPFA FAQ states that a constituent fund may comprise multiple fund classes (https://mfp.mpfa.org.hk/eng/mpp_faq.jsp). Rows must not be equated to unique constituent funds or declared verified unique classes without ID reconciliation. This is a point-in-time indexed extract, not a live GAS retrieval or independent coverage audit. Table return reference date: 2026-10-31; target November remains unverified.

Of the 451 observed table rows, numeric fields appeared in: official risk 439, FER 446, 1-year annualized/cumulative 447 each, 5-year annualized/cumulative 427 each, 10-year annualized/cumulative 358 each, and since-inception annualized/cumulative 447 each. Counts are field-presence counts, not audited fund-level coverage or guarantees of correctness. The remaining entries were non-numeric or unavailable in the indexed rows. This work stores aggregate statistics only; it does not publish source records, assert commercial permission, populate Sheets, or establish automated retrieval. Short-term total returns, price history, actual provider IDs and per-fund links remain unverified.
