# v1.23.10 기억하는 코트 / v1.23.11 명예로운 코트 — 독립 선행개발
Base: dev/v1.23.04-joyful-court (game trophy four categories; no changes to predecessor).
Status: isolated branch UI integration in progress; no release registration or deployment. Existing source entry points connected in this branch only; authoritative 2026 participation and full population aggregate remain disconnected.

## UI integration contract
Load core, UI and scoped CSS after the existing trophy module. Every new medal or trophy anchor links directly to honor-hall.html?school_id=...&kind=...; no intermediate dialog. Use existing shared card builder for search/region/home cards:
- call BeaguHonorUI.card(card, record, policy) after authorized record arrives. Existing header meta holds the medal before likes/views. Clear stale slots on school or tier change before requesting data.
- supply a dedicated trophy span alongside .glory-points-value, without moving the play link. Call BeaguHonorUI.wireTrophies(span,id,verifiedSnapshot,level). Replace the v1.23.04 placement call for that scope rather than adding duplicate trophies.
- school-report.html: call detail(hero,record,policy,{schoolId,level}) for top header, and wireTrophies in the existing game points area. Do not modify existing like/view controls.
- rising list, official game ranking list and result screens: use the same medal()/wireTrophies() in a dedicated slot; preserve their own order, ranking and links. If unauthorized or no verified data, no medal. On tier change clear existing DOM synchronously; ignore outdated responses.
- honor-hall.html: call mountHall(payload) from an existing authenticated bulk read pathway when integrated. A selected school is read from an allowlisted ID in query only; rank display requires an entire verified same-tier school universe. Never send private rows to Lv.0/1 and never use query parameters to infer tier or scores.
- Preserve browser back behavior; restoring exact search state/scroll is an integration requirement, not verified yet. No separate 9-dot menu.
- Mobile 390px and long school names: icon-only label at narrow width; actual browser layout/focus/touch validation still required.

## Inputs and security
record: {schoolId,name,scope:"verified_complete_visible_years",level,years:[year,...]} — school-level deduplicated *valid survey participation*, not non-null score inference. Empty verified array differs from unavailable. No response counts or raw answers.
policy: {level,completedOrActiveYears,visibleYears} from server-authorized projection; current 2023–2026, Lv.0/1 may receive at most 2023–2025, Lv.2 full. Incomplete visibility shows "공개 기록 N회" only, not 전회 or definitive points. No lower-tier aggregate or ranking to infer restricted 2026 record. Existing game visibility Lv.1/2 preserved.
gameSnapshot: verified_complete with categories total, volleyFastest, volleyScore, runScore, each unique school/rank. Fail closed on incomplete/malformed snapshots.
payload: {scope:"verified_complete_school_universe",policy,schools,gameSnapshot}; full authorized population (not only top ten or current page). Authority/completeness of these markers must be guaranteed by the existing server, never asserted by arbitrary browser input.
No fetch, storage, secrets, DB changes, scheduled jobs, new CI or browser dependencies. Existing official checks must run only on integrated candidate.

## Provisional score
Current annual participation: 100/60/30/10/0. Four categories: each rank 1/2/3/4–10 receives 2.25/2/1.75/0.75; all games combined at most 9. No participation tier can be overtaken by games. 100 is base points (not a capped percentage); 109 max. Equal scores share competition rank; tied tenth included. For later years provisional increments 10 per partial additional year, cap 90; revisit before new year release. All points distinct from existing accumulated game points. User approval required for exact scoring and lower-tier display proposal before integration.


## Independent integration follow-up (2026-12-04)
Candidate before this note: bf08816ea9c445225e04f39ecefd859ecfac063d.
- Wired home/search/region shared cards and report header to already-loaded public 2023–2025 participation indexes. Shared public-file fallback on rising/game ranking/hall pages, one in-flight promise, no per-school call.
- Replaced the isolated branch's game placement adapter to keep play controls in their original DOM positions and append trophies in a dedicated points slot (detail: existing hero-foot). Existing trophy glyphs are reused; visible award links go directly to honor-hall.html.
- Rising list uses separate links outside the school link, existing verified level and shared official rank loader; rank board displays a trophy only for the already displayed public category/rank. Private trophy slots removed on logout/access change; stale requests rejected by epoch.
- The hall can boot from the existing public historical file and show the selected school's public participation record; it does not compute or claim an actual national honor ranking without the full authorized universe.
- Actual repository source checks: 22/22 static integration assertions, 12/12 minimal mock DOM tests (insertion before likes, partial label, idempotence, malformed input, direct links, no duplicate slots, downgrade, logout, detail demo and point handling). Prior 9 unit checks were not repeated. These are not official CI or actual browser checks.
- 390px CSS rules added; actual Safari/WebKit rendering, wrapping of long names, keyboard/touch and exact back/scroll restoration NOT verified. No browser installed.
- Remaining: authoritative 2026 valid-participation indicator and complete universe from existing authorized pathway, hall Lv2 loader with permission lifecycle, actual official game rank availability, existing release verification, asset cache version alignment, integration into final predecessor SHA. Do not infer participation from percentile or expose hidden 2026 records through a rank. Game result screen wiring and final predecessor merge remain to verify.
- No operating DB changes, server application, production deployment, Vercel, new CI, or Chromium installation. Branch-only changes.
