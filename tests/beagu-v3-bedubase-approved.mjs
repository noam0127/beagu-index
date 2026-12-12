import assert from 'node:assert/strict';
import {createBedubaseSnapshot,validBedubaseQuery,bedubaseExportProof,createBedubasePublisher,createBedubaseAuthorityCheck} from '../preview/beagu-v3/bedubase-approved.mjs';
import {createIntelligenceReader} from '../preview/beagu-v3/intelligence-reader.mjs';
const now=Date.parse('2026-12-12T04:00:00Z');
const q={source:'bedubaseApproved',room:'02',year:2026,metric:'school_count'};
const row={id:'bd_'+'a'.repeat(32),room:'02',metric:'school_count',year:2026,basisOn:'2026-04-01',publishedOn:'2026-05-01',observedOn:'2026-12-11',sourceUrl:'https://www.data.go.kr/data/12345678/standard.do',edition:1,minimumLevel:1,status:'verified',aiApproved:true,privacy:'national_aggregate',value:42,unit:'schools',sampleSize:null};
const raw=(rows=[row],revision=1,checkedAt=now)=>({rows,revision,checkedAt});
let n=0;const check=(ok,label)=>{assert.ok(ok,label);n++};
const find=(rows,mode=1,query=q)=>createBedubaseSnapshot(raw(rows),now).find(query,mode);
check(validBedubaseQuery(q),'query');
check(!validBedubaseQuery({...q,person:'x'}),'no person query');
check(!validBedubaseQuery({...q,room:'05'}),'metric domain');
check(find([row],0).items.length===0,'level locked');
const result=find([row]);
check(result.items[0].value===42&&result.items[0].basisOn===row.basisOn&&result.items[0].sourceUrl===row.sourceUrl&&result.items[0].sampleSize===null,'source, time, sample');
check(!JSON.stringify(result).includes(row.id),'no internal identifiers');
for(const status of ['candidate','held','withdrawn'])check(find([{...row,status}]).items.length===0,status);
check(find([{...row,aiApproved:false}]).items.length===0,'approval required');
check(find([{...row,value:0}]).items[0].value===0,'explicit zero');
check(find([row,{...row,id:'bd_'+'b'.repeat(32),minimumLevel:2,value:43}]).state==='unavailable','cross-level conflicting facts');
for(const bad of [{...row,raw:'private'},{...row,sourceUrl:'https://docs.google.com/private'},{...row,privacy:'school'},{...row,value:null},{...row,basisOn:'2025-04-01'},{...row,observedOn:'2027-01-01'}]){
 assert.throws(()=>find([bad]));n++;
}
assert.throws(()=>find([row,row]));n++;
assert.throws(()=>createBedubaseSnapshot(raw([row],1,now-60001),now));n++;
const survey={...row,room:'07',metric:'survey_response_count',unit:'responses',minimumLevel:2,sampleSize:42};
const sq={...q,room:'07',metric:'survey_response_count'};
check(find([survey],1,sq).items.length===0,'survey level2');
check(find([survey],2,sq).items[0].sampleSize===42,'sample required');
assert.throws(()=>find([{...survey,sampleSize:null}],2,sq));n++;
for(const room of ['01','02','03','04','05','06','07','08']){
 const item={...row,room,metric:'reference',value:null,unit:null,privacy:'public_document'};
 check(find([item],1,{...q,room,metric:'reference'}).items.length===1,'reference room '+room);
}
let reads=0,mode=1,revision=1,changed=false,revoked=false;
const options={clock:()=>now,authorize:async()=>revoked?null:{subject:'fixture',level:mode,revision:0,expiresAt:now+100000},reserveQuota:async()=>true,readPublic:async()=>{throw Error('unexpected read')},readBedubase:async()=>{reads++;return raw(changed&&reads===2?[{...row,status:'withdrawn'}]:[row],revision)}};
const req={mode:1,queries:[q]};
const call=opts=>createIntelligenceReader(opts)(req,{},new AbortController().signal);
check((await call(options)).results[0].items[0].value===42&&reads===2,'two authoritative reads');
reads=0;changed=true;check((await call(options)).code==='reference_changed','same revision withdrawal in flight');
reads=0;changed=false;
check((await call({...options,readBedubase:async()=>{reads++;if(reads===2)revoked=true;return raw()}})).code==='authorization_changed','revocation before reply');
revoked=false;check((await call({...options,readBedubase:null})).code==='source_unavailable','unconfigured source');
check((await call({...options,readBedubase:async()=>{throw Error('offline')}})).code==='unavailable','no stale fallback');
// A batch must not replace its original approval snapshot. Otherwise a withdrawal
// between queries can leave an earlier result in the successful response.
// The current gate deliberately rejects repeated source types. Preserve that limit.
const duplicate={mode:1,queries:[q,{...q,room:'03',metric:'reference'}]};
reads=0;
const duplicateReply=await createIntelligenceReader(options)(duplicate,{},new AbortController().signal);
check(duplicateReply.code==='unsupported'&&reads===0,'duplicate source types rejected before any read');
const batch={mode:1,queries:[q,{source:'guide',key:'home'}]};
const batchCall=opts=>createIntelligenceReader(opts)(batch,{},new AbortController().signal);
reads=0;
const stable=await batchCall({...options,readBedubase:async()=>{reads++;return raw()}});
check(stable.ok===true&&stable.results.length===2&&reads===2,'batch pins one snapshot and rechecks once');
for(const next of [{...row,status:'withdrawn'},{...row,aiApproved:false},{...row,minimumLevel:2},{...row,value:43,edition:2}]){
 reads=0;
 const reply=await batchCall({...options,readBedubase:async()=>{reads++;return raw(reads===1?[row]:[next])}});
 check(reply.code==='reference_changed'&&!Object.hasOwn(reply,'results')&&reads===2,'batch rejects changed approval or content');
}
reads=0;
const changedRevision=await batchCall({...options,readBedubase:async()=>raw([row],++reads)});
check(changedRevision.code==='reference_changed'&&!Object.hasOwn(changedRevision,'results'),'batch rejects changed revision');

