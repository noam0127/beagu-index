import {test} from 'node:test';
import assert from 'node:assert/strict';
import {P,directoryDelta,decideCurrentEvidence} from '../docs/pages-data-refresh-current-evidence-candidate.mjs';
const doc=(rows,generated_at='a')=>({schema_version:1,source:'fixture',generated_at,count:rows.length,rows});
const row=(id,name='school')=>[String(id),name,'region','office','public'];
test('timestamp-only changes are distinct from actual additions',()=>{const a=doc([row(1)]);assert.deepEqual(directoryDelta(a,doc([row(1)],'b')),{oldCount:1,newCount:1,added:0,removed:0,changed:0,hasContentChange:false});assert.equal(directoryDelta(a,doc([row(1),row(2)])).added,1);});
test('changes and removals are not treated as timestamp-only',()=>{const d=directoryDelta(doc([row(1),row(2)]),doc([row(1,'new')]));assert.equal(d.changed,1);assert.equal(d.removed,1);assert.equal(d.hasContentChange,true);});
test('duplicate identity and malformed rows fail closed',()=>{assert.throws(()=>directoryDelta(doc([row(1),row(1)]),doc([])));assert.throws(()=>directoryDelta(doc([['1']]),doc([])));});
test('existing overseas rows legitimately have null establishment field, not null identity',()=>{const a=['9900001','overseas','overseas','Japan',null];assert.equal(directoryDelta(doc([a]),doc([a,row(2)])).added,1);assert.throws(()=>directoryDelta(doc([[null,'school','region','office',null]]),doc([])));assert.throws(()=>directoryDelta(doc([['9900001',null,'region','office',null]]),doc([])));});
const hashes=()=>Object.fromEntries(['release-info.json','index.html','levels.html',P.directory].map(k=>[k,'a'.repeat(64)]));
function fixture(){
 const old={http:200,schema:1,environment:'production',commit:P.production,version:P.version,blob:P.oldBlob,hashes:hashes()};
 const provider={main:P.controller,pagesStatus:'',terminalOwned:true,generic:[{id:1,states:['failure']}]};
 return {publicReads:[old,structuredClone(old)],providerRounds:[provider,structuredClone(provider)],source:{controller:P.controller,publisher:P.publisher,workflow:P.workflow,generatorWorkflow:P.generatorWorkflow,artifact:P.artifact,digest:P.digest,generatorRun:P.generatorRun},delta:{oldCount:6369,newCount:6373,added:4,removed:0,changed:0,hasContentChange:true},artifactProof:{job_id:P.job,controller:P.controller,run_id:P.run,candidate:P.production,blob:P.newBlob,artifact_id:P.artifact,artifact_digest:P.digest,hashes:{...hashes(),[P.directory]:'b'.repeat(64)}}};
}
test('complete evidence still does not allow any production write or retry',()=>{const r=decideCurrentEvidence(fixture());assert.deepEqual(r.blockers,[]);assert.equal(r.preserveNewDirectory,true);assert.equal(r.requiresSeparateApproval,true);for(const k of ['mayMutate','mayRetry','mayPublish'])assert.equal(r[k],false);});
for(const [name,edit,blocker] of [['changed main',f=>f.providerRounds[1].main='x','provider_unverified'],['generic ambiguity',f=>f.providerRounds[0].terminalOwned=false,'provider_unverified'],['old directory not live',f=>f.publicReads[1].blob=P.newBlob,'old_public_unverified'],['wrong generator',f=>f.source.generatorRun=1,'source_unverified'],['wrong data',f=>f.delta.changed=1,'directory_delta_unverified'],['wrong artifact',f=>f.artifactProof.blob=P.oldBlob,'archive_unverified'],['same archive directory bytes',f=>f.artifactProof.hashes[P.directory]='a'.repeat(64),'directory_bytes_not_distinct']])test(name,()=>{const f=fixture();edit(f);const r=decideCurrentEvidence(f);assert(r.blockers.includes(blocker));assert.equal(r.mayPublish,false);});
test('missing evidence remains blocked',()=>assert.equal(decideCurrentEvidence({}).blockers.length,5));
