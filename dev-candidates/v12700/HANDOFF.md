# v1.27.00 한눈에 보는 코트 — isolated integration handoff

Base: 5bd3875de545aff9499d87e75396c52f69fe597e (v1.23.06 candidate). Do not treat it as current production. Earlier versions remain independent; no merge, PR, production rollout or server application was performed in this session.

## Implementation
- R1: admin.html navigation groups, quick actions, reordered existing site metrics, traffic/keyword status panels. Original form tags, script references and IDs checked at first change; edited-sheet link now opens the original disclosure.
- R2/R6: existing MFA-gated dashboard response produces a private period report without new network calls. Today is in progress; 7d/30d are rolling intervals, not calendar week/month. No persistent scheduler, historical daily report or new delivery was created.
- R3: js/beagu-traffic-source-v12700.js isolated candidate; not included by the public page scripts. Fixed source categories only; no raw URL, referrer, query, UA or new identifier emitted. Exact Git blob 5e86ffd82ebfeb2704a9b62fd48ecbbea062fcc4 verified with local Node syntax and 16 URL tests. Existing source allowlists in both beagu-telemetry-v2 and beagu_record_visit_dimensions_v1 do not permit new categories.
- R4/R5: dev-candidates/v12700/keyword-and-conversion.cjs contains isolated Search Console request/normalization and same-cohort conversion guard. 15 pure function assertions; no OAuth, no network, no persistence, no frontend linkage. Minimum two clicks, bounded list and basic sensitive-looking term filtering are provisional design choices; review before activation. No promise of anonymization.
- Existing AI/device/OS and referral-funnel metrics are retained. AI referral is not citation rate; external links are not survey submissions.

