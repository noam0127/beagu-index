# v1.18 integrated development plan

Two releases, preserving existing order and all feature and verification requirements.

| Version | Scope |
| --- | --- |
| v1.18.00 기억하는 코트 | Founding supporter candidate management, participation issuance register, exact participant-number search, retained use history and pagination; retain general account and existing referral management. |
| v1.18.01 보답하는 코트 | All former 이어주는 코트 scope: referral links, traffic, valid referrals, promotion, conversion and quality/fraud review; plus special-member benefits, contribution records, integrated UI/UX, privacy and comprehensive security. |

Base preserved: aea9e07b7f91d7e850c7df118d2c53627b00ee4d. No production or release actions authorized. No Vercel. Prior releases must precede this series. No feature or verification reductions.

v1.18.00: search by non-secret participant number, not raw participation code. Historical activity means surviving device-claim, referral-profile and session records only; absence is not proof of non-use. Unexpired sessions are not live presence. Founding supporters remain candidates until owner review; no designation or outreach. Four proposed read-only SQL functions and one existing Edge Function modification require separate approval; no schema or deployment changes performed. Existing member and referral functions retained.

Verification: preserve 41 official CI checks and at least 217 Chromium cases. Do not trigger workflows that write to production or publish. Isolated equivalent execution requires a safe environment, and must not be represented as completed official CI. No release candidate metadata change or registration until prerequisites and verification pass.

Integration: source 0be8d7c53312fcd309b4ce03e9c81da815a88484 and verification record d01cb8d925f272e4acfceeafa6ee2fcbf9238ade preserved. Current deployed v1.16.0 3c94df51168927a716bbca2c2b40c95844414e75 is the integration base. v1.17 has not been confirmed deployed; integration is not a release candidate. Do not develop v1.18.01 before v1.18.00 approval. All 41 CI and 217+ Chromium requirements remain.
