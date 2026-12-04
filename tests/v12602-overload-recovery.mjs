import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadAdmission,isLevelReadAction} from '../supabase/functions/_shared/read-admission-v12602.mjs';
const ui=readFileSync('js/level-search.js','utf8');
const helper=ui.slice(ui.indexOf('  async function recoverBusyRead('),ui.indexOf('  async function api(action, payload'));
const recover=new Function(helper+'\nreturn recoverBusyRead;')();
const busy={response:{status:503},data:{error:'READ_BUSY'}},ok={response:{status:200},data:{ok:true}};
for(const action of ['school','ranked_schools','offices','percentiles','survey_comparisons']){
 let calls=0,wait=[];
 const result=await recover(async()=>++calls===1?busy:ok,action,()=>true,async ms=>wait.push(ms),()=>0.5);
 assert.equal(result,ok);assert.equal(calls,2);assert.deepEqual(wait,[2500]);
}
for(const action of ['verify','login','logout','school_like_add']){
 let calls=0;assert.equal(await recover(async()=>{calls++;return busy;},action,()=>true,async()=>{throw Error('unexpected delay');}),busy);assert.equal(calls,1);
}
for(const status of [429,401,403,500]){
 const result={response:{status},data:{error:'READ_BUSY'}};
 assert.equal(await recover(async()=>result,'school',()=>true,async()=>{throw Error('unexpected retry');}),result);
}
let calls=0;assert.equal(await recover(async()=>{calls++;return busy;},'school',()=>true,async()=>{},()=>0),busy);assert.equal(calls,2);
let current=true;calls=0;await assert.rejects(recover(async()=>{calls++;return busy;},'school',()=>current,async()=>{current=false;},()=>0),/STALE_READ_RETRY/);assert.equal(calls,1);
assert.equal(isLevelReadAction('verify'),false);assert.equal(isLevelReadAction('ranked_schools'),true);
const level=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8');
assert.ok(level.indexOf("if(body.action==='verify')return send")<level.indexOf("await readShield(admin,subject"));
assert.ok(level.includes("if(isLevelReadAction(body.action))"));
assert.ok(ui.includes("return await recoverBusyRead(sendRead,action,current);"));
// Simulated paced traffic: 200/500 users, each three read requests, 8 at a time;
// proves admission accounting, not database throughput or wall-clock latency.
for(const users of [200,500]){
 const pool=createReadAdmission();
 let completed=0;
 for(let offset=0;offset<users*3;offset+=8){
  const leases=await Promise.all(Array.from({length:Math.min(8,users*3-offset)},()=>pool.acquire()));
  if(leases.some(v=>typeof v!=='function'))throw Error('paced rejection');
  completed+=leases.length;leases.forEach(release=>release());
 }
 assert.equal(completed,users*3);assert.deepEqual(pool.stats(),{active:0,waiting:0});
}
console.log('PASS R6 bounded busy recovery, auth separation, stale rejection, paced admission');
