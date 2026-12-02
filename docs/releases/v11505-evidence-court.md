# v1.15.05 증명하는 코트

Preserves the existing 41 workflow identities and administrator authorization. The reporter creates a byte-level SHA256 manifest only after a successful upstream collection, with exact repository, candidate SHA, baseline, version, workflow run ID and attempt. It verifies the two actual report files before upload. Each retry uploads a distinct artifact named release-readiness-attempt-N. Failed attempts may have diagnostic artifacts but cannot pass evidence validation.

After the reporter succeeds, download and extract the matching attempt's artifact through GitHub Actions. From the exact candidate checkout run `node scripts/release-manager/verify-release-evidence.cjs --verify-final /path/to/extracted RUN_ID ATTEMPT`. This checks the manifest, validates report semantics, rechecks live production and candidate inventory and compares every run ID/attempt with the current 41 green workflows. Any changed attempt requires fresh reporter evidence. The final link is emitted only on success; the administrator still has to approve. This is a checksum and consistency mechanism, not a cryptographic signature or independent attestation of GitHub authenticity; use the official workflow artifact as source.

No automatic reruns, registration, deployment, database writes or edge changes. Predecessor approved deployment run 46753297967 succeeded.