## Data contract and next integration gates
1. Read-only metadata confirmed existing visits columns measurement_source, measurement_channel, measurement_device, measurement_os, measurement_page and no CHECK constraints; current record RPC explicitly validates allowed sources. Expand Edge + RPC in lockstep only after migration/permission review and isolated tests. Add service-only aggregate output to the existing authenticated dashboard; no raw records or URLs. Preserve retry and old-client compatibility, rate limits, MFA, RLS and existing AI data. Never reclassify historical other/direct records. Define source-wise unique counts as overlapping, not additive. First observed external event in period is not session landing without session data.
2. Forms confirmation URL candidate: https://baeguindex.com/?utm_source=google_forms&utm_medium=survey&utm_campaign=2026 . Do not edit live Forms without approval. UTM can be shared; it is attribution evidence, not proof of submission. docs.google.com origin-only referrer can be ambiguous. Search-provider domains alone are estimates, not proof of a keyword.
3. Google Search Console API (https://developers.google.com/webmaster-tools/v1/searchanalytics/query) supports aggregate query rows with property authorization and limits. Provider dates and availability must be shown; don't equate Search Console clicks with unique website visitors. Verify property authorization and read-only server credentials before implementing network collector. Keep secrets off GitHub Pages. No token was obtained. Naver official report (https://searchadvisor.naver.com/guide/report-expose-ctr) provides keyword TOP30 with reporting delay; supported automated retrieval not verified. Link official tool rather than fabricate data or scrape authenticated pages.
4. Conversion denominator and verified submit numerator must be the same cohort and time range; existing link counts do not provide this contract. Do not add identifiers to survey responses or collect email/phone without explicit approval.
5. Connect approved aggregation to dashboard, add missing calendar-day/week/month reports and source attribution, evaluate existing scheduled reporting reuse. Current report is on-load only.
6. Before final integration: inspect latest completed predecessor, review all changed files for conflicts, run only new/affected existing checks; validate actual authorized and denied access, mobile 390px and desktop using available browser. No new CI or Chromium. No Vercel. No production writes or deploy without approval. Only create one final easy-update link after registration eligibility is proven.

## Evidence
R1 structural checks: 7 initial conditions true. R2/R6 formatter: 7 assertions. R3 exact final URL classifier: 16 Node cases + syntax, earlier prototype 24 cases not counted as final regression. R4/R5: 15 isolated assertions. Full admin-browser verification, server integration, formal CI and registration eligibility not established.


## Lightweight scope override (v1.27.00)
Preserved prior head fa89ae02e0d4a0eec0af01d1d9af66701dd2f421; prior tests are historical evidence, not rerun.
- Active release scope: admin category navigation, quick links, existing metrics and AI/device data, on-load report using existing authorized aggregates, official search-tool links and inactive Forms UTM preparation.
- Removed the new traffic response field and restored the existing dashboard Edge Function byte-for-byte to base 5bd3875de545aff9499d87e75396c52f69fe597e. No server deployment required by this lightweight change. Removed the unused new traffic renderer and empty table; no new network request.
- Archived candidate classifier, API adapter, aggregation/SQL and policy notes remain in history/repository but are NOT in the integration allowlist; do not activate, migrate, deploy or bundle them. Privacy notice revision, retention changes, automatic keyword retrieval and new storage are deferred. Individual conversion is excluded.
- Existing report is generated on page load/period selection, not a new scheduled report. No actual Forms count until separately approved. Existing admin role gate unchanged; navigation cannot reveal hidden/inert sections.
- Integration allowlist: admin.html and js/beagu-admin-access-v1.js only; adapt to latest completed predecessor, preserve its server and assets. No new CI, Chromium, DB, Edge Function, or Vercel. Actual desktop/mobile browser and integrated registration not yet verified.
- New lightweight source assertions: 12/12. Static only, not live verification. 

## Visit graph refinement
- Based on 2f7cbbcac23601868aa2208955177a0128d6f84d; preserve 12 prior light-scope checks without rerun. Only admin.html and existing JS changed; inline scoped CSS avoids a third integration file. No library, DB/RPC, CI or server edits.
- Existing dashboard RPC supplies date-level views and distinct visitor counts, maximum 120 active dates; hourly RPC supplies views only. Week/month bars use daily visitor sums (person-days), not invented cross-day unique visitors. Selection-period aggregation remains; month single bar is expected if only one calendar month is selected. Actual live query confirmed three months in all-data range. Missing values are not zero, future today hours are not yet collected. AI source count 0 among measured events, not proof of no AI-origin traffic. No raw visitor IDs queried or displayed.
- 22 new isolated data/structure assertions passed. Actual 390px browser and login verification pending. No production writes or deployment; no final integration.

## Version reassignment — v1.28.00 한눈에 보는 코트
- User requested v1.28.00; independent branch dev/v1.28.00-overview-court derived from 28dad4094cfc06f44322902636675fd41c069e05. Existing v1.27.00 overview branch and all previous evidence preserved. Do not renumber the separate v1.27.00 기록하는 코트.
- Only version metadata and admin JS cache-busting token changed; no feature expansion. Preserve 28 prior visit-graph checks and 12 prior lightweight checks as historical evidence, not new verification.
- v1.27.00 기록하는 코트 candidate 71756b28d66e43e298c0f9d2ce26f0f4e6d4d827: six existing PR CI runs completed successfully at review. Its admin.html and js/beagu-admin-access-v1.js blobs exactly match the original overview base 5bd3875de545aff9499d87e75396c52f69fe597e. This establishes file-level transplant compatibility with that candidate, not a completed integration or deployment. Confirm actual selected release base before transplant. Preserve all other predecessor files; only transfer admin.html and admin JS, plus final release metadata. Archived experimental modules/SQL remain excluded.
- Earlier v1.26.00 invitation branch not released/merged as verified by current history; no bypass of earlier dependency or deployment restrictions without explicit authorization. Actual predecessor registration and production version not established. Mobile 390px/desktop and AI end-to-end verification still pending. No release registration, PR merge or deployment.

## Version reassignment — v1.28.05 한눈에 보는 코트
- User approved v1.28.05. Independent branch dev/v1.28.05-overview-court from 44f4c332fd48126c814a08d091e301def82a0783; prior overview branch and its verification evidence remain intact.
- Version metadata and admin JS cache key only; feature code unchanged. No new validation or deployment. Preserve all previous restrictions and existing successful tests.
- Confirm latest actual operating base and release-number uniqueness before final integration or registration. Another project candidate may use the same proposed number; do not renumber or overwrite other candidates. The earlier v1.27.00 predecessor check did not establish actual application. No integration or easy-update registration yet.

## Version reassignment — v1.28.06 한눈에 보는 코트
- User approved v1.28.06 to avoid the planned v1.28.05 열린 코트 collision. Independent branch dev/v1.28.06-overview-court derived from eca36dc7ada1f85f077b5f9a63ace9e729ab3879; all prior candidate branches and evidence preserved.
- Only release metadata, admin script cache key and this handoff updated. No behavior change or repeated validation. Final integration must use a verified actual operating base and allowlist only admin.html, js/beagu-admin-access-v1.js and release metadata. Other candidate code and public-data policy must be preserved. No registration or deployment until eligible.
