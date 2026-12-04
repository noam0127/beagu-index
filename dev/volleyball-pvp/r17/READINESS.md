# R17 — v1.26.00 초대하는 코트: registration readiness
Preserved parent R16 0bb67b60246bbb9e3547b511e77d0bcc3bc9ba2f. User reports v1.25.01 deployed. New observed main 803d30d0232bcdb1f0dfc220647facac3ea7e536; PR 414 remains open/unmerged with reference head 8c0ce11673827c5f49a6b658046c92f4ce56c3da. Direct public website and release-candidate.json retrieval unavailable. No actual production SHA established; no merge.
New cross-interface source checks: 8/8, not runtime tests:
- picker returns selected school: PASS
- picker server response verifies school ID and eligibility: PASS
- picker lock during game is available: PASS
- existing ranking authenticates requests: PASS
- existing ranking helper has request interface: PASS
- duel adapter accepts injected request and school ID: PASS
- duel adapter validates official returned eligible school ID: PASS
- original solo picker remains independent: PASS
Reference blobs: picker 1e872db7e580e9fa2ad51d988a866a2b2371c8cb, ranking 834ece416c785e70261739a3fcc01d6d199ff83a, game 70ee9d26edef48e15956f1caf7c34f65d5969d7d, isolated adapter 7a9d043f4580e4bd9e03ecabf72c629fdb44f660.
Integration handoff: retain exact confirmed v1.25.01 solo page/physics and original authenticated ranking.request binding. Use existing picker.get(), verify eligible canonical school_id, lock picker for active/queued room, unlock on cancellation/finish. Both participants need their own official duel session before gameplay, and each submits its own final stats after a normal terminal result. These are requirements, NOT implemented wiring. R16 API candidate remains under dev, not enabled. Its ticket is mode binding only, not proof of participation. Actual live submit and database retention/fastest-time behavior unverified. No new HMAC or old success tests run. Actual WebRTC two-device testing environment still unavailable; do not repeat old blocked browser attempt.
Registration: BLOCKED. Required: confirmed production v1.25.01 source, actual match gateway + real picker and session wiring, official API approval and actual save verification, actual WebRTC connection and error recovery, final release metadata and existing checks only. No administrator quick-update link generated; do not register dev-only files as installable release. 
No production writes, new DB/RPC/CI/Chromium, server application, merge/deploy/Vercel. R17 contains verification record only.