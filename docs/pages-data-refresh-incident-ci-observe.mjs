// INCIDENT READ ONLY: existing code-only PR validation runner; no operational writes.
// No new credential or permission. Never invoke a publisher, DB RPC, or dispatch.
// Only the fixed public site and existing repository GET endpoints are allowed.
import {readFileSync} from 'node:fs';
import {createIncidentLiveReader} from './pages-data-refresh-incident-live-reader-candidate.mjs';
import incident from './pages-data-refresh-incident-review-candidate.cjs';
const {P}=incident;
const restoredMain='11ab74d052a4c5b73212a98c400342c8e7d3a5a3';
const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_EVENT_NAME!=='pull_request'||
 process.env.GITHUB_REPOSITORY!==P.repo||event.pull_request?.number!==794||
 event.pull_request?.head?.repo?.full_name!==P.repo)throw Error('wrong_read_only_context');
const token=process.env.GITHUB_TOKEN;
if(!token)throw Error('existing_runner_read_token_unavailable');
const results=[];
const allowedPublic=new Set(['/release-info.json','/data/public-compare-school-directory-v1.json']);
const base='/repos/'+P.repo;
const fixedProvider=new Set([base+'/git/ref/heads/main',base+'/pages',base+'/pages/deployments/'+P.controller,base+'/deployments',base+'/pulls/803',base+'/contents/data/public-compare-school-directory-v1.json']);
const fetcher=async(url,options)=>{
 const u=new URL(url),headers=new Headers(options?.headers);
 if(options?.method!=='GET'||options?.redirect!=='error'||u.username||u.password||u.protocol!=='https:')throw Error('unexpected_method_or_destination');
 let path;
 if(u.origin==='https://baeguindex.com'&&allowedPublic.has(u.pathname)&&!headers.has('authorization')&&!headers.has('cookie'))path='public:'+u.pathname;
 else if(u.origin==='https://api.github.com'&&(fixedProvider.has(u.pathname)||new RegExp('^'+base+'/deployments/[1-9][0-9]*/statuses$').test(u.pathname)))path='provider:'+u.pathname.slice(base.length);
 else throw Error('unexpected_read_path');
 try{
  const r=await fetch(u,options);
  results.push({path,http:r.status,paginated:!!r.headers.get('link')});
  return r;
 }catch{results.push({path,http:null});throw Error('network_read_failed');}
};
const reader=createIncidentLiveReader({token,fetcher,expectedMain:restoredMain});
const evidence=await reader.gather();
console.log('INCIDENT_READ_ONLY_EVIDENCE '+JSON.stringify({incident:P.job,controller:P.controller,run:P.run,observedAt:new Date().toISOString(),publicReads:evidence.publicReads??null,provider:evidence.provider??null,requests:results}));
// Missing proof is not success. Keep diagnostic separate from the code-only validation result.
console.log('INCIDENT_READ_ONLY_OUTCOME '+(evidence.publicReads&&evidence.provider?'observations_available_for_manual_review':'incomplete_evidence_keep_hold'));

// Observe redirect hostname only, never follow, disclose a signed URL or install host policy.
try{
 const r=await fetch('https://api.github.com/repos/'+P.repo+'/actions/artifacts/'+P.artifact+'/zip',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'beagu-read-only-artifact-host'}});
 const u=r.status===302?new URL(r.headers.get('location')):null;
 console.log('INCIDENT_ARTIFACT_HOST '+JSON.stringify({http:r.status,host:u?.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.hostname:null}));
}catch{console.log('INCIDENT_ARTIFACT_HOST unavailable');}
