# v1.21.00 migration prerequisites
- Existing operating v1.20.15 user-confirmed; exact live SHA independently rechecked in gate.
- The live v1.20.15 quick update client requires 24 named legacy workflows. The candidate client supports exact six-workflow identities for v1.21.00 onward, preserving old verification for old versions. First transition cannot be assumed quick-link compatible; existing authenticated manual register route is separate and must not be used before official gate success.
- The current main release controller requires three class-diary tests inside the public archive. A version-aware controller patch is staged only in this candidate. Main is not modified or triggered. Official gate blocks if trusted main publisher is incompatible.
- Public retirement does not revoke directly callable deployed Supabase endpoints or Auth provider settings. Server function/application changes and production DB operations are prohibited; full backend retirement remains unverified and requires separately authorized work. No existing records deleted.
- Do not treat QA grouping or old successful checks as new SHA eligibility.
