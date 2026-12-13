import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDispatchDiagnostic,classifyDispatchResponse} from '../docs/pages-general-dispatch-diagnostic-candidate.mjs';
const token='fixture-not-a-real-secret';
const wf={id:425621535,path:'.github/workflows/beagu-release-controller.yml',state:'active'};
function fixture(status,body,headers={}){
 const f={calls:0};
 f.go=()=>createDispatchDiagnostic({token,fetcher:async(url,o)=>{f.calls++;assert.equal(url,'https://api.github.com/repos/noam0127/beagu-index/actions/workflows/beagu-release-controller.yml');assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.body,undefined);return new Response(body,{status,headers});}})();
 return f;
}
for(const [name,status,body,headers,expected] of [
 ['active',200,JSON.stringify(wf),{},'workflow_readable_active'],
 ['disabled',200,JSON.stringify({...wf,state:'disabled_manually'}),{},'workflow_not_active'],
 ['foreign ID',200,JSON.stringify({...wf,id:1}),{},'workflow_identity_mismatch'],
 ['foreign path',200,JSON.stringify({...wf,path:'other.yml'}),{},'workflow_identity_mismatch'],
 ['invalid JSON',200,'garbage',{},'read_unavailable'],
 ['huge body',200,'x'.repeat(65537),{},'response_unverified'],
 ['401',401,token,{},'credential_rejected'],
 ['403',403,token,{},'access_denied'],
 ['403 primary rate',403,token,{'x-ratelimit-remaining':'0'},'rate_limited'],
 ['403 secondary rate',403,token,{'retry-after':'60'},'rate_limited'],
 ['403 SSO',403,token,{'x-github-sso':'required; url=private'},'sso_policy_present'],
 ['429',429,token,{},'rate_limited'],
 ['404',404,token,{},'workflow_not_visible'],
 ['redirect',302,null,{'location':'https://untrusted.invalid'},'read_unavailable']
])test(name,async()=>{const f=fixture(status,body,headers),r=await f.go();assert.deepEqual(r,{kind:'dispatch_diagnostic_v1',workflow:expected,http:name==='invalid JSON'?null:status,dispatch_write:'unverified'});assert.equal(f.calls,1);assert(!JSON.stringify(r).includes(token));assert(!JSON.stringify(r).includes('private'));});
test('no token performs zero reads',async()=>{const f=createDispatchDiagnostic({token:'',fetcher:()=>{throw Error('must not read')}});assert.equal((await f()).workflow,'credential_missing');});
test('provider 403 classes are not permission expansion',()=>{assert.equal(classifyDispatchResponse(new Response(null,{status:403,headers:{'retry-after':'60'}})),'dispatch_github_rate_limited');assert.equal(classifyDispatchResponse(new Response(null,{status:403,headers:{'x-github-sso':'required'}})),'dispatch_permission_denied');});
test('candidate routes diagnostic only through owner MFA admin action',()=>{const s=readFileSync(new URL('../docs/pages-general-release-manager-v19-preflight-candidate.ts',import.meta.url),'utf8');assert(s.indexOf('if(action==="dispatch_diagnose")')>s.indexOf('async function adminAction'));assert(s.indexOf('if(action==="dispatch_diagnose")')<s.indexOf('async function workerAction'));assert(s.includes('if(!userId)return error("admin_mfa_required",403,origin);'));assert(s.includes('return await adminAction(input,userId,origin);'));});