// Keep the SAME service instance across independent requests: a fresh-looking
// old export must not resurrect a withdrawn item after a newer revision.
let exportState=raw([row],10);
const persistent=createIntelligenceReader({...options,readBedubase:async()=>exportState});
const run=()=>persistent(req,{},new AbortController().signal);
check((await run()).results[0].items.length===1,'initial approved export');
exportState=raw([{...row,status:'withdrawn'}],11);
check((await run()).results[0].items.length===0,'new revision withdrawal');
exportState=raw([row],10);
check((await run()).code==='reference_changed','rollback rejected across requests');
exportState=raw([row],11);
check((await run()).code==='reference_changed','same revision changed content taints revision');
exportState=raw([{...row,status:'withdrawn'}],11);
check((await run()).code==='reference_changed','tainted revision stays blocked');
exportState=raw([row],12);
check((await run()).results[0].items.length===1,'new authoritative approval revision recovers');
exportState=raw([{...row,aiApproved:false}],12);
check((await run()).code==='reference_changed','same revision revoked approval blocked');
exportState=raw([row],12);
check((await run()).code==='reference_changed','same revision cannot restore approval');

// Shared authoritative head test double: independent of any reader instance.
const proofFor=async state=>{
 const s=createBedubaseSnapshot(state,now);
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.fingerprint));
 return {revision:s.revision,digest:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
};
const approved=raw([row],20),withdrawn=raw([{...row,status:'withdrawn'}],21);
let authority=await proofFor(approved),candidate=approved,proofCalls=0;
const authoritative=async proof=>{
 proofCalls++;
 assert.deepEqual(Object.keys(proof).sort(),['digest','revision']);
 return proof.revision===authority.revision&&proof.digest===authority.digest;
};
const sharedOpts={...options,readBedubase:async()=>candidate,checkBedubaseRevision:authoritative};
const workerA=createIntelligenceReader(sharedOpts);
const workerB=createIntelligenceReader(sharedOpts);
const onWorker=worker=>worker(req,{},new AbortController().signal);
check((await onWorker(workerA)).ok&&proofCalls===1,'independent authority confirms approved proof');
authority=await proofFor(withdrawn);
check((await onWorker(workerB)).code==='reference_changed','cold worker rejects stale export after withdrawal');
candidate=withdrawn;
check((await onWorker(workerB)).results[0].items.length===0,'authoritative withdrawal visible as empty');
candidate=raw([row],21);
check((await onWorker(createIntelligenceReader(sharedOpts))).code==='reference_changed','cold worker rejects same revision wrong digest');
candidate=approved;authority=await proofFor(approved);
for(const checkBedubaseRevision of [async()=>false,async()=>({ok:true}),async()=>{throw Error('offline')}]) {
 const reply=await call({...sharedOpts,checkBedubaseRevision});
 check(!reply.ok&&!Object.hasOwn(reply,'results'),'authority failure or ambiguous reply fails closed');
}
const revocation=await call({...sharedOpts,checkBedubaseRevision:async()=>{revoked=true;return true}});
check(revocation.code==='authorization_changed','authorization revoked during authority check');revoked=false;
// A later request observes withdrawal while the first request waits on its
// final authority comparison. Local proof must be checked again after await.
let unblock,entered;
const waiting=new Promise(resolve=>{entered=resolve});
const racing=createIntelligenceReader({...sharedOpts,checkBedubaseRevision:async proof=>{
 if(proof.revision===20){entered();return new Promise(resolve=>{unblock=resolve})}
 return authoritative(proof);
}});
const oldRequest=onWorker(racing);
await waiting;candidate=withdrawn;authority=await proofFor(withdrawn);
const fresh=await onWorker(racing);
check(fresh.ok&&fresh.results[0].items.length===0,'concurrent withdrawal accepted');
unblock(true);
const oldReply=await oldRequest;
check(oldReply.code==='reference_changed'&&!Object.hasOwn(oldReply,'results'),'in-flight old proof rejected even after delayed positive check');

