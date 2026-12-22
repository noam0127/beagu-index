// Candidate-only build. Reads the existing public anonymous aggregate and never deploys.
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {samePublicCertificate} from "./build-institution-reports.mjs";

export function parsePublicConfig(text){
 const url=text.match(/const SUPABASE_URL\s*=\s*["'](https:\/\/[a-z0-9]+\.supabase\.co)["']/)?.[1];
 const key=text.match(/const SUPABASE_PUBLISHABLE_KEY\s*=\s*["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
 if(url!=="https://snvzwrexuqavnfvzgxqj.supabase.co"||!key)throw Error("PUBLIC_PRODUCTION_CONFIG_REQUIRED");
 return {url,key};
}
export function verifyPublicRow(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.length!==1||rows[0]?.id!==1)throw Error("PUBLIC_AGGREGATE_ROW_INVALID");
 const row=rows[0],cert=row.survey_detail_v1?.participation2026,updated=Date.parse(row.updated_at);
 if(!samePublicCertificate(cert,cert))throw Error("PUBLIC_CERTIFICATE_INVALID");
 if(!Number.isFinite(updated)||updated>now+120000||now-updated>86400000)throw Error("PUBLIC_CERTIFICATE_STALE");
 // PostgreSQL jsonb array text inserts ", " between string entries. Preserve original order.
 const digest=createHash("md5").update("["+cert.schoolIds.map(id=>JSON.stringify(id)).join(", ")+"]","utf8").digest("hex");
 if(digest!==cert.revision)throw Error("PUBLIC_CERTIFICATE_DIGEST_MISMATCH");
 return {certificate:cert,updatedAt:row.updated_at};
}
export async function readPublicSnapshot(config,fetcher=fetch,now=()=>Date.now()){
 const u=new URL("/rest/v1/beagu_home_cumulative_stats",config.url);
 u.searchParams.set("id","eq.1");
 u.searchParams.set("select","id,updated_at,survey_detail_v1");
 const response=await fetcher(u,{method:"GET",headers:{apikey:config.key,Accept:"application/json","Cache-Control":"no-cache"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error("PUBLIC_CERTIFICATE_HTTP_"+response.status);
 return verifyPublicRow(await response.json(),now());
}
export function assertUnchanged(a,b){
 if(!samePublicCertificate(a.certificate,b.certificate)||Date.parse(b.updatedAt)<Date.parse(a.updatedAt))throw Error("PUBLIC_CERTIFICATE_CHANGED_REBUILD_REQUIRED");
}
// Historical approvals and research inputs must be one coherent byte snapshot.
// This is an integrity check, not a fresh public-approval or withdrawal authority.
export const staticReportInputs=Object.freeze([
 "data/public-compare-school-directory-v1.json",
 "data/public-2023-2025-school-records-v2.json",
 "data/public-school-basics-2026-v1.json",
 "data/research-stories-v1.json",
 "data/regional-culture-stories-v1.json",
 "data/history-participation-v12802.json",
 "data/public-lv0-percentiles-v1.2.json"
]);
export function assertStaticSourcesUnchanged(first,after){
 const valid=x=>x&&Object.keys(x).length===staticReportInputs.length&&staticReportInputs.every(p=>typeof x[p]==="string"&&/^[a-f0-9]{64}$/.test(x[p]));
 if(!valid(first)||!valid(after)||staticReportInputs.some(p=>first[p]!==after[p]))throw Error("PUBLIC_STATIC_SOURCE_CHANGED_REBUILD_REQUIRED");
}
export async function captureStaticSources(root,copyRoot=null){
 const digests={};
 for(const p of staticReportInputs){
  const bytes=await fs.readFile(path.join(root,p));
  digests[p]=createHash("sha256").update(bytes).digest("hex");
  if(copyRoot){
   const dest=path.join(copyRoot,p);
   await fs.mkdir(path.dirname(dest),{recursive:true});
   await fs.writeFile(dest,bytes,{flag:"wx"});
  }
 }
 return digests;
}

export async function assertStaticSnapshotUnchanged(expected,root,snapshotRoot){
 assertStaticSourcesUnchanged(expected,await captureStaticSources(root));
 assertStaticSourcesUnchanged(expected,await captureStaticSources(snapshotRoot));
}

export async function stage({root,out,asOf,fetcher=fetch,now=()=>Date.now()}){
 root=path.resolve(root);out=path.resolve(out);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf))throw Error("AS_OF_REQUIRED");
 const parent=path.dirname(out);
 await fs.mkdir(parent,{recursive:true});
 try{await fs.lstat(out);throw Error("OUTPUT_EXISTS_USE_FRESH_DIRECTORY")}catch(e){if(e.code!=="ENOENT")throw e}
 const config=parsePublicConfig(await fs.readFile(path.join(root,"js/supabase-config.js"),"utf8"));
 const tmp=await fs.mkdtemp(path.join(parent,".institution-report-stage-"));
 const staging=path.join(tmp,"reports");
 try{
  const first=await readPublicSnapshot(config,fetcher,now);
  const snapshotRoot=path.join(tmp,"public-input-snapshot");
  const staticSourceDigests=await captureStaticSources(root,snapshotRoot);
  const second=await readPublicSnapshot(config,fetcher,now);
  assertUnchanged(first,second);
  const a=path.join(tmp,"cert-first.json"),b=path.join(tmp,"cert-second.json");
  await fs.writeFile(a,JSON.stringify(first.certificate),{mode:0o600});
  await fs.writeFile(b,JSON.stringify(second.certificate),{mode:0o600});
  // No release credentials or inherited CI secrets passed to candidate renderer.
  const child=spawnSync(process.execPath,[path.join(root,"scripts/build-institution-reports.mjs"),"--root",snapshotRoot,"--participation",a,"--recheck-participation",b,"--as-of",asOf,"--out",staging],{cwd:root,env:{PATH:process.env.PATH??"",LANG:"C.UTF-8",TZ:"Asia/Seoul"},encoding:"utf8",timeout:180000,maxBuffer:1024*1024});
  if(child.error||child.status!==0)throw Error("CANDIDATE_BUILD_FAILED: "+(child.error?.message??child.stderr?.slice(-1500)??"unknown"));
  const audit=JSON.parse(await fs.readFile(path.join(staging,"build-audit.json"),"utf8"));
  if(audit.status!=="candidate-not-published"||audit.targetYear!==2027||audit.sourceRevision!==second.certificate.revision||!Number.isSafeInteger(audit.reportCount)||audit.reportCount<=0||audit.htmlFiles!==audit.reportCount||audit.jsonFiles!==audit.reportCount||audit.sitemapUrls!==audit.reportCount+1||audit.brokenInternalLinks!==0)throw Error("CANDIDATE_AUDIT_INVALID");
  const after=await readPublicSnapshot(config,fetcher,now);
  assertUnchanged(second,after);
  await assertStaticSnapshotUnchanged(staticSourceDigests,root,snapshotRoot);
  await fs.writeFile(path.join(staging,"candidate-source-audit.json"),JSON.stringify({schema:"beagu.institution-stage-audit.v1",status:"candidate-not-published",asOf,sourceRevision:after.certificate.revision,sourceUpdatedAt:after.updatedAt,sourceScope:after.certificate.scope,staticSourceDigests,participation2026:after.certificate.schoolIds.length,checkedAt:new Date(now()).toISOString(),...audit},null,2)+"\n");
  // Expose the candidate folder only after file checks and a post-render public-source recheck.
  // Do not overwrite a concurrently created destination.
  try{await fs.lstat(out);throw Error("OUTPUT_EXISTS_USE_FRESH_DIRECTORY")}catch(e){if(e.code!=="ENOENT")throw e}
  await fs.rename(staging,out);
  return {...audit,out,sourceUpdatedAt:after.updatedAt,participation2026:after.certificate.schoolIds.length};
 }finally{await fs.rm(tmp,{recursive:true,force:true})}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=n=>process.argv[process.argv.indexOf(n)+1];
 if(!process.argv.includes("--out")||!process.argv.includes("--as-of"))throw Error("Usage: node scripts/stage-institution-reports.mjs --out <fresh candidate folder> --as-of YYYY-MM-DD");
 const root=process.argv.includes("--root")?arg("--root"):path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
 console.log(JSON.stringify(await stage({root,out:arg("--out"),asOf:arg("--as-of")})));
}
