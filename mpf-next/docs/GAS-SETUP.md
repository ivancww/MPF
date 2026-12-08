# Existing MPF GAS integration

Continue only the existing MPF data project and existing MPF_SHEET_ID. Do not create another project, spreadsheet, PR or preliminary staging worksheet. The existing Drive v3 service and V2 deployment are confirmed. Ordinary data reading does not require AVA Admin Session Proof.

## Actual execution evidence

The 2026-12-08 23:24:32 HKT mpfSetupAndRun execution completed in 136.76 seconds. It returned ok:false: October, September and July price parsing each failed with `Incomplete bilingual identity at 588`. This is a row parsing failure after Excel conversion, not evidence that Drive conversion failed. The live parser was corrected to keep records with English identities when translations are absent, and skip only records missing essential identity. A single mpfRunAll validation was started at 23:39:24 HKT; obtain its final result before another run.

## Repository integration

BusinessDatabase.gs reads the existing 基金資料, 強積金計劃, 供應商, 基金回報, 基金費用, 基金風險 and 官方網站 worksheets. It adopts the existing dated official long-term returns and FER independently of unresolved short-term prices. Unavailable fields remain null. Unknown provider identities are explicit unresolved groups and are not inferred from fund names.

mpfRefreshBusinessData creates append-only per-fund snapshots in the existing 歷史數據 worksheet. It deduplicates content, verifies the complete dataset digest and readback before moving MPF_BUSINESS_SNAPSHOT, and retains MPF_PREVIOUS_BUSINESS_SNAPSHOT. mpfRollbackBusinessSnapshot validates an existing snapshot before changing the pointer. These functions have not yet been installed or exercised in the live project.

PrivateRead.gs can serve a business snapshot through the existing private RPC authorization. The frontend supports google.script.run when hosted inside GAS, alongside its existing HTTPS transport. Hosting and deployment integration remain incomplete; this RPC support alone does not connect the current GitHub Pages App. No new public read endpoint or authentication credential is introduced.

## Remaining delivery work

Complete provider mapping from official identifiers, individual official links, verified short returns where evidence permits, live source ingestion and target-month validation, monthly scheduling and retry, integrated GAS hosting/transport, deployment update retaining its existing URL, actual responsive Browser QA and PWA runtime verification. The existing manual snapshot flow remains available for compatibility; its historical requirements do not impose additional preliminary approvals on the authorized existing integration.

Run npm test. Tests use mocked Google services and do not substitute for actual Apps Script execution or deployment verification. PR #1 remains Draft and must not be merged without final Owner approval.
