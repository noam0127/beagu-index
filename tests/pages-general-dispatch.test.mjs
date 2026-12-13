import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNormalDispatcher} from '../docs/pages-general-dispatch-candidate.mjs';
const job='11111111-1111-4111-8111-111111111111',candidate='c'.repeat(40),time='2026-12-13T00:00:00.123456+00:00';
function fixture(){
 const f={reserved:false,posts:0,records:0,permit:{ok:true,job_id:job,candidate_sha:candidate,reserved_at:time},response:()=>new Response(JSON.stringify({workflow_run_id:60000000000}),{status:200})};
 f.make=()=>createNormalDispatcher({token:'fixture-token',reserve:async args=>{assert.deepEqual(args,{p_job:job,p_candidate:candidate});if(f.reserved)return {error:'dispatch_already_reserved'};f.reserved=true;if(f.reserveError)throw Error();return f.permit;},record:async p=>{f.records++;f.result=p;if(f.recordError)throw Error();return {ok:true,job_id:job,candidate_sha:candidate,reserved_at:time,outcome:p.p_outcome,http_status:p.p_http,run_id:p.p_run,...f.override};},fetcher:async (url,o)=>{assert.equal(url,'https://api.github.com/repos/noam0127/beagu-index/actions/workflows/beagu-release-controller.yml/dispatches');assert.equal(o.redirect,'error');assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),{ref:'main'});f.posts++;return f.response();}});
 f.go=()=>f.make()(job,candidate);return f;
}
test('concurrent admin wake requests produce one POST and one result',async()=>{const f=fixture(),out=await Promise.all([f.go(),f.go(),f.go()]);assert.equal(out.filter(x=>x==='dispatched').length,1);assert.equal(f.posts,1);assert.equal(f.records,1);assert.equal(f.result.p_run,60000000000);assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,1);});
for(const [name,response,http] of [['204 unknown run',()=>new Response(null,{status:204}),204],['malformed 200',()=>new Response('invalid',{status:200}),200],['missing run',()=>new Response('{}',{status:200}),200],['invalid run',()=>new Response('{"workflow_run_id":9007199254740992}',{status:200}),200],['transport timeout',()=>{throw Error('timeout')},null]])test(name,async()=>{const f=fixture();f.response=response;assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.result.p_http,http);assert.equal(f.result.p_run,null);assert.equal(f.result.p_outcome,'dispatch_unavailable');assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,1);});
for(const status of [401,403,422,429])test('known rejection '+status+' is persisted without retry',async()=>{const f=fixture();f.response=()=>new Response(null,{status});assert.equal(await f.go(),({401:'dispatch_auth_invalid',403:'dispatch_permission_denied',422:'dispatch_request_rejected',429:'dispatch_github_rate_limited'})[status]);assert.equal(f.result.p_http,status);assert.equal(f.result.p_run,null);assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,1);});
test('lost reservation response consumes reservation and performs zero POSTs',async()=>{const f=fixture();f.reserveError=true;assert.equal(await f.go(),'dispatch_unavailable');assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,0);});
test('mismatched reservation identity performs zero POSTs',async()=>{const f=fixture();f.permit.candidate_sha='d'.repeat(40);assert.equal(await f.go(),'dispatch_unavailable');assert.equal(f.posts,0);});
test('lost result response does not allow a second POST',async()=>{const f=fixture();f.recordError=true;assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,1);});
test('wrong persisted run ID does not report dispatch success',async()=>{const f=fixture();f.override={run_id:60000000001};assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,1);});
test('missing token never reserves or posts',async()=>{const d=createNormalDispatcher({token:'',reserve:()=>{throw Error('must not reserve')},record:()=>{throw Error('must not record')},fetcher:()=>{throw Error('must not post')}});assert.equal(await d(job,candidate),'dispatch_unavailable');});

test('secondary rate limit 403 consumes reservation, no retry',async()=>{const f=fixture();f.response=()=>new Response(null,{status:403,headers:{'retry-after':'60'}});assert.equal(await f.go(),'dispatch_github_rate_limited');assert.equal(f.result.p_http,403);assert.equal(await f.go(),'dispatch_reconciliation_required');assert.equal(f.posts,1);});

import {inspectCredential,explainForbidden} from '../docs/pages-general-access-evidence.mjs';
test('credential checks are exact fixed GETs and cannot infer dispatch rights',async()=>{
 const token='github_pat_local_test',seen=[];
 const id=await inspectCredential(token,async(u,o)=>{
  seen.push(u);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer '+token);
  return Response.json(u.endsWith('/user')?{id:128855058,login:'noam0127',email:'never-export'}:
   {id:1354330944,owner:{id:128855058},full_name:'noam0127/beagu-index',permissions:{push:true,admin:true}},
   {headers:{'github-authentication-token-expiration':'2027-03-11 00:00:00 UTC'}});
 });
 assert.deepEqual(seen,['https://api.github.com/user','https://api.github.com/repos/noam0127/beagu-index']);
 assert.deepEqual(id,{kind:'fine_grained',account:'owner',repository:'exact',push:true,admin:true,expiry:'original_date',user_http:200,repo_http:200,dispatch_write:'unverified'});
});
test('denied, stale or oversized provider responses cannot establish owner identity',async()=>{
 for(const response of [()=>new Response('private',{status:403}),()=>Response.json({id:1,login:'noam0127'}),()=>Response.json({login:'noam0127',id:128855058,extra:'x'.repeat(17000)})]){
  const id=await inspectCredential('github_pat_offline',response);assert.notEqual(id.account,'owner');assert.notEqual(id.repository,'exact');assert.equal(id.push,false);
 }
});
test('denial logs only fixed classes without provider text, user details, tokens or URLs',async()=>{
 for(const [message,cause] of [['Resource not accessible by personal access token','pat_resource_denied'],['Resource not accessible by integration','integration_resource_denied'],['Secondary rate limit','rate_limit'],['IP allow list','ip_policy'],['Actions disabled','actions_policy'],['write access required','write_access'],['SAML','sso_required'],['x'.repeat(17000),'unknown_403']]){
  const result=await explainForbidden(Response.json({message:message+' private https://fixture.invalid'},{status:403,headers:{'x-github-request-id':'never-export','x-accepted-github-permissions':'actions=write'}}));
  assert.deepEqual(result,{cause,github_request:true,requires_actions_write:true});
 }
});
test('new denied evidence is read after reservation is recorded and cannot issue another post',async()=>{
 const x=fixture(),items=[],before=console.info;
 x.response=()=>Response.json({message:'Resource not accessible by personal access token'},{status:403});
 console.info=v=>items.push([x.records,v]);
 try{assert.equal(await x.go(),'dispatch_permission_denied');assert.equal(await x.go(),'dispatch_reconciliation_required');}finally{console.info=before;}
 assert.equal(x.posts,1);assert.deepEqual(items,[[1,'BEAGU_RELEASE_DENIED_V1 {"cause":"pat_resource_denied","github_request":false,"requires_actions_write":false}']]);
});
