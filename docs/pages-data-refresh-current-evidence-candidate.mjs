// REVIEW ONLY. Fixed incident evidence; neither approval nor authority to publish.
export const P=Object.freeze({
 repo:'noam0127/beagu-index',job:'8715e878-166b-483c-8c8b-5ff96782c78d',
 restoredMain:'4229336bba2133dcd5afc2011dd3f5c5c8320602',correctionMerge:'3c97497568a05debcb968422c95bb01e7f95f455',correctionHead:'5cdbd35d2b077399d55a0824ec6a3bfcb2ec65de',noopHead:'7cadcb298047038c046993c259514a29dd907c14',
 controller:'4817d31c68d87c51a251ab77c20363466daa93e8',parent:'11ab74d052a4c5b73212a98c400342c8e7d3a5a3',
 production:'b73cf32f0a9845dd62524a76e209c73d6e271578',version:'v2.00.14',
 draft:'7f16abf45bbfed06275f229aa79e28bc486fdc62',
 oldBlob:'d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3',newBlob:'f00f485593830a6c8ad58da9d8e99950c88a13df',
 run:49084403496,runnerJob:150986423246,artifact:16663124577,size:2757736,
 digest:'sha256:6f9d6ace3a9a3a9895715cd62f2dc8a79753fe342c1acb6d6a183b8ef09eb4f3',
 generatorRun:49083211488,generatorJob:150982677544,
 publisher:'e971ee79d858f55c44adc0040ef4180dca623c51',workflow:'6a7422567265d9971b96a2de50538473fd30bd5b',
 generatorWorkflow:'a96a913a3866068dae31f23e22280b7be498b021',
 directory:'data/public-compare-school-directory-v1.json'});
const need=(v,e)=>{if(!v)throw Error(e);};
const paths=['release-info.json','index.html','levels.html',P.directory],sha256=/^[a-f0-9]{64}$/;
export function directoryDelta(oldDoc,newDoc){
 const keys=['schema_version','source','generated_at','count','rows'];
 const read=d=>{
  need(d&&Object.keys(d).sort().join('|')===keys.slice().sort().join('|')&&Array.isArray(d.rows)&&d.rows.length===d.count,'directory_shape');
  const map=new Map();
  for(const row of d.rows){
   need(Array.isArray(row)&&row.length===5&&row.every((x,i)=>typeof x==='string'||(i===4&&x===null))&&(/^[0-9]+$/.test(row[0])||row[0]==='C150029')&&!map.has(row[0]),'directory_row_identity');
   map.set(row[0],JSON.stringify(row));
  }
  return map;
 };
 const a=read(oldDoc),b=read(newDoc);
 need(oldDoc.schema_version===newDoc.schema_version&&oldDoc.source===newDoc.source,'directory_contract_changed');
 let added=0,removed=0,changed=0;
 for(const [id,row] of b){if(!a.has(id))added++;else if(a.get(id)!==row)changed++;}
 for(const id of a.keys())if(!b.has(id))removed++;
 return {oldCount:a.size,newCount:b.size,added,removed,changed,hasContentChange:added+removed+changed>0};
}
export function decideCurrentEvidence({publicReads,providerRounds,source,delta,artifactProof}={}){
 const blockers=[];
 if(!Array.isArray(publicReads)||publicReads.length!==2||!publicReads.every(o=>o?.http===200&&o.schema===1&&o.environment==='production'&&o.commit===P.production&&o.version===P.version&&o.blob===P.oldBlob&&paths.every(k=>sha256.test(o.hashes?.[k]||'')))||JSON.stringify(publicReads[0].hashes)!==JSON.stringify(publicReads[1].hashes))blockers.push('old_public_unverified');
 if(!Array.isArray(providerRounds)||providerRounds.length!==2||!providerRounds.every(r=>r?.main===P.restoredMain&&r.correctedBlob===P.oldBlob&&r.restorationVerified===true&&r.activeControllerCount===0&&r.pagesStatus===''&&r.terminalOwned===true)||JSON.stringify(providerRounds[0])!==JSON.stringify(providerRounds[1]))blockers.push('provider_unverified');
 if(source?.controller!==P.controller||source?.publisher!==P.publisher||source?.workflow!==P.workflow||source?.generatorWorkflow!==P.generatorWorkflow||source?.artifact!==P.artifact||source?.digest!==P.digest||source?.generatorRun!==P.generatorRun)blockers.push('source_unverified');
 if(delta?.oldCount!==6369||delta?.newCount!==6373||delta?.added!==4||delta?.removed!==0||delta?.changed!==0||delta?.hasContentChange!==true)blockers.push('directory_delta_unverified');
 if(artifactProof?.job_id!==P.job||artifactProof?.controller!==P.controller||String(artifactProof?.run_id)!==String(P.run)||artifactProof?.candidate!==P.production||artifactProof?.blob!==P.newBlob||artifactProof?.artifact_id!==P.artifact||artifactProof?.artifact_digest!==P.digest||!paths.every(k=>sha256.test(artifactProof?.hashes?.[k]||'')))blockers.push('archive_unverified');
 else if(publicReads?.[0]?.hashes?.[P.directory]===artifactProof.hashes[P.directory])blockers.push('directory_bytes_not_distinct');
 return Object.freeze({kind:'data_refresh_incident_review_only',job:P.job,run:P.run,blockers:Object.freeze(blockers),preserveNewDirectory:true,requiresSeparateApproval:true,mayMutate:false,mayRetry:false,mayPublish:false});
}