// Publisher and reader share a canonical proof. The following atomic store is
// a synthetic in-memory test double, not an installed database or approval.
const other={...row,id:'bd_'+'b'.repeat(32),status:'held'};
const first=raw([row,other],30);
const firstProof=await bedubaseExportProof(first,now);
check(JSON.stringify(firstProof)===JSON.stringify(await proofFor(first)),'publisher digest matches existing reader digest');
check((await bedubaseExportProof(raw([other,row],30,now-10),now)).digest===firstProof.digest,'row order and freshness do not change canonical digest');
check((await bedubaseExportProof(raw([row,{...other,status:'withdrawn'}],30),now)).digest!==firstProof.digest,'hidden status covered by digest');
let head=firstProof,stored=first,commits=0;
const matches=(a,b)=>a&&b&&a.revision===b.revision&&a.digest===b.digest;
const publish=createBedubasePublisher({clock:()=>now,commitApprovedExport:async ({expected,next,approvedExport})=>{
 commits++;
 if(!matches(expected,head))return false;
 // no await between CAS and transaction commit in the test double
 head=next;stored=approvedExport;return true;
}});
const currentCheck=createBedubaseAuthorityCheck({readCommittedHead:async()=>head});
check(await currentCheck(firstProof),'reader sees provisioned head');
const removal=raw([{...row,status:'withdrawn'},other],31);
const alternative=raw([row,{...other,status:'withdrawn'}],31);
const raced=await Promise.all([publish(firstProof,removal),publish(firstProof,alternative)]);
check(raced.filter(Boolean).length===1&&commits===2,'concurrent publishers only one CAS wins');
check(matches(head,await bedubaseExportProof(stored,now)),'committed projection and head match');
check(!await currentCheck(firstProof),'old proof denied after publication');
const winner=head;
check(await currentCheck(winner),'new proof permitted');
const readCommitted=createIntelligenceReader({...options,readBedubase:async()=>stored,checkBedubaseRevision:currentCheck});
const consistentReply=await onWorker(readCommitted);
check(consistentReply.ok&&consistentReply.results[0].items.length===(stored.rows.some(v=>v.id===row.id&&v.status==='verified')?1:0),'reader consumes winning publisher projection');
const staleWorker=createIntelligenceReader({...options,readBedubase:async()=>first,checkBedubaseRevision:currentCheck});
check((await onWorker(staleWorker)).code==='reference_changed','reader rejects previous export even after restart');
const beforeCommits=commits;
for(const bad of [raw([row],31),raw([row],33),raw([{...row,raw:'private'}],32),raw([row],32,now-60001)]){
 check(!await publish(winner,bad),'invalid successor rejected');
}
check(commits===beforeCommits,'invalid successors never reach commit adapter');
check(!await publish(null,raw([row],32)),'missing expected head cannot bootstrap');
check(!await publish({...winner,digest:'x'.repeat(64)},raw([row],32)),'invalid proof cannot publish');
const cancelled=new AbortController();cancelled.abort();
check(!await publish(winner,raw([row],32),cancelled.signal)&&!await currentCheck(winner,cancelled.signal),'cancelled calls fail closed');
check(!await createBedubaseAuthorityCheck({readCommittedHead:async()=>null})(winner),'missing authoritative head denied');
check(!await createBedubaseAuthorityCheck({readCommittedHead:async()=>({...winner,extra:true})})(winner),'unexpected authority shape denied');
check(!await createBedubaseAuthorityCheck({readCommittedHead:async()=>{throw Error('offline')}})(winner),'offline authority denied');
check(!await createBedubasePublisher({clock:()=>now,commitApprovedExport:async()=>({ok:true})})(winner,raw([row],32)),'ambiguous commit not reported as success');
check(!await publish(firstProof,raw([row],31)),'stale CAS cannot overwrite winner');
check(matches(head,winner),'failed CAS leaves head intact');
console.log('PASS '+n+' approved Bedubase checks');
