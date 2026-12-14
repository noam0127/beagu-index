# Home feed percentile mean — approved home release

This change adds a home-only common mean for every access level. It does not change the search-card calculation, the existing authenticated percentile endpoints, source data, or authentication policy. The user authorized development, verification, application and publication on 2026-12-15, conditional on the national affiliated-school sorting release finishing first. That dependency is verified by controller run 49358206346 (publish and independent ACK) and live v2.00.20 / 6cd2f8f0fe80da413b7b2a16b27b4d286b18babe. Deployment must preserve the then-current Edge Function bundle and add only this reviewed mean action.

## Calculation and coverage

For a school, take the arithmetic mean of the valid numeric annual percentiles available in 2023–2026. Each included year has equal weight. Zero is valid. Missing, withheld, unreviewed, revoked, and nonnumeric values are not zeros.

For a region, first calculate each school's mean as above, then average the available school means with equal weight per school. `schoolCount` is the number of schools with an available mean. `years` is the union of represented years; it does not mean that every school has all four years. A region's student and teacher counts elsewhere on the card are school averages from public basic facts, not this endpoint's `schoolCount`.

The school directory is limited to operating elementary schools. Regions use the existing 17 domestic province names and the existing `province + U+001F + office` identifier; the empty office denotes a province and `national` denotes the domestic aggregate. Changwon's Masan and Jinhae centers are combined as `창원교육지원청`, matching the home region feed.

Sources are limited to:

- 2023–2025: `beagu_school_report_yearly`, with `publication_status = 'PUBLISHED'`, `privacy_reviewed IS TRUE`, and numeric percentile in 0–100. Conflicting values for the same school/year make the requested projection unavailable. Duplicate rows with the same valid value do not weight that year twice.
- 2026: approved rows from the registered `2026 최종 편집본` in `beagu_edited_school_rows`. Active civic publication holds and the latest `REVOKE` at either existing access tier 1 or 2 exclude that school's 2026 value. Multiple eligible 2026 rows for one school, missing percentile keys, wrong types, or out-of-range values fail closed.

If no approved current edition exists at all, the action is unavailable. If the edition exists but an individual school lacks a numeric 2026 value, the school can have a partial mean whose `years` explicitly omits 2026. The UI must explain this coverage. There is no client fallback to an old static 2023–2025 average when the new endpoint fails.

## Publication consequence

An exact common mean is a publication surface. With the already public earlier values and four known included years, a reader can calculate:

`percentile2026 = 4 × mean − percentile2023 − percentile2024 − percentile2025`.

The same issue exists with other known subsets. Therefore this aggregate is not a secrecy boundary for the included 2026 percentile. The requested all-level presentation is implemented as an explicit new projection, with the old authenticated endpoints preserved. The all-level mean is included in the user-authorized home release. Existing authenticated endpoints keep their access controls, while this aggregate is deliberately public. Preview values must be clearly identified as synthetic.

## Server contract

`POST beagu-level-api` with JSON:

```json
{
  "action": "public_home_feed_means",
  "schoolIds": ["A000001"],
  "regionIds": ["national"]
}
```

This example identifier is synthetic. The request accepts at most 20 unique school IDs and 6 unique canonical region IDs, with at least one total identifier. Unknown extra fields, including a level or session field, are rejected. The existing 1,024-byte HTTP body limit also applies. The action uses the existing bounded read admission and does not authenticate or consume a session. Its SQL function is executable only by `service_role`; `anon` and `authenticated` have no direct execution privilege. The function runs with invoker privileges and adds no table grants.

The response contains exactly `schema`, `period`, `method`, `schools`, and `regions`. `schema` is 1, `period` is `[2023, 2026]`, and `method` is `available-year-mean-then-school-mean`. Every requested ID has exactly one row:

```js
{id, mean, years, schoolCount, status}
```

A `ready` row has a finite mean in 0–100, sorted unique available years, and a positive school count. A school row's count is 1. A `missing` row is exactly `mean: null`, `years: []`, and `schoolCount: 0`. Source/RPC errors, ambiguous data, unavailable edition, or malformed projection produce HTTP 503 with `HOME_FEED_MEANS_UNAVAILABLE`. No annual percentile, questionnaire field, or session data is returned.

## Browser adapter

Load `js/home-feed-percentile-mean-v1.js` before the home card renderer. It exposes:

```js
await window.BeaguHomeFeedMeans.loadSchools(ids, {signal, force: false});
await window.BeaguHomeFeedMeans.loadRegions(ids, {signal, force: false});
```

Both return `Map(id, {mean, years, schoolCount, status})`. Options are optional. Availability and validation failures reject instead of resolving a false missing value. `clearCache()` invalidates the common in-memory cache.

The adapter uses no session storage or token headers, sends `credentials: 'omit'`, combines same-tick reads, shares in-flight reads, splits requests at 20 schools / 6 regions and 900 encoded bytes, and permits two network requests at a time. Successful rows have a 30-second memory cache. Errors are not cached. Consumer cancellation does not cancel another consumer's shared request. Forced or cleared requests prevent older responses from overwriting newer cache entries; renderers still check that the target card belongs to their current render before painting.

## Local verification

The contract/action/adapter tests run without a network or database:

```sh
node --test tests/home-feed-percentile-mean-v1.mjs
```

To additionally run the real SQL against the synthetic fixture in an in-memory PostgreSQL instance, provide a locally installed `@electric-sql/pglite` directory:

```sh
BEAGU_PGLITE_PATH=/tmp/beagu-home-means-test/node_modules/@electric-sql/pglite node --test tests/home-feed-percentile-mean-v1.mjs
```

Development verification used `@electric-sql/pglite` 0.3.14 outside this git repository. All 10 tests passed, including the actual migration's arithmetic, source filters, holds, latest revocations and reinstatement, malformed/duplicate data, missing current edition, and service-role-only execution. These fixture results establish local behavior; they do not assert that the new RPC or action is live.
