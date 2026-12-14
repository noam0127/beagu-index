import assert from 'node:assert/strict';
import {bedubaseExportProof} from '../preview/beagu-v3/bedubase-approved.mjs';
import {createBedubasePostgresReader,createBedubasePostgresPublisher} from '../preview/beagu-v3/bedubase-postgres.mjs';
import {createIntelligenceReader} from '../preview/beagu-v3/intelligence-reader.mjs';
// Synthetic fixtures only. The executor models the documented SQL contract,
// not the PostgreSQL parser, isolation semantics or role permissions.
const now=Date.parse('2026-12-12T04:00:00Z');
let time=now;
const clock=()=>time;
const row={id:'bd_'+'a'.repeat(32),room:'02',metric:'school_count',year:2026,basisOn:'2026-04-01',publishedOn:'2026-05-01',observedOn:'2026-12-11',sourceUrl:'https://www.data.go.kr/data/12345678/standard.do',edition:1,minimumLevel:1,status:'verified',aiApproved:true,privacy:'national_aggregate',value:42,unit:'schools',sampleSize:null};
const raw=(revision=1,rows=[row],checkedAt=now)=>({revision,rows,checkedAt});
const first=raw(),firstProof=await bedubaseExportProof(first,now);
let state={revision:'1',digest:firstProof.digest,approvedExport:first};
let reads=0,writes=0,checks=0;
const check=(v,msg)=>{assert.ok(v,msg);checks++};
async function reject(p,msg){await assert.rejects(p);checks++}
const readerExecute=async ({text,values,signal})=>{
 reads++;
 assert.equal(values.length,0);
 assert.ok(text.startsWith('SELECT ')&&!text.includes('UPDATE'));
 assert.ok(text.includes('WHERE slot = 1'));
 if(signal?.aborted)throw Error('cancelled');
 if(!state)return [];
 if(text.includes('AS "checkedAt"'))return [{revision:state.revision,digest:state.digest,checkedAt:String(state.approvedExport.checkedAt)}];
 return [structuredClone(state)];
};
const publisherExecute=async ({text,values,signal})=>{
 writes++;
 assert.ok(text.startsWith('UPDATE ')&&text.includes('revision = $1::bigint')&&text.includes('digest = $2::text')&&text.includes('RETURNING'));
 assert.equal(values.length,5);
 assert.ok(!text.includes(row.id));
 if(signal?.aborted)throw Error('cancelled');
 const [previous,digest,revision,nextDigest,encoded]=values;
 if(!state||previous!==state.revision||digest!==state.digest||Number(revision)!==Number(previous)+1)return [];
 // Synchronous single replacement models the conditional UPDATE.
 state={revision,digest:nextDigest,approvedExport:JSON.parse(encoded)};
 return [{revision,digest:nextDigest}];
};
const reader=createBedubasePostgresReader({execute:readerExecute,clock});
const publish=createBedubasePostgresPublisher({execute:publisherExecute,clock});
check(Object.keys(reader).sort().join(',')==='checkBedubaseRevision,readBedubase','read-only surface');
check((await reader.readBedubase()).revision===1,'initial read');
check(await reader.checkBedubaseRevision(firstProof),'initial head');
check((await reader.readBedubase()).checkedAt===now,'no manufactured freshness');
const withdrawal=raw(2,[{...row,status:'withdrawn',aiApproved:false}]);
const competing=raw(2,[{...row,status:'held'}]);
const winner=await Promise.all([publish(firstProof,withdrawal),publish(firstProof,competing)]);
check(winner.filter(Boolean).length===1&&writes===2,'only one conditional update wins in double');
const current=await reader.readBedubase(),head=await bedubaseExportProof(current,now);
check(head.revision===2&&head.digest===state.digest,'committed projection proof agrees');
check(!await reader.checkBedubaseRevision(firstProof),'stale proof denied');
check(await reader.checkBedubaseRevision(head),'new proof accepted');
check(!await publish(firstProof,withdrawal),'stale publisher cannot overwrite');
const count=writes;
check(!await publish(head,raw(4)),'skipped revision rejected before write');
check(!await publish(head,raw(3,[{...row,raw:'not allowed'}])),'raw field rejected before write');
check(writes===count,'invalid write did not reach executor');
const service=createIntelligenceReader({clock,authorize:async()=>({subject:'synthetic',level:1,revision:0,expiresAt:now+100000}),reserveQuota:async()=>true,readPublic:async()=>{throw Error('unexpected')},...reader});
const request={mode:1,queries:[{source:'bedubaseApproved',room:'02',year:2026,metric:'school_count'}]};
const response=await service(request,{},new AbortController().signal);
check(response.ok&&response.results[0].items.length===0,'reader integration hides withdrawn or held record');
const saved=state;
state={...saved,approvedExport:raw(2)};
await reject(reader.readBedubase(),'mismatched projection');
state={...saved,revision:'02'};
await reject(reader.readBedubase(),'noncanonical bigint text');
check(!await reader.checkBedubaseRevision(head),'invalid head fails closed');
state=saved;time=now+60001;
await reject(reader.readBedubase(),'expired approved observation');
check(!await reader.checkBedubaseRevision(head),'expiry enforced at final head read');
time=now;
const before=reads;const abort=new AbortController();abort.abort();
await reject(reader.readBedubase(abort.signal),'aborted read');
check(!await reader.checkBedubaseRevision(head,abort.signal)&&reads===before,'aborted requests do not execute');
for(const execute of [async()=>[],async()=>[saved,saved],async()=>{throw Error('offline')}]){
 const broken=createBedubasePostgresReader({execute,clock});
 await reject(broken.readBedubase(),'bad reader');
 check(!await broken.checkBedubaseRevision(head),'bad authority');
}
const next=raw(3,[]);
for(const execute of [async()=>[],async()=>[{revision:'3',digest:'0'.repeat(64)}],async()=>({rowCount:1}),async()=>{throw Error('ambiguous')}])
 check(!await createBedubasePostgresPublisher({execute,clock})(head,next),'bad or ambiguous write response');
state=null;
check(!await publish(head,next),'missing head cannot bootstrap');
await reject(reader.readBedubase(),'missing head');
check(!await reader.checkBedubaseRevision(head),'missing head denies');
console.log('PASS '+checks+' Bedubase PostgreSQL adapter checks (synthetic executor only)');
