// REVIEW ONLY: no dispatch, no mutation, no secret or raw upstream response disclosure.
const REPO='noam0127/beagu-index',BASE='https://api.github.com/repos/'+REPO,WF='.github/workflows/beagu-release-controller.yml',ID=425621535;
const validToken=t=>typeof t==='string'&&t.length>0&&t.length<=4096&&!/[\x00-\x20\x7f]/.test(t);
const validResponse=r=>Number.isInteger(r?.status)&&r.status>=100&&r.status<=599;
function read403(r){
 if(r.headers.get('x-ratelimit-remaining')==='0'||r.headers.has('retry-after'))return 'rate_limited';
 if(r.headers.has('x-github-sso'))return 'sso_policy_present';
 return 'access_denied';
}
export function classifyDispatchResponse(r){
 if(!validResponse(r))return 'dispatch_unavailable';
 if(r.status===401)return 'dispatch_auth_invalid';
 if(r.status===429||r.status===403&&read403(r)==='rate_limited')return 'dispatch_github_rate_limited';
 if(r.status===403)return 'dispatch_permission_denied';
 if(r.status===422)return 'dispatch_request_rejected';
 return 'dispatch_unavailable';
}
// A successful GET never proves Actions:write. Probe cannot consume an approval.
export function createDispatchDiagnostic({token,fetcher=globalThis.fetch}={}){
 return async ()=>{
  if(!validToken(token))return {kind:'dispatch_diagnostic_v1',workflow:'credential_missing',http:null,dispatch_write:'unverified'};
  try{
   const r=await fetcher(BASE+'/actions/workflows/beagu-release-controller.yml',{method:'GET',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2026-03-10','User-Agent':'beaguindex-release-diagnostic-v1'},signal:AbortSignal.timeout(8000)});
   const out=workflow=>({kind:'dispatch_diagnostic_v1',workflow,http:validResponse(r)?r.status:null,dispatch_write:'unverified'});
   if(r.status===401)return out('credential_rejected');
   if(r.status===403)return out(read403(r));
   if(r.status===429)return out('rate_limited');
   if(r.status===404)return out('workflow_not_visible');
   if(r.status!==200||!r.body)return out('read_unavailable');
   const reader=r.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536)return out('response_unverified');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
   const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
   const w=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(w?.id!==ID||w.path!==WF)return out('workflow_identity_mismatch');
   return out(w.state==='active'?'workflow_readable_active':'workflow_not_active');
  }catch{return {kind:'dispatch_diagnostic_v1',workflow:'read_unavailable',http:null,dispatch_write:'unverified'};}
 };
}
