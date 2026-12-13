import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readHostedAccess} from '../docs/pages-general-hosted-diagnostic.mjs';
import {bundle} from '../scripts/release-manager/edge-review-bundle.mjs';
import {createHash} from 'node:crypto';
const token='fixture-secret',wf={id:425621535,path:'.github/workflows/beagu-release-controller.yml',state:'active'};
test('probe adds only a manual idle owner status check to the byte-pinned v18 source',()=>{
 const [before]=bundle('rollback'),files=bundle('probe'),text=files[0].content;
 assert.equal(files.length,3);
 assert.equal(createHash('sha256').update(before.content).digest('hex'),'5493e63ae28cc3664287ed935ee71e400d705016ea143f1efd246ac0936987a7');
 assert.match(text,/if\(action==="status"\)[\s\S]*?if\(input.check_latest===true\)\{\s+if\(!current&&s.production_sha===.+&&s.draft_sha===.+\)\{\s+try\{console.info\("BEAGU_RELEASE_ACCESS_V1 "/);
 assert.equal(text.slice(text.indexOf('async function workerAction')),before.content.slice(before.content.indexOf('async function workerAction')));
 assert.equal(text.slice(text.indexOf('async function wakeDispatcher'),text.indexOf('function exactCleanProof')),before.content.slice(before.content.indexOf('async function wakeDispatcher'),before.content.indexOf('function exactCleanProof')));
});
test('no credential, invalid workflow, and permission denial stop at identity before extra GETs',async()=>{
 for(const [value,status] of [['',null],[token,401],[token,403],[token,404]]){
  let calls=0;
  const d=await readHostedAccess(value,async()=>{calls++;return new Response(token,{status})});
  assert.equal(calls,value?1:0);assert.equal(d.http,status);assert(!JSON.stringify(d).includes(token));
 }
});
test('workflow readable, mixed endpoint access, no write inference, no raw error, no URLs',async()=>{
 const seen=[];
 const d=await readHostedAccess(token,async(url,o)=>{
  const u=new URL(url);assert.equal(o.method,'GET');assert.equal(u.origin,'https://api.github.com');assert.equal(o.redirect,'error');
  assert.equal(o.headers.Authorization,'Bearer '+token);seen.push(u.pathname);
  if(u.pathname.includes('/actions/'))return Response.json(wf);
  if(u.pathname.endsWith('/pages'))throw Error(token);
  return new Response(token,{status:u.pathname.endsWith('/deployments')?403:200});
 });
 assert.equal(seen.length,5);
 assert.deepEqual(d,{kind:'dispatch_diagnostic_v1',workflow:'workflow_readable_active',http:200,dispatch_write:'unverified',contents:200,deployments:403,pages:null,pages_status:200});
});
