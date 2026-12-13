// Only a fixed vocabulary crosses the provider boundary. No raw bodies, credentials,
// personal profile fields, URLs or server header values in the output.
const api='https://api.github.com',repo='/repos/noam0127/beagu-index';
async function smallJSON(r){
 const reader=r.body?.getReader();
 if(!reader)return null;
 const buffer=new Uint8Array(16384);let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(size+value.length>buffer.length)return null;
   buffer.set(value,size);size+=value.length;
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,size)));
 }catch{return null;}finally{await reader.cancel().catch(()=>{});}
}
export async function inspectCredential(token,fetcher=globalThis.fetch){
 const get=async path=>{
  if(typeof token!=='string'||!token||/[\x00-\x20\x7f]/.test(token))return {};
  try{
   const r=await fetcher(api+path,{method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'beaguindex-release-v2','X-GitHub-Api-Version':'2026-03-10'}});
   const expiry=Date.parse(r.headers.get('github-authentication-token-expiration')||'');
   return {http:r.status,body:r.status===200?await smallJSON(r):null,expiry};
  }catch{return {};}
 };
 const [identity,repository]=await Promise.all([get('/user'),get(repo)]);
 const actor=identity.body,r=repository.body;
 const expiry=Number.isFinite(identity.expiry)?identity.expiry:repository.expiry;
 return {kind:token?.startsWith('github_pat_')?'fine_grained':'other',
  account:!actor?'unverified':actor.login==='noam0127'&&actor.id===128855058?'owner':'different',
  repository:!r?'unverified':r.id===1354330944&&r.full_name==='noam0127/beagu-index'&&r.owner?.id===128855058?'exact':'different',
  push:r?.permissions?.push===true,admin:r?.permissions?.admin===true,
  expiry:!Number.isFinite(expiry)?'unavailable':new Date(expiry).toISOString().startsWith('2027-03-11')?'original_date':'other_date',
  user_http:identity.http??null,repo_http:repository.http??null,dispatch_write:'unverified'};
}
export async function explainForbidden(r){
 const h=r.headers;
 const msg=(await smallJSON(r))?.message;
 const text=typeof msg==='string'?msg.toLowerCase():'';
 const cause=h.has('x-github-sso')||/single sign.on|saml/.test(text)?'sso_required':
  h.get('x-ratelimit-remaining')==='0'||h.has('retry-after')||/rate limit|abuse detection/.test(text)?'rate_limit':
  /resource not accessible by personal access token/.test(text)?'pat_resource_denied':
  /resource not accessible by integration/.test(text)?'integration_resource_denied':
  /ip allow list|ip address/.test(text)?'ip_policy':
  /actions.*disabled|actions.*not allowed/.test(text)?'actions_policy':
  /workflow.*(permission|scope)|workflows.*write/.test(text)?'workflow_policy':
  /write access|push access|must have.*permission/.test(text)?'write_access':
  /account.*(suspended|flagged|blocked)/.test(text)?'account_policy':'unknown_403';
 return {cause,github_request:h.has('x-github-request-id'),
  requires_actions_write:/\bactions=write\b/.test(h.get('x-accepted-github-permissions')||'')};
}
