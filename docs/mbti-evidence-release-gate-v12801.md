# v1.28.01 — aggregate release gate (R4)

Status: **blocked; implementation preparation only**. This document is not an approval, a migration, or a deployment instruction. No private numbers or school IDs are embedded.

## Approved-data path, conditional on separate review

Reuse the registered-edition private aggregate and the existing school-culture Edge Function and existing SQL reader if their owners approve an extension of those existing components. No new database object, RPC, API endpoint, scheduled task, or dependency is required in this proposal. Existing school-batch behavior must not change.

1. Authenticate and determine the effective level on the server using the existing session/identity gate. Proposed conservative aggregate level is Lv.2; do not broaden any existing entitlement. Keep the general type explanations independent.
2. Within a single trusted database statement/snapshot, resolve the current contiguous registered edition; check current authorized aggregate scope with existing registered hold, latest revocation and optional automatic hold gate. Reject malformed/missing scope, incompatible gate, edition change, and any membership mismatch. The R3 offline audit is not a runtime authorization result and cannot be cached as proof of later eligibility.
3. Require a separately approved publication decision bound to the exact edition, scope, allowed metrics and privacy-reviewed content. The currently blocked privateAggregate flag is not sufficient, and a client-supplied flag, a successful audit, or an administrator's UI session must not substitute for a verified decision. If no existing persistent mechanism can represent this approval and withdrawal, keep the feature blocked rather than create an unofficial bypass.
4. Reuse the existing source builder's school-weighted definitions, minimum 10 schools per group/metric, minimum cell protection 5, complementary suppression, and omission of prohibited questions and free text. An offline review of means alone cannot certify source-cell privacy. If scope changes, block the whole aggregate until a fresh approved build; do not subtract a withdrawn school's contribution in the client.
5. Return only approved aggregate display fields (see dormant view adapter); no school identifiers, scope list, raw responses, unpublished research, private payload, or credentials. Never read private schema through a browser. Existing RPC has no aggregate response contract today. Any extension of the existing reader requires explicit review and isolated testing before server application.
6. Request once per authorized view, only if an approved route exists; share concurrent identical requests, no durable or cross-user cache. Return no-store and fail closed. Clear visible data and invalidate in-flight results on logout, level downgrade, expiry, tab hiding, edition changes or errors. Review withdrawal freshness before allowing reuse. Do not poll or issue per-school batches to assemble population statistics.
7. Historical research is a separate evidence stream. Require source version, analysis date, sample unit/size, model and independent reproduction, limitations and explicit publication approval for each finding. Never use old research as fallback or label general research as an empirically demonstrated type-specific association.

## Decision checklist

- Approve aggregate access level and permitted metrics/question groups.
- Confirm consent, disclosure and small-cell/complementary suppression review for the exact registered scope.
- Identify an existing durable publication/withdrawal decision mechanism that is valid for these aggregates, or retain blocked state.
- Approve the narrowly scoped change to the existing SQL reader and Edge Function in an isolated candidate; review and server application are distinct approvals.
- Verify real authorized/unauthorized requests, edition change, hold/revocation, no-store and stale DOM clearing before enabling the view.
- Approve each historical research finding separately; unresolved findings remain hidden.

The R4 presentation adapter is deliberately not imported by the page. No request path, permission change, or public data delivery is enabled. The existing page continues to show dashes and methodological guidance. No release candidate registration while mandatory gates remain unresolved.
