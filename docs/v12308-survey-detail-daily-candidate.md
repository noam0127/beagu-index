# v1.23.08 함께 만드는 코트 — 상세 참여 통계 독립 개발
## Scope
- survey.html: existing history area below D-Day, two tabs available at all levels; no per-school answers.
- Existing public counter request remains one per page. data-enabled="false" retains existing two-column SELECT; no new schema needed to open candidate. Switch to true only after approved server rollout and verification.
- The selected year, metric and sort are client-only; no request on tab changes.
- Missing values are null, never fabricated zero. Existing 2026 official submission count is the only detailed fallback; historical combined counter is not allocated to years.
## 24-hour cadence
Use the existing refreshBeagu2026Stats groups (school ID deduplicated) and officialRows from scanned-prelaunch-undated, with its existing lock. No extra raw read or school-directory fetch, no new physical trigger: the detail job is a rolling 24-hour gate on the existing worker; the existing 15-minute core pipeline is unchanged. A failed attempt does not repeat within 24 hours. Last successful snapshot is retained. No runtime installation was performed.
Proposed hook after national count publication inside refreshBeagu2026Stats:
`beaguSurveyDetailV1MaybePublish({groups,officialRows:scanned-prelaunch-undated,regionFn:regionOf},PropertiesService.getScriptProperties(),approvedPublisher,Date.now())`.
Isolate hook exceptions from core and log only a fixed failure code. The candidate publisher and existing endpoint receiver are implemented but not installed. The publisher returns true only after authenticated, atomic publication confirmation. No source row, school ID, free-text, personal identifier or credential in public JSON.
## Required approvals and activation
1. Verify 2023–2025 yearly official counts and distinct matched school IDs from authorized sources; summed official submissions must reconcile to historical public 18,797. Annual counts do not add up to the union of schools. Confirm historical scope separately from current official directory.
2. Confirm yearly denominators for 17 domestic regions based on the survey target population for that year; do not reuse current denominators for historic years without evidence. Overseas and unmatched rows may contribute to national totals but not domestic region sums. Missing denominators remain null. Confirm treatment of inactive/merged schools and regional classification.
3. Approve the publication floor (minimum regional school count). Candidate suppresses all regional school counts for a year if any positive regional cell is below the approved threshold; this conservative rule prevents simple complementary disclosure. Review historical unknown cells and other already-public totals for differencing risk before approval.
4. Add nullable JSONB survey_detail_v1 to existing public aggregate row through separately approved migration; verify read-only public access and existing two-column readers. Existing public-count endpoint must accept a separate authenticated, allowlisted detail-only update with bounded body size, exact schema validation, monotonic as_of, replay safety and no modification of basic counters. Do not implement by overwriting existing 15-minute counter values with a stale daily snapshot. No new Edge Function is needed. The candidate receiver uses the existing endpoint, a separate authenticated request header, 16 KiB cap, strict schema and disclosure checks, source count reconciliation, a rolling 24h server-side gate and compare-and-set on the existing row; only the JSON field changes. Enable both endpoint and script flags only after approval. SQL candidate is in the appendix; it is deliberately NOT an automatic migration.
5. Load approved history / denominator / minimum floor into private Script Properties. Install candidate helper and hook only with explicit approval. Keep feature disabled until verified daily snapshot exists. Enable UI data-enabled flag in the final integrated release only after the column exists and permissions verified.
## JSON contract
schema: 1; as_of: ISO UTC with milliseconds; years: exactly 2023, 2024, 2025, 2026 in order. Per year: year, submissions, schools, regions. Each regions array contains the 17 canonical names in fixed order, with region, schools, eligible. Counts are nonnegative safe integers or null. Region count <= denominator when both known, sum of known region counts <= national school count, national school count <= submissions. Rate calculated client-side only when both counts are available and denominator > 0. Public data are numbers and region/year labels only.
## Pending verification
Actual source reconciliation, approved historical scope/denominators, deployment of the receiver and SQL candidate, live script properties, integrated mobile and Safari rendering and official existing CI. No production change, no new CI/Chromium/Vercel.

## SQL candidate — DO NOT RUN before explicit approval
Existing public aggregate table only; no additional table, RPC or scheduler.
```sql
begin;
alter table public.beagu_home_cumulative_stats
  add column if not exists survey_detail_v1 jsonb;
-- Existing table RLS and grants must remain unchanged.
-- If table privileges are not SELECT-only for anonymous/authenticated roles, STOP.
-- No default, no backfill, no policy change. Existing legacy readers select two fields.
commit;
```
The receiver also requires an approved threshold (integer 5–100), as does the sender. No lower threshold may be used in this candidate. With any missing or small positive regional school count, all regional school counts for that year are withheld. Review differencing across daily snapshots and other public tables before enabling.
The existing basic counter response is authoritative for current submissions; a mismatched daily snapshot is rejected rather than rewriting the counter. The browser continues to read its old columns while disabled. Historical discrepancies and annual denominator scope must be reconciled before activation; never substitute edited-row counts or current school inventory for historical raw totals or historical populations.
