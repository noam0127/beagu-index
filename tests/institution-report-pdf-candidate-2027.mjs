import assert from "node:assert/strict";
import fs from "node:fs";
import {buildReports,html} from "../scripts/build-institution-reports.mjs";
import {validatePdfCandidate,validateRenderedPdf} from "../scripts/render-institution-report-pdf.mjs";
const paths=["data/public-compare-school-directory-v1.json","data/public-2023-2025-school-records-v2.json","data/public-school-basics-2026-v1.json","data/research-stories-v1.json","data/regional-culture-stories-v1.json","data/history-participation-v12802.json","data/public-lv0-percentiles-v1.2.json"];
const ds=paths.map(p=>JSON.parse(fs.readFileSync(new URL("../"+p,import.meta.url),"utf8"))),known=new Set(Object.values(ds[1].schoolIdsByYear).flat()),added=ds[0].rows.find(r=>!known.has(r[0]))[0],cert={year:2026,scope:"public_valid_school_participation_v1",status:"complete",revision:"a".repeat(32),schoolIds:[added]};
const built=buildReports(...ds.slice(0,6),cert,"2026-12-10",ds[6]);
const index={...built.manifest,allReports:built.reports.map(r=>({name:r.name,level:r.level,region:r.region,url:r.canonical}))};
const buildAudit={status:"candidate-not-published",targetYear:2027,sourceRevision:cert.revision,reportCount:index.total,htmlFiles:index.total,jsonFiles:index.total,sitemapUrls:index.total+1,brokenInternalLinks:0};
const stageAudit={...buildAudit,schema:"beagu.institution-stage-audit.v1",sourceScope:cert.scope,asOf:built.manifest.asOf,sourceUpdatedAt:"2026-12-10T00:00:00Z",checkedAt:"2026-12-10T00:01:00Z",staticSourceDigests:Object.fromEntries(paths.map(p=>[p,"b".repeat(64)]))};
for(const level of ["school","office","province","ministry","national"]){
 const report=built.reports.find(r=>r.level===level),rawHtml=html(report),rawJson=JSON.stringify(report,null,2)+"\n",input={key:report.key,report,rawJson,rawHtml,index,buildAudit,stageAudit};
 const result=validatePdfCandidate(input);
 assert.equal(result.scope,"public-lv0");assert.equal(result.canonical,report.canonical);assert.ok(result.sourceIds.length>0);
 assert.throws(()=>validatePdfCandidate({...input,requestedScope:"authenticated-lv1"}),/PDF_PUBLIC_ONLY/);
 assert.throws(()=>validatePdfCandidate({...input,requestedScope:"authenticated-lv2"}),/PDF_PUBLIC_ONLY/);
 assert.throws(()=>validatePdfCandidate({...input,key:"../private"}),/PDF_TARGET_INVALID/);
 assert.throws(()=>validatePdfCandidate({...input,rawHtml:rawHtml+" "}),/PDF_REPORT_BYTES_MISMATCH/);
 assert.throws(()=>validatePdfCandidate({...input,rawJson:rawJson+" "}),/PDF_REPORT_BYTES_MISMATCH/);
 assert.throws(()=>validatePdfCandidate({...input,index:{...index,sourceRevision:"c".repeat(32)}}),/PDF_INDEX_INVALID/);
 assert.throws(()=>validatePdfCandidate({...input,stageAudit:{...stageAudit,staticSourceDigests:{}}}),/PDF_SOURCE_SNAPSHOT_INVALID/);
 assert.throws(()=>validatePdfCandidate({...input,stageAudit:{...stageAudit,status:"published"}}),/PDF_STAGE_AUDIT_INVALID/);
 assert.throws(()=>validatePdfCandidate({...input,report:{...report,pdfExport:{...report.pdfExport,staticPdfUrl:"/private.pdf"}}}),/PDF_EXPORT_POLICY_INVALID/);
 assert.throws(()=>validatePdfCandidate({...input,report:{...report,accessPlan:{...report.accessPlan,restrictedPayload:{test:true}}}}),/PDF_PROTECTED_DATA_DENIED/);
}
const report=built.reports.find(r=>r.level==="school"),sourceIds=["D","E"],bytes={length:1100,subarray:()=>({toString:()=>"%PDF-"})};
const extractedText=[report.title,"공개용 Lv0","자료 기준일 "+report.asOf,"수치별 출처·기준·산출 방법","저장본의 정정·철회는 최신 웹에서 확인","배구지수 교직문화 연구 및 자발적 참여 안내","[D]","[E]"].join("\n");
const output={bytes,info:"Pages:          3\nPage size:      595 x 842 pts (A4)\n",extractedText,report,sourceIds};
assert.equal(validateRenderedPdf(output),3);
assert.throws(()=>validateRenderedPdf({...output,extractedText:extractedText.replace("[E]","")}),/PDF_RENDERED_EVIDENCE_MISSING/);
assert.throws(()=>validateRenderedPdf({...output,info:output.info.replace("(A4)","(Letter)")}),/PDF_PAGE_INFO_INVALID/);
assert.throws(()=>validateRenderedPdf({...output,bytes:new Uint8Array(5)}),/PDF_BYTES_INVALID/);

console.log("PASS candidate-only PDF validation");
