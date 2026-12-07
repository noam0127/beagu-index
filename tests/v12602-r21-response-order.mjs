import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync('js/level-search.js','utf8'),level=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8'),culture=readFileSync('supabase/functions/beagu-school-culture-v1/index.ts','utf8');
const code=ui.slice(ui.indexOf('  let pagePercentileGeneration='),ui.indexOf('  function yearlyPercentileHistory('));
const create=new Function('state',`let displayedRankBasis=null,honorBatchGeneration=0,session='token',authGeneration=1,viewerTier=2,serial=1,key='key';const current2026=new Map(),historicalPresenceByYear={};const document={hidden:false},localStorage={getItem:()=>state.token},$=()=>({querySelectorAll:()=>[]}),window={BeaguHonorUI:{authorizedCards(){state.honor++;}}},searchHousingIds=()=>[],paintSearchHousing=()=>{},rank2026State=n=>({status:typeof n==='number'?'published':'unpublished',value:n??null}),updateRank2026Notice=()=>{state.paints++;},loggedOut=()=>{state.logout++;},api=()=>new Promise((resolve,reject)=>state.pending.push({resolve,reject}));${code}return {load:loadPagePercentiles,value:()=>current2026.get('1234567'),auth:()=>++authGeneration};`);
const state={token:'token',pending:[],honor:0,paints:0,logout:0},f=create(state),list=[{school_id:'1234567'}];
const a=f.load(list,1,true),b=f.load(list,1);
state.pending[1].resolve({values:{}});await b;assert.deepEqual(f.value(),{status:'unpublished',value:null});
state.pending[0].resolve({values:{'1234567':99}});await a;assert.deepEqual(f.value(),{status:'unpublished',value:null});assert.equal(state.paints,1);assert.equal(state.honor,1);
const c=f.load(list,1),d=f.load(list,1);
state.pending[3].reject(Error('offline'));await d;assert.deepEqual(f.value(),{status:'error'});
state.pending[2].resolve({values:{'1234567':88}});await c;assert.deepEqual(f.value(),{status:'error'});assert.equal(state.paints,2);
const e=f.load(list,1),g=f.load(list,1);
state.pending[5].resolve({values:{'1234567':42}});await g;
state.pending[4].reject(Error('older failure'));await e;assert.deepEqual(f.value(),{status:'published',value:42});assert.equal(state.paints,3);
const h=f.load(list,1);f.auth();state.pending[6].resolve({values:{'1234567':77}});await h;assert.deepEqual(f.value(),{status:'published',value:42});assert.equal(state.paints,3);
for(const src of [level,culture]){
 assert.ok(src.includes('finally{releaseActor?.();releaseRead?.();releaseToken?.();}'));
 assert.ok(src.indexOf('releaseToken=tokenOccupancy.acquire')<src.indexOf('releaseRead=await readAdmission.acquire'));
 assert.ok(src.indexOf('readAdmission.acquire(req.signal)')<src.indexOf('actorOccupancy.acquire(actor)'));
 assert.ok(!/readShield\(|readCost\(|beagu_consume_read_budget_v1/.test(src));
}
assert.ok(/const digest=await sha256\(raw\)/.test(culture));
assert.ok(/getEditedMbti\(\{tokenHash:digest,schoolIds:body\.schoolIds,rpc:/.test(culture));
assert.ok(culture.includes(".eq('token_sha256',digest)"));
assert.ok(culture.indexOf('if(sessionError||!session')<culture.indexOf('actorOccupancy.acquire(actor)'));
console.log('PASS superseded success/failure cannot overwrite newer publication check; auth and admission contract');
