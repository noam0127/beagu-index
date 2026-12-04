import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadAdmission,createActorOccupancy,isProtectedLevelReadAction} from '../supabase/functions/_shared/read-admission-v12602.mjs';
const gate=createReadAdmission(),tokens=createActorOccupancy();
const a=[];
for(let i=0;i<4;i++){const lease=tokens.acquire('same-digest');assert.ok(lease);a.push(lease);}
for(let i=0;i<12;i++)assert.equal(tokens.acquire('same-digest'),null);
const other=tokens.acquire('other-digest');assert.ok(other);
assert.deepEqual(gate.stats(),{active:0,waiting:0});
const leases=await Promise.all([...a,other].map(()=>gate.acquire()));
assert.equal(gate.stats().active,5);
leases.forEach(f=>f());a.forEach(f=>f());other();
assert.deepEqual(tokens.stats(),{actors:0,active:0});
for(const key of ['verify','login','logout','public_school_like_search','public_school_basics_2026','school_like_state'])assert.equal(isProtectedLevelReadAction(key),false);
for(const key of ['offices','school','ranked_schools','percentiles','survey_comparisons','honor_hall'])assert.equal(isProtectedLevelReadAction(key),true);
const level=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8'),culture=readFileSync('supabase/functions/beagu-school-culture-v1/index.ts','utf8');
for(const src of [level,culture]){
 assert.ok(src.indexOf('releaseToken=tokenOccupancy.acquire')<src.indexOf('releaseRead=await readAdmission.acquire'));
 assert.ok(src.includes('finally{releaseActor?.();releaseRead?.();releaseToken?.();}'));
 assert.ok(!src.includes('beagu_consume_read_budget_v1'));
}
assert.ok(level.includes('const session=await check(req)'));
assert.ok(level.includes("await check(req);"));
assert.ok(culture.includes('tokenHash:digest'));
const ui=readFileSync('js/level-search.js','utf8');
const fn=ui.slice(ui.indexOf('  async function localPublicRank('),ui.indexOf('  // R3: share an entire'));
const fixture=new Function('state',`let session='token',authGeneration=0,viewerTier=2,serial=1,level=1,key='x',localRankInputs=null,localRankPoints=null,localRankPending=null,officialBasicsAvailable=true,officialBasicsIndex=new Map(),publicIndex=new Map();const LIMIT=20,LOCAL_RANK_TTL=30000,localStorage={getItem:()=>state.token};const basicsReady=Promise.resolve(),api=async()=>({level:2});const supabaseClient={from(){state.calls++;const q={select(){return q},eq(){return q},ilike(){return q},order(){return q},range(){return new Promise((resolve,reject)=>state.waits.push({resolve,reject}));}};return q;}};const window={BeaguPublicSchoolBasics2026:{rank:rows=>rows},BeaguSchoolGamePoints:{readTotals:async()=>({}),rank:rows=>rows}};${fn}return {run:localPublicRank,next:()=>++serial,clear:()=>{++authGeneration;session='next';localRankInputs=null;localRankPoints=null;localRankPending=null;}};`);
const state={token:'token',calls:0,waits:[]},f=fixture(state),row={school_id:'1234567'};
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const first=f.run('','부산','','student_count','asc',1,0);const rejectedFirst=assert.rejects(first,/STALE_SEARCH/);await settle();
const second=f.run('','부산','','male_teacher_ratio','desc',f.next(),0);await settle();assert.equal(state.calls,1);
state.waits[0].resolve({data:[row],count:1,error:null});await rejectedFirst;assert.deepEqual((await second).schools,[row]);
const third=f.run('','부산','','student_count','asc',f.next(),0);assert.deepEqual((await third).schools,[row]);assert.equal(state.calls,1);
const old=f.run('','서울','','student_count','asc',f.next(),0);const stale=assert.rejects(old,/STALE_DIRECTORY/);await settle();f.clear();state.token='next';
state.waits[1].resolve({data:[row],count:1,error:null});await stale;
const fresh=f.run('','서울','','student_count','asc',f.next(),0);await settle();assert.equal(state.calls,3);state.waits[2].resolve({data:[row],count:1,error:null});assert.deepEqual((await fresh).schools,[row]);
console.log('PASS token occupancy, auth preservation, scope-local pending reuse, stale auth rejection');
