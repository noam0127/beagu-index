// Development-only, single public report PDF. No deployment or authenticated data access.
import fs from "node:fs/promises";
import {constants} from "node:fs";
import path from "node:path";
import os from "node:os";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath,pathToFileURL} from "node:url";
import {html} from "./build-institution-reports.mjs";
const scope="public-lv0",base="https://baeguindex.com/agents/institution-reports/";
const inputFiles=["data/public-compare-school-directory-v1.json","data/public-2023-2025-school-records-v2.json","data/public-school-basics-2026-v1.json","data/research-stories-v1.json","data/regional-culture-stories-v1.json","data/history-participation-v12802.json","data/public-lv0-percentiles-v1.2.json"];
const keyPattern=/^(?:school\/[A-Z0-9]{7}|office\/[a-f0-9-]+|region\/[a-f0-9-]+|national|ministry)$/;
const must=(ok,code)=>{if(!ok)throw Error(code)};
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nonempty=x=>typeof x==="string"&&x.trim().length>0&&!/^(?:undefined|null)$/i.test(x.trim());
// Checks a trusted generated development stage, not live authorization or withdrawal.
export function validatePdfCandidate({key,requestedScope=scope,report,rawJson,rawHtml,index,buildAudit,stageAudit}){
 must(requestedScope===scope,"PDF_PUBLIC_ONLY");
 must(typeof key==="string"&&keyPattern.test(key),"PDF_TARGET_INVALID");
 const level=key.startsWith("school/")?"school":key.startsWith("office/")?"office":key.startsWith("region/")?"province":key;
 must(report?.schema==="beagu.institution-improvement-report.v1"&&report.targetYear===2027&&report.key===key&&report.level===level&&report.canonical===base+key+".html","PDF_REPORT_TARGET_MISMATCH");
 must(exact(report.pdfExport,{schema:"beagu.report-pdf-export.v1",scope,mode:"browser-print-save",staticPdfUrl:null,includesSources:true,restrictedExport:"not-implemented"}),"PDF_EXPORT_POLICY_INVALID");
 const a=report.accessPlan;
 must(a?.publicationScope===scope&&a.currentView==="lv0"&&a.restrictedDataIncluded===false&&a.restrictedPayload===null&&a.serverAuthorizationImplemented===false,"PDF_PROTECTED_DATA_DENIED");
 const rev=report.sourceRevision?.participation2026;
 must(typeof rev==="string"&&/^[a-f0-9]{32}$/.test(rev)&&/^\d{4}-\d{2}-\d{2}$/.test(report.asOf),"PDF_REVISION_INVALID");
 must(index?.schema==="beagu.institution-report-manifest.v1"&&index.status==="candidate-not-published"&&index.targetYear===2027&&index.sourceRevision===rev&&index.asOf===report.asOf&&Number.isSafeInteger(index.total)&&index.total>0&&Array.isArray(index.allReports)&&index.allReports.length===index.total,"PDF_INDEX_INVALID");
 const matches=index.allReports.filter(r=>r.url===report.canonical);
 must(matches.length===1&&matches[0].name===report.name&&matches[0].level===report.level&&matches[0].region===report.region,"PDF_INDEX_TARGET_MISMATCH");
 for(const audit of [buildAudit,stageAudit]){
  must(audit?.status==="candidate-not-published"&&audit.targetYear===2027&&audit.sourceRevision===rev&&audit.reportCount===index.total&&audit.htmlFiles===index.total&&audit.jsonFiles===index.total&&audit.sitemapUrls===index.total+1&&audit.brokenInternalLinks===0,"PDF_STAGE_AUDIT_INVALID");
 }
 const digests=stageAudit.staticSourceDigests;
 must(stageAudit.schema==="beagu.institution-stage-audit.v1"&&stageAudit.sourceScope==="public_valid_school_participation_v1"&&stageAudit.asOf===report.asOf&&Number.isFinite(Date.parse(stageAudit.sourceUpdatedAt))&&Number.isFinite(Date.parse(stageAudit.checkedAt))&&digests&&Object.keys(digests).length===inputFiles.length&&inputFiles.every(p=>Object.hasOwn(digests,p)&&typeof digests[p]==="string"&&/^[a-f0-9]{64}$/.test(digests[p])),"PDF_SOURCE_SNAPSHOT_INVALID");
 must(rawJson===JSON.stringify(report,null,2)+"\n"&&rawHtml===html(report),"PDF_REPORT_BYTES_MISMATCH");
 const catalog=report.numericProvenance?.catalog;
 must(report.numericProvenance?.schema==="beagu.numeric-provenance.v1"&&catalog&&Object.keys(catalog).length>0,"PDF_SOURCE_CATALOG_MISSING");
 for(const [id,s] of Object.entries(catalog))must(/^[A-Z][A-Z0-9]*$/.test(id)&&["label","url","dataset","version","method","limit"].every(k=>nonempty(s?.[k]))&&/^https?:\/\//.test(s.url),"PDF_SOURCE_METADATA_MISSING");
 for(const section of report.sections){
  must(Array.isArray(section.body)&&Array.isArray(section.provenance)&&section.body.length===section.provenance.length,"PDF_PARAGRAPH_SOURCE_MISSING");
  for(const p of section.provenance)must(nonempty(p?.method)&&nonempty(p?.kind)&&Array.isArray(p.sourceRefs)&&p.sourceRefs.length>0&&p.sourceRefs.every(id=>Object.hasOwn(catalog,id)),"PDF_PARAGRAPH_SOURCE_MISSING");
 }
 return {key,scope,canonical:report.canonical,sourceRevision:rev,asOf:report.asOf,sourceIds:Object.keys(catalog)};
}
export function validateRenderedPdf({bytes,info,extractedText,report,sourceIds}){
 must(bytes.length>1000&&bytes.subarray(0,5).toString()==="%PDF-","PDF_BYTES_INVALID");
 const pages=Number(info.match(/^Pages:\s+(\d+)\s*$/m)?.[1]);
 must(Number.isSafeInteger(pages)&&pages>0&&/Page size:\s+[\d.]+ x [\d.]+ pts \(A4\)/.test(info),"PDF_PAGE_INFO_INVALID");
 const clean=s=>s.normalize("NFC").replace(/\s+/gu,""),actual=clean(extractedText);
 for(const marker of [report.title,"공개용 Lv0","자료 기준일 "+report.asOf,"수치별 출처·기준·산출 방법","저장본의 정정·철회는 최신 웹에서 확인","배구지수 교직문화 연구 및 자발적 참여 안내",...sourceIds.map(id=>"["+id+"]")])must(actual.includes(clean(marker)),"PDF_RENDERED_EVIDENCE_MISSING");
 return pages;
}

const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
const inside=(root,target)=>{const r=path.relative(root,target);return r===""||(!r.startsWith(".."+path.sep)&&r!==".."&&!path.isAbsolute(r))};
async function readCandidate(root,relative){
 const requested=path.join(root,relative),resolved=await fs.realpath(requested);
 must(inside(root,resolved)&&(await fs.lstat(requested)).isFile(),"PDF_CANDIDATE_PATH_INVALID");
 return fs.readFile(resolved,"utf8");
}
function command(program,args,env){
 const result=spawnSync(program,args,{encoding:"utf8",timeout:120000,maxBuffer:32*1024*1024,env,windowsHide:true});
 must(!result.error&&result.status===0,"PDF_LOCAL_TOOL_FAILED: "+program);
 return result.stdout;
}
async function absent(file){try{await fs.lstat(file);throw Error("PDF_OUTPUT_EXISTS")}catch(e){if(e.code!=="ENOENT")throw e}}
export async function renderCandidatePdf({candidateRoot,key,out,browser="chromium",requestedScope=scope}){
 must(requestedScope===scope,"PDF_PUBLIC_ONLY");
 must(typeof key==="string"&&keyPattern.test(key),"PDF_TARGET_INVALID");
 must(typeof out==="string"&&out.endsWith(".pdf"),"PDF_OUTPUT_PATH_INVALID");
 const root=await fs.realpath(candidateRoot),repo=await fs.realpath(path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."));
 const parent=await fs.realpath(path.dirname(path.resolve(out))),dest=path.join(parent,path.basename(out)),receipt=dest+".audit.json";
 must(!inside(root,dest)&&!inside(repo,dest),"PDF_OUTPUT_MUST_BE_OUTSIDE_CANDIDATE_AND_CHECKOUT");
 await absent(dest);await absent(receipt);
 const files=[key+".json",key+".html","index.json","build-audit.json","candidate-source-audit.json"];
 const [rawJson,rawHtml,indexJson,buildJson,stageJson]=await Promise.all(files.map(p=>readCandidate(root,p)));
 const report=JSON.parse(rawJson),index=JSON.parse(indexJson),buildAudit=JSON.parse(buildJson),stageAudit=JSON.parse(stageJson);
 const v=validatePdfCandidate({key,requestedScope,report,rawJson,rawHtml,index,buildAudit,stageAudit});
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),"beagu-pdf-candidate-"));
 let createdPdf=false,createdReceipt=false;
 try{
  const source=path.join(temp,"report.html"),pdf=path.join(temp,"report.pdf");
  await fs.writeFile(source,rawHtml,{flag:"wx",mode:0o600});
  const env={PATH:process.env.PATH??"",HOME:temp,LANG:"C.UTF-8",LC_ALL:"C.UTF-8",TZ:"Asia/Seoul"};
  // Do not disable Chromium sandbox. Block network resolution; no remote conversion service.
  command(browser,["--headless","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--disable-component-update","--disable-sync","--disable-extensions","--no-first-run","--no-default-browser-check","--no-pdf-header-footer","--host-resolver-rules=MAP * ~NOTFOUND","--user-data-dir="+path.join(temp,"profile"),"--print-to-pdf="+pdf,pathToFileURL(source).href],env);
  const bytes=await fs.readFile(pdf),info=command("pdfinfo",[pdf],env),extractedText=command("pdftotext",["-enc","UTF-8",pdf,"-"],env);
  const pages=validateRenderedPdf({bytes,info,extractedText,report,sourceIds:v.sourceIds});
  const reread=await Promise.all(files.map(p=>readCandidate(root,p)));
  must(exact(reread,[rawJson,rawHtml,indexJson,buildJson,stageJson]),"PDF_CANDIDATE_CHANGED");
  const audit={schema:"beagu.institution-pdf-candidate-audit.v1",status:"candidate-only-not-published",key,scope,canonical:v.canonical,asOf:v.asOf,sourceRevision:v.sourceRevision,staticSourceDigests:stageAudit.staticSourceDigests,reportJsonSha256:sha256(rawJson),reportHtmlSha256:sha256(rawHtml),pdfSha256:sha256(bytes),pages,limitations:"개발용 공개판 PDF; 최신 서버 권한·철회 및 실제 운영 발행을 증명하지 않음. 저장본에 사후 정정·철회 자동 반영 불가."};
  await fs.copyFile(pdf,dest,constants.COPYFILE_EXCL);createdPdf=true;
  await fs.writeFile(receipt,JSON.stringify(audit,null,2)+"\n",{flag:"wx",mode:0o600});createdReceipt=true;
  return audit;
 }catch(e){
  if(createdReceipt)await fs.unlink(receipt).catch(()=>{});
  if(createdPdf)await fs.unlink(dest).catch(()=>{});
  throw e;
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),parsed={};
 for(let i=0;i<args.length;i+=2){const k=args[i];must(["--candidate","--key","--out","--browser"].includes(k)&&!Object.hasOwn(parsed,k)&&typeof args[i+1]==="string"&&!args[i+1].startsWith("--"),"PDF_CLI_ARGUMENT_INVALID");parsed[k]=args[i+1]}
 must(parsed["--candidate"]&&parsed["--key"]&&parsed["--out"],"Usage: node scripts/render-institution-report-pdf.mjs --candidate <verified-stage-directory> --key <report-key> --out <new-external-file.pdf> [--browser <chromium>]");
 console.log(JSON.stringify(await renderCandidatePdf({candidateRoot:parsed["--candidate"],key:parsed["--key"],out:parsed["--out"],browser:parsed["--browser"]??"chromium"})));
}
