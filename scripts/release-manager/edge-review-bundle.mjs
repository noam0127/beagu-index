// Reproducible source inventory only. No credentials, deployment or database access.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const read=name=>readFileSync(new URL('../../docs/'+name,import.meta.url),'utf8');
const sha256=s=>createHash('sha256').update(s).digest('hex');
export function bundle(mode){
 if(!['rollback','probe','staged'].includes(mode))throw Error('unknown_review_mode');
 const v18=read('pages-785-resume-release-manager-v17-candidate.ts');
 if(sha256(v18)!=='5493e63ae28cc3664287ed935ee71e400d705016ea143f1efd246ac0936987a7')throw Error('hosted_v18_source_changed');
 let entry=mode==='staged'?read('pages-general-release-manager-v19-preflight-candidate.ts'):v18;
 if(mode==='probe'){
  // Type annotation only. The hosted v18 source predates strict Deno checking.
  entry=entry.replace('const rows=runs.workflow_runs;', 'const rows:Array<{id:number;head_sha:string;path:string;head_repository?:{full_name:string};run_number:number;run_attempt:number;status:string;conclusion:string}>=runs.workflow_runs;');
  const marker='  if(input.check_latest===true){\n';
  if(entry.split(marker).length!==2||entry.indexOf(marker)<entry.indexOf('if(action==="status")'))throw Error('probe_hook_changed');
  entry='import {readHostedAccess} from "./pages-general-hosted-diagnostic.mjs";\n'+entry.replace(marker,marker+
   '   if(!current&&s.production_sha==="b73cf32f0a9845dd62524a76e209c73d6e271578"&&s.draft_sha==="7f16abf45bbfed06275f229aa79e28bc486fdc62"){\n'+
   '    try{console.info("BEAGU_RELEASE_ACCESS_V1 "+JSON.stringify(await readHostedAccess(dispatchToken,fetch)));}\n'+
   '    catch{console.info("BEAGU_RELEASE_ACCESS_V1 unavailable");}\n   }\n');
 }
 const files=new Map([['index.ts',entry]]);
 for(const text of files.values()){
  for(const match of text.matchAll(/(?:from\s*|require\(\s*)["']\.\/([a-z0-9.-]+)["']/g)){
   const name=match[1];
   if(!/^pages-(general|data-refresh)-[a-z0-9-]+\.[cm]js$/.test(name))throw Error('unexpected_dependency');
   if(!files.has(name))files.set(name,read(name));
  }
 }
 return Array.from(files,([name,content])=>({name,content}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=bundle(process.argv[2]);
 const contents=JSON.stringify(files);
 console.log(process.argv[3]==='--sources'?contents:JSON.stringify({entrypoint:'index.ts',verify_jwt:false,
  source_set_sha256:sha256(contents),files:files.map(f=>({name:f.name,sha256:sha256(f.content)}))},null,2));
}
