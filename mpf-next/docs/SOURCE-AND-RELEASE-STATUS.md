# AVA MPF — source verification and development gates

Checked 2026-12-07 HKT, MPFA Fund Information Table: https://mfp.mpfa.org.hk/tch/mpp_list.jsp

* The table reported 382 selected constituent-fund records, return reference 2026-10-31. This is a point-in-time visible page count, NOT a verified provider/fund-class coverage audit, and is not shipped with this preview. November 2026 data was pending on the page.
* The source provides 1/5/10 year and since launch, separately annualized and cumulative. Returns are already net of fees. FER and official risk can lag and refer to different periods; preserve their own provenance/reference dates, do not impute dates.
* The official risk class and MPFA numeric fund identifier appear, but provider/scheme/fund-class ID stability and fund-specific third-party URLs need further inspection. Risk 1–7 to conservative/neutral/aggressive is NOT yet mapped or approved.
* MPFA terms at https://mfp.mpfa.org.hk/eng/mpp_index.jsp require attribution for non-commercial reproduction and **prior written consent for commercial reproduction/adaptation/distribution/dissemination/making available**. The requested agent sales application may be commercial: no actual MPFA dataset is committed or published pending permission. Manual import does not bypass permission.
* An HTML fund table and per-fund pages are available. An official structured downloadable per-fund return dataset/API, published terms for automated access, and Apps Script connectivity have NOT been established. DATA.GOV.HK's similarly named net-assets dataset is aggregate net asset values by category, not monthly per-fund unit-price history; do not use it as fund returns/NAV history. Automated retrieval is not implemented.
* AIA official leaflet https://www.aia.com.hk/content/dam/hk/zh-hk/pdf/aia-mpf-personal-account-leaflet-appendix-chi.pdf documents the AIA+ route; the service/advice are by a third party. No API connection is asserted.

## Existing repository and release

Main at 56cf51b hosts an older operational app showing v1.1 and connecting to an existing GAS, Firebase and Sheet. This PR places a non-production development app under mpf-next/ without changing the existing index, endpoints, notification service worker or storage. Owner has explicitly requested V1.0.0 as the target for the new app. Treat it as a new independent app; replacing the old root app and adopting its existing deployment would require a separately verified migration/version-governance decision. No migration or deployment is included.

## Present implementation

Four home cards and guided flow; in-memory JSON test import, filters, ranking and four-fund comparison; selected-fund historical displays, weighted FER and illustrative future simulation; copyable user-reviewed WhatsApp message. A read-only independent GAS draft implements owner-editor manual review, structured validation against a separately reviewed key list, locked snapshot append and readback, duplicate detection, rollback, and a pending-only daily check. A same-origin PWA shell and release notice/update code are included. These have not passed the live authorization, production, PWA or browser gates. No production fund data is bundled, and no dataset is claimed verified or complete. Test-import checks cannot establish correctness or permission. No historical portfolio backtesting.

## Explicit blockers before release

1. Confirm MPFA commercial terms/permission and verify download/API, format, automation policy, completeness and fund-by-fund accuracy; independently reconcile every provider, scheme and constituent fund/share class, reference dates, URLs and risk mapping. The staging mechanism is not a verified production manual-import fallback until an actual licensed dataset and independent registry have been reviewed.
2. Create and test the independent Sheet/GAS project, real review, read-back, snapshots, trigger, rollback, concurrent execution and monitoring. The trigger only logs pending/current; it does not fetch or retry data. The App has NO browser-based Admin and the required ava-admin-session-v1 authorization remains unimplemented; do not enable Admin capability.
3. Verify PWA offline shell, updates including multi-tab/offline/failure and version governance CI in browser, deployed and physical-device conditions. `release.json` and draft SW are code, not proof of compliance. Forced-update and release notice behavior need full tests and review. App retains a development-preview label.
4. Full end-to-end sales-flow and comparison acceptance and independent data checks remain required. AI analysis is not implemented and the service label explicitly says arrangements are unconfirmed. WhatsApp is manual.
5. The existing app contains a client-side password gate and calls a push endpoint. Its security and server-side authorization are not established. Do not copy this pattern or assume the password protects backend operations; owner should review the live GAS independently. No production service was modified.
6. Existing user data, original app, firebase notifications and legacy app migration need explicit end-to-end compatibility checks before changing the main entry. Physical device and installed-PWA tests are not implied by viewport emulation.

See `GAS-SETUP.md` for the actual draft Sheet structures, staged review schema, limits and setup. Source data/rights and Google authorization cannot be established by automated mocks. Run `cd mpf-next && npm test` for local checks. Browser environment: previous Cloud Browser attempt against the local development server returned `ERR_CONNECTION_REFUSED`; local `/usr/bin/chromium` points to a missing executable. No app screenshots or browser QA have been produced.
