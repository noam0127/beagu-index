// Node 20+; manual research execution only; no production write.
import { collectCatalog, checkedOptions } from "../lib/school-worldcup-public-catalog-api-v1.mjs";
import { mkdir, writeFile, realpath } from "node:fs/promises";
import { resolve, dirname, relative, isAbsolute, join } from "node:path";
import { createHash } from "node:crypto";
const key=process.env.DATA_GO_KR_SERVICE_KEY;
const out=process.env.BAEGU_CATALOG_OUTPUT;
const org=process.env.BAEGU_CATALOG_ORG_CODE||null;
const all=process.env.BAEGU_CATALOG_ALL==="1";
if(!key||!out||!isAbsolute(out)||(!org&&!all)||(org&&all)){
  console.error("Set DATA_GO_KR_SERVICE_KEY (decoded), BAEGU_CATALOG_OUTPUT (new absolute directory outside repository), and exactly one of BAEGU_CATALOG_ORG_CODE or BAEGU_CATALOG_ALL=1.");
  process.exit(2);
}
let directoryCreated=false, target, currentPage=0;
try{
  const opts=checkedOptions({orgCode:org,perPage:Number(process.env.BAEGU_CATALOG_PAGE_SIZE||"100"),maxPages:Number(process.env.BAEGU_CATALOG_MAX_PAGES||"100")});
  const cwd=await realpath(process.cwd());
  const parent=await realpath(dirname(resolve(out)));
  target=join(parent,resolve(out).split(/[\\/]/).pop());
  const rel=relative(cwd,target);
  if(rel===""||(!rel.startsWith(".."+(process.platform==="win32"?"\\":"/"))&&rel!==".."&&!isAbsolute(rel)))throw Error("output must be outside current repository");
  await mkdir(target,{mode:0o700}); directoryCreated=true;
  const evidence=[];
  let pending=null;
  const startedAt=new Date().toISOString();
  const result=await collectCatalog(async(page,params)=>{
    currentPage=page;
    if(page>1)await new Promise(r=>setTimeout(r,250));
    const url=new URL("https://api.odcloud.kr/api/15077093/v1/dataset");
    for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
    url.searchParams.set("serviceKey",key);
    const response=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:"error"});
    if(!response.ok)throw Error("HTTP "+response.status);
    const body=Buffer.from(await response.arrayBuffer());
    if(body.length>16*1024*1024)throw Error("page exceeds size cap");
    let data;
    try{data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body));}catch{throw Error("invalid JSON");}
    pending=body;
    return data;
  },opts,async(page)=>{
    if(!pending)throw Error("missing evidence");
    const name="page-"+String(page).padStart(5,"0")+".json";
    await writeFile(join(target,name),pending,{flag:"wx",mode:0o600});
    evidence.push({file:name,sha256:createHash("sha256").update(pending).digest("hex"),bytes:pending.length});
    pending=null;
  });
  const manifest={startedAt,completedAt:new Date().toISOString(),endpoint:"https://api.odcloud.kr/api/15077093/v1/dataset",request:opts,evidence,...result};
  await writeFile(join(target,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx",mode:0o600});
  console.log(JSON.stringify({status:"catalog_snapshot_only",rows:result.totalCount,pages:result.pageCount,scope:result.scope,educationCoverage:null,rawDatasetAcquired:0}));
}catch{
  // Never log request URLs, exception causes, service key, or raw response text.
  if(directoryCreated)await writeFile(join(target,"INCOMPLETE.json"),JSON.stringify({status:"incomplete",lastAttemptedPage:currentPage,finishedAt:new Date().toISOString()})+"\n",{flag:"wx",mode:0o600}).catch(()=>{});
  console.error("Collection stopped: access, network, page budget, schema, consistency, or file error. No completed snapshot claimed. Page:",currentPage);
  process.exitCode=1;
}
