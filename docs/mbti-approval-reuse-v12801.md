# R6 approval reuse review — not a publication decision

Read-only review of existing production function definitions and schema:
- Existing MBTI r6f publisher verifies enabled owner and active MFA, binds the registered edition atomically, and accepts only BLOCKED_PENDING_REVIEW private aggregate drafts. Do not change that guard to approve drafts.
- Existing percentile scope review concerns the percentile report source version, and explicitly returns publication_approved=false. It is not MBTI aggregate approval.
- School-level basis reviews, holds and revocations remain relevant eligibility conditions, not aggregate publication approval. Level-wide approval lacks binding to the exact aggregate content, edition, permitted fields, and current scope.
- The inspected mechanisms do not provide a verified MBTI aggregate-specific approval and revocation record.

Possible no-new-table design (requires explicit approval and implementation): use a separate review manifest in the existing private edition JSONB, written and revoked only through an appropriately reviewed extension of an existing owner/MFA administrative path. Do not accept review claims from browser or registration payload. Bind the decision to canonical aggregate content digest, edition, allowed types and fields, consent, source-cell and differencing review. Define transaction locking, replacement/withdrawal invalidation, audit record and reader privileges before implementing. No alteration or persistence is authorized in R6.

The dormant projection candidate takes hypothetical trusted server inputs. Its positive tests use synthetic approvals and are not evidence of authorization or source-cell privacy. It checks scope equality, edition/digest equality and permitted fields; it does not itself compute a trustworthy digest or retrieve a decision. It is not imported by the API or browser. Existing R5 lock remains active. No real aggregate response, SQL runtime validation, server changes, or release registration.

Stop here until the administrator chooses: (A) separately approve design work on the existing private JSONB approval lifecycle and owner/MFA administrative path, with no live writes or publication; or (B) keep statistics locked and prepare an explanations-only release. Do not repeat unchanged discovery or successful checks. Historical research remains separately blocked until verified and approved.
