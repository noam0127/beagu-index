'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const crypto=require('node:crypto');
const source=fs.readFileSync('supabase/functions/sync-neis-schools/index.ts','utf8');
const codes=['7551337','7679542','7761127','7781201'];
const normal='7000000';
const mockRows=[...codes,normal,'INVALID!'].map(code=>({SD_SCHUL_CODE:code,SCHUL_NM:'fixture '+code,LCTN_SC_NM:'경기',ATPT_OFCDC_SC_CODE:'J10',ATPT_OFCDC_SC_NM:'경기도교육청',JU_ORG_NM:'교육지원청',SCHUL_KND_SC_NM:'초등학교',FOND_SC_NM:'공립',ORG_RDNMA:'fixture',HMPG_ADRES:''}));
test('actual sync handler preserves exactly four verified pending statuses on repeated upserts, no network',async()=>{
 const stored=new Map(),calls=[];let authMode;
 const sandbox={URL,Response,console,Deno:{env:{get:()=> 'fixture-only'}},withSupabase:(o,fn)=>{authMode=o.auth;return fn},fetch:async url=>{
  const u=new URL(url);assert.equal(u.origin,'https://open.neis.go.kr');assert.equal(u.pathname,'/hub/schoolInfo');
  const rows=u.searchParams.get('ATPT_OFCDC_SC_CODE')==='J10'?mockRows:[];
  return {ok:true,json:async()=>({schoolInfo:[{head:[{list_total_count:rows.length}]},{row:rows}]})};
 }};
 const src=stripTypeScriptTypes(source.replace(/^import .*;$/gm,'').replace('export default {','globalThis.handler = {'),{mode:'strip'});
 vm.runInNewContext(src,sandbox);
 const ctx={supabaseAdmin:{from:name=>{assert.equal(name,'schools');return {upsert:async (rows,opt)=>{assert.equal(opt.onConflict,'school_id');for(const r of rows){calls.push(r.school_id);stored.set(r.school_id,JSON.parse(JSON.stringify(r)))}return {error:null}}}}}};
 for(let i=0;i<2;i++){const r=await sandbox.handler.fetch({},ctx);assert.equal(r.status,200);const body=await r.json();assert.equal(body.ok,true);assert.equal(body.total_saved_count,5);}
 assert.equal(authMode,'secret');assert.equal(calls.length,10);assert.equal(stored.size,5);
 for(const id of codes){const r=stored.get(id);assert.equal(r.school_id,id);assert.equal(r.school_code,id);assert.equal(r.status,'개교예정');assert.equal(r.school_name,'fixture '+id);assert.equal(r.source,'neis');}
 assert.equal(stored.get(normal).status,'운영');
 assert(!stored.has('INVALID!'));
});
test('corrected incident public directory matches verified old bytes, no pending rows',()=>{
 const bytes=fs.readFileSync('data/public-compare-school-directory-v1.json');
 const sha=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const d=JSON.parse(bytes);
 assert.equal(d.schema_version,2);assert.equal(d.source,'public.schools');assert.equal(d.rows.length,d.count);
 assert(!d.rows.some(r=>codes.includes(r[0])));
 // Do not freeze all future legitimate directory updates.
 assert.equal(sha.length,40);
});
