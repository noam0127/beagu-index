# #592 print pagination compatibility audit — 2026-12-10

Development only, #593 draft, #501 HOLD. No publication or approval. Baseline 02a157f2e32b0c2e47a0cfca31e32ed720c1f54a.

Change: wrap each report section paragraph and adjacent source note in one physical block; apply print-only break-inside/page-break-inside avoid and paragraph break-after fallback. Removes dependency on CSS :has() for this relationship. No change to evidence, report JSON, public scope, or numeric values. Long blocks exceeding a page may still split.

Actual Chromium PDF boundary test: extracted a public school report paragraph and source catalog entry from baseline generator, reproduced relevant CSS with synthetic page-position spacers, compared old/new at 13 positions each (26 PDF prints). Both variants 13/13 body and note on same page; max two pages per sample. All A4 sizes, visible source URL, hidden header/button verified by PyMuPDF; new variant page 2 rendered to PNG and visually inspected. This is a reduced excerpt fixture, not a complete report, not evidence of fewer failures in Chromium, nor Safari/iOS/Android verification. New group improves structural compatibility with engines lacking :has; no claim of observed baseline failure.

Actual generator (pinned public static files, synthetic participation certificate, isolated V8 without CLI): representative school/office/province/ministry/national 5/5 rendered; 742 paragraphs have one group with adjacent source; after reversing wrapper/CSS only, byte-identical to baseline HTML; JSON roundtrip exact. Shared renderer change applies to 6,564 candidate reports. Added five-level regression assertions; complete Node test and official CI not run. New internal research ledger v2.88 read-only checked for approval markers; no new approved evidence established; public research-stories-v1 remains 2026-12-08. No internal values copied.

Next: full report browser/PDF testing and older/mobile print engine verification; continue official funding source verification. No real output-tree or PDF corpus generated.
