# v1.27.00 policy release gate — 2026-12-04
Status: BLOCKED FOR ACTIVATION. Independent candidate only. No production changes or policy publication.

## Evidence from existing code and read-only project metadata
- js/visit-stats.js: stable browser UUID in localStorage (sessionStorage fallback), event UUID, page and visit dimensions; heartbeat at most once per minute. Existing code has no explicit expiry for the persistent UUID.
- js/beagu-measurement-v1.js: source/channel/device/OS category output; no raw URL or UA output. Existing visits database columns also include visitor_id, event_id, page, visited_at, visit_day and measurement_page.
- js/search-telemetry-v1.js: confirmed school ID/event/page/level/action UUID and visitor UUID transmitted to existing RPCs. Comments describe rotating hashes/rate limiting; server-side retention and linkability still need verification. No new individual search logging authorized.
- js/beagu-page-performance-v1.js: visitor UUID transmitted for sample collection; server-side storage/retention not certified by the client comment.
- Supabase project metadata: primary region ap-northeast-2 (Seoul); visits RLS enabled; no visits policies returned. This does not establish all grants, backup/support/log processing locations or lawful transfer basis. Read-only cron metadata showed one active interest cleanup job; visits deletion/retention not established. No raw visit or survey rows were retrieved in this review.
- privacy.html and privacy-policy.html absent at examined candidate ref; about.html and release-policy.html contain survey privacy principles, not a complete verified analytics privacy notice. Exact currently applicable privacy notice, Forms consent text, Google processing location and contractual transfer conditions remain unverified. Absence of those two filenames is not proof that no policy exists.
- The existing release-policy page describes survey disclosure, not consent for linking survey responses and browsing history. Do not create such a join.

## Required gates (server evidence, never browser-provided flags)
1. Match actual data flows against the current published notice; verify lawful basis, purpose, data categories, rights and contact procedure.
2. Verify raw event and browser-token retention, deletion, aggregate retention and actual deletion job results. A provisional 30-day raw retention target is not an approved change. Do not delete existing data or alter TTL without separate approval.
3. Confirm processor/recipient roles, actual countries, transfer basis and required safeguards/disclosures for Forms, cloud services, backups and support. Seoul DB region alone is insufficient.
4. Restrict source output to fixed categories, preserve old source records, count UTM as evidence not submissions, do not capture full referrer/URL/query, no new identifiers. Origin-only docs.google.com is ambiguous; tag is evidence, not proof.
5. Google Search Console only: verified own property and webmasters.readonly credential, fixed official endpoint, final aggregate data, bounded date/row request, no logs/storage of raw terms or secrets. Initial candidate displays only explicitly allowlisted generic terms with >=5 clicks; this is a provisional minimization choice, not proof of anonymization. Expanding topics requires review; no automated scraping or reconstruction of withheld queries.
6. Naver: official report link only until supported programmatic access is established. No authenticated page scraping.
7. AI: own-site attribution only, no AI conversations, automatic answer extraction or citation-rate claims.
8. No individual cross-dataset linkage. Actual survey conversion unavailable unless independently validated aggregate same-cohort evidence exists without individual tracking; keep counts separate.
9. MFA/allowlist, least privilege, no-store responses, suppression and authorization checks on new output. No client token, credentials or raw events. Approval must precede activation; no new CI or Chromium.
10. Complete predecessor merge readiness, changed-file checks and actual eligible admin registration before single update link.

## Official references
- https://developers.google.com/webmaster-tools/v1/searchanalytics/query
- https://developers.google.com/terms/api-services-user-data-policy
- https://developers.google.com/identity/protocols/oauth2/policies
- https://searchadvisor.naver.com/guide/report-expose-ctr
- https://openai.com/policies/terms-of-use/
- Korean Personal Information Protection Act: Articles 15, 21, 28-8, 30 (https://www.law.go.kr/)

## New implementation evidence
policy-gated-google-keywords.cjs: 16 mock assertions passed, including each of nine gates separately blocking network requests, no token, invalid range, allowed topic restriction, malformed/error responses and empty provider result. No actual token, provider request, server deployment, retention mutation or Forms change. The module is an isolated candidate, not active authentication or production integration.

## Follow-up review — policy source found, activation remains blocked
- Google Drive document titled 배구지수 개인정보 처리방침, effective 2026-06-19, was read. It expressly applies to email newsletter subscriptions, lists email and optional preferences, specifies two-year retention, and names Google and NAVER for that service. It does not cover persistent site visit UUIDs, browsing telemetry or Supabase. Do not treat that document as the current website analytics notice or borrow its retention term. Original document unchanged. Private source identifier/contact details intentionally omitted from this public repository.
- 2026 survey response spreadsheet metadata found, but respondent-facing consent notice not obtained. No respondent rows read and no Forms change. Need exact published survey notice and publication/transfer review.
- Read-only aggregate visit age check on 2026-12-04: earliest day 2026-10-26, latest day 2026-12-04, 265 records older than 30 days, zero older than 90 days. This is an observed snapshot, not a retention guarantee. Catalog search for a visits deletion function returned no matching function; direct/external cleanup remains possible and unverified. No deletion performed.
- R3 new server-only module traffic-server-gate.cjs: eight evidence gates plus admin authorization, fixed previous completed KST week, minimum five distinct browsers, strictly validated aggregate output. 14 new mock assertions passed. The fixed-week restriction is provisional to reduce overlapping-range inference; no general proof of anonymity.
- R3 admin.html + admin-access + existing dashboard Edge candidate: UI accepts only the bounded aggregate contract, clears rows on unavailable/blocked/period change, and server returns policy_blocked after existing authorization. No new RPC is called. Seven new UI assertions and four source-structure assertions passed. The SQL draft traffic-weekly-rpc.sql remains outside migrations and unexecuted; it is not a verified DB change.
- Earlier 25 assertions retained without rerunning. New 25 assertions in this round only. Do not confuse mocks and static assertions with live auth, browser or database integration tests. Actual provider credentials, full approved collection week, grant verification, notice publication, retention proof, and final integration remain blockers.
