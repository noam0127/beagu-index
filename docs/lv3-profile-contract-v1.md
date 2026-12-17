# Lv3 v2.xx → v3.xx profile contract v1
Status: independent development; no production collection or authorization enabled.
- Six nullable interest dimensions only. Null = unknown/unavailable; never invent official classifications. At least one known dimension required (development proposal).
- Caller must construct a server-owned versioned catalog from authoritative region/office/size/MBTI/64-type/grade sources, not from a client request. Region/office consistency required.
- Exact allowlisted request fields, explicit consent, current catalog and consent versions. Additional fields including name, school identifier, level, visitor identity and credentials rejected.
- Selection method is a user declaration; for confirmed predictions the server must compare with its own offered prediction before recording provenance. Server must derive subject from a currently authorized earned individual Lv2 and verified distinct visit count. No numeric elevation of existing access level.
- Only after successful transactional server persistence may the UI show Lv3. Re-read on reconnect; revoke and erase on withdrawal. No raw history, AI training use, or school identity collection.
- Existing public data permissions unchanged. Other feature teams use separately authorized, minimal read interfaces.
- Tests: node tests/lv3-profile-contract-v1.mjs (synthetic classification fixtures only). No real classification or live DB claims. Pending: authoritative catalog adapters, server session + visit gate, storage migration on non-production, API, UI and CI.
