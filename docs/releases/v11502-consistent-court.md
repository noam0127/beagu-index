# v1.15.02 일관된 코트

Candidate-only; no operating DB, edge function, deployment, Vercel, or user feature changes.

Single source: `scripts/release-manager/candidate-source.json`. For a new candidate, change version, name, summary, branch, predecessor version/SHA, and test list there; run `node scripts/release-manager/generate-candidate-metadata.cjs --write`. Commit the source and the three generated compatibility files together. CI checks byte-for-byte projection and rejects drift. Historical roadmap entries are preserved. Existing production/administrator schema stays unchanged.

Read-only live check: `node scripts/release-manager/read-live-production.cjs /tmp/beagu-live-release.json`; then `node scripts/release-manager/candidate-preflight.cjs /tmp/beagu-live-release.json`. CI repeats these before and after the inherited regressions. Existing administrator recheck on preview/apply remains unchanged. No automatic deployment.

Evidence of predecessor publication: GitHub Actions run 46638877644 reported production build eae21c01 and successful v1.15.01 release. Direct live HTTP is verified in candidate CI.
