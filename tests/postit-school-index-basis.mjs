import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {webcrypto} from 'node:crypto';
import {indexBasisFor,registeredIndex} from '../supabase/functions/_shared/school-index-basis.mjs';

const source=readFileSync('supabase/functions/beagu-postit-api-v1/index.ts','utf8').replace(/^import[^\n]*;\s*$/gm,'');
const code=stripTypeScriptTypes(source)+'\nglobalThis.fixtureSchools=schoolInfo;';
const basis={edition:'2026:100:25',asOf:'2026-12-07'};
const ids=Array.from({length:21},(_,i)=>'FIX'+String(i).padStart(4,'0'));
function fixture(options={}){
 const calls=[],state={level:2,...options};
 let handler;
 const db={from(table){
  let selectedIds=[];
  const q={select(){return q;},eq(){return q;},gt(){return q;},order(){return q;},
   in(field,list){if(field==='school_id')selectedIds=Array.from(list);if(field==='survey_year')assert.deepEqual(Array.from(list),[2023,2024,2025]);return q;},
   maybeSingle(){assert.equal(table,'beagu_level_sessions');return {data:{access_level:state.level},error:null};},
   then(resolve,reject){
    let data=[];
    if(table==='schools')data=selectedIds.map(school_id=>({school_id,school_name:'Fixture',sido:'서울'}));
    else if(table==='beagu_school_report_yearly')data=selectedIds.flatMap(school_id=>[{school_id,survey_year:2026,percentile:99},{school_id,survey_year:2025,percentile:28}]);
    else assert.equal(table,'beagu_lv1_school_sort_index');
    return Promise.resolve({data,error:null}).then(resolve,reject);
   }};
  return q;
 },async rpc(method,{p_ids}){
  assert.equal(method,'beagu_2026_index_basis_read_v1');assert.ok(p_ids.length<=20);calls.push(Array.from(p_ids));
  if(state.throwRead)throw Error('fixture outage');if(state.downgrade)state.level=1;
  const current=state.switched&&calls.length===2?{...basis,asOf:'2026-12-06'}:basis;
  const schools=state.withdrawn?{}:Object.fromEntries(Array.from(p_ids,id=>[id,{_indexSourceRow:state.wrongRow?99:100+ids.indexOf(id),percentile:0}]));
  return {data:{active:true,indexBasis:current,schools},error:null};
 }};
 const sandbox={Deno:{env:{get:()=>'fixture'},serve:f=>{handler=f;}},crypto:webcrypto,TextEncoder,TextDecoder,Request,Response,URL,createClient:()=>db,
  indexBasisFor,registeredIndex,console:{error(){}},fetch:()=>{throw Error('network prohibited');}};
 runInNewContext(code,sandbox);
 return {calls,batch:sandbox.fixtureSchools,send:async()=>{
  const request=new Request('https://fixture.invalid/?action=school_info&school_ids='+ids[0],{headers:{origin:'https://baeguindex.com','x-beagu-level-session':'b'.repeat(64)}});
  const response=await handler(request);assert.equal(response.headers.get('Cache-Control'),'no-store');return {status:response.status,body:await response.json()};
 }};
}
const denied=fixture({level:1});assert.equal((await denied.send()).status,403);assert.equal(denied.calls.length,0);
const accepted=await fixture().send();assert.equal(accepted.status,200);
const school=accepted.body.schools[ids[0]];assert.equal(school.percentile,0);assert.equal(school.percentile_year,2026);assert.deepEqual(school.indexBasis,basis);
assert.ok(!JSON.stringify(school).includes('_indexSourceRow'));
for(const options of [{withdrawn:true},{wrongRow:true},{throwRead:true}]){
 const result=await fixture(options).send();const historical=result.body.schools[ids[0]];assert.equal(result.status,200);
 assert.equal(historical.name,'Fixture');assert.equal(historical.percentile,28);assert.equal(historical.percentile_year,2025);assert.ok(!Object.hasOwn(historical,'indexBasis'));
}
assert.equal((await fixture({downgrade:true}).send()).status,403);
const switcher=fixture({switched:true});const afterChange=await switcher.batch(ids);
assert.deepEqual(switcher.calls.map(b=>b.length),[20,1]);
assert.ok(Object.values(afterChange).every(s=>s.percentile_year===2025&&!Object.hasOwn(s,'indexBasis')));
console.log('PASS Post-it school_info: Lv1 denied, verified zero, withdrawal, provenance, outage, late downgrade, mixed-date batches');
