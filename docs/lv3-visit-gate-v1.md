# DEV-0757 — authenticated revisit gate candidate

Status: DRAFT, not installed; no entitlement issued. Candidate SQL intentionally outside the migrations directory.

## Evidence (2026-12-12)
- Release ledger #501 reports v2.00.11 / 88e19c3f07051f8cc82a16e5f56203e5d440cbda. Reviewed exact GitHub level API, earned authorization migration, telemetry gateway and visit-stats source.
- Telemetry accepts a browser-provided UUID and event, with no X-Beagu-Session authorization. Its page events and presence cannot prove two visits by an earned individual. Do not backfill eligibility from these, raw analytics, or merely session creation.
- Read-only production/staging schema checks: existing session fields and earned RPC match; both environments grant service_role session SELECT/UPDATE and earned RPC EXECUTE; anon/authenticated cannot execute earned RPC. Production service_role has beagu_private USAGE but lacks direct referral table SELECT/UPDATE; staging has no beagu_private USAGE. Do not broaden grants to existing private data. New dedicated non-exposed schema was absent in both.
- Existing operation contains an old feature-flagged account path. Do not enable it, reuse its credentials or change access_level to 3. Existing API remains unchanged; its runtime flag status was not inspected.

## Gate
Observe only after a valid personal earned Lv2 session and clear notice about eligibility counting. Server time, one row per existing bound visitor; count capped at two. Once eligible, erase last activity timestamp. No raw visit events, pages, IPs, new identity or actual school. Status is read-only. No user-supplied visitor, count, time or level. Server hashes existing session token; RPC is service-only, security invoker. Unique key and FOR UPDATE serialize tabs/devices; session FOR SHARE prevents concurrent deletion/rebinding during operation. Recheck earned status and expiry before returning; no entitlement can be derived from cached gate output. Existing earned RPC does not lock its source row; a concurrent disable can race the final check. Therefore future profile write/read must independently and atomically verify current authorization/revocation at persistence boundary. Do not treat visit eligibility as authorization.

30-minute inactivity threshold is a proposal; validate with owner before production. Authenticated visible activity must be connected sitewide and refreshed while active; counting only challenge opens would misclassify ongoing use. Existing authenticated usage is not retroactively qualified from anonymous visits. The eventual UI must distinguish an unavailable gate from one visit. Pending: endpoint with strict request validation, server-side bounded admission and no-store; sitewide authenticated heartbeat; retention/deletion policy for incomplete gate state and cleanup on withdrawal/deletion; actual isolated staging SQL installation/tests with synthetic identities; profile storage, consent revocation and current grant; mobile and official CI. Do not collect in production before these requirements and #501 authorization.

## Verification
Read-only fixture SQL: tests/lv3-visit-gate-v1-cases.sql; 10/10 transition expression cases passed on the staging PostgreSQL on 2026-12-12. Formula checks do not verify locking, grants after install, RPC routing or real identities. No production/staging schema/secret/endpoint changes.
