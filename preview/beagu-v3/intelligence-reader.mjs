// Unmounted deterministic reader. No provider, protected endpoint, database or external model.
// Public artifacts and opt-in protected API adapter; unavailable sources fail closed.
import {createIntelligenceGate} from './intelligence-gate.mjs';
import {routes,publicDirectory,lookupSchools} from './core.mjs';
import {researchCards} from './research.mjs';
import {DirectoryFreshnessError} from './directory-handoff.mjs';
import {readPublicJson} from './public-json.mjs';
import {withDeadline} from './chat-lifecycle.mjs';
import {createReferenceIndex} from './education-reference-ledger.mjs';
import {VERIFIED_LINKS} from './education-reference-seed.mjs';
import {validSchoolEvidenceQuery,schoolApiRequest,projectSchoolEvidence} from './school-evidence.mjs';
import {validAnnualQuery,readAnnualEvidence} from './school-annual-evidence.mjs';
import {validBedubaseQuery,createBedubaseSnapshot,createBedubaseRevisionGuard} from './bedubase-approved.mjs';
const ready=['guide','publicDirectory','publicResearch','researchDeep','educationReferences'];
const known=[...ready,'bedubaseApproved','publicIndex','schoolAnnual','schoolDetail2026','schoolBasicStats','schoolExtended','interestProfile','schoolTypes64','surveyAggregates','communityApproved'];
const years=[2023,2024,2025,2026,'change'];
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const fail=code=>({ok:false,code});
const queryText=q=>typeof q==='string'&&q.length<=80&&q.trim().length>0&&/^[가-힣A-Za-z0-9· .()-]+$/u.test(q);
function validQuery(q,schoolReady){
 if(!q||!known.includes(q.source))return false;
 if(q.source==='bedubaseApproved')return validBedubaseQuery(q);
 if(q.source==='schoolAnnual')return validAnnualQuery(q)||(!schoolReady&&exact(q,['source']));
 if(['schoolBasicStats','schoolExtended'].includes(q.source))return validSchoolEvidenceQuery(q)||(!schoolReady&&exact(q,['source']));
 if(q.source==='educationReferences')return exact(q,['source','topic'])&&['school-data','education-statistics','all'].includes(q.topic);
 if(q.source==='guide')return exact(q,['source','key'])&&typeof q.key==='string'&&Object.hasOwn(routes,q.key);
 if(q.source==='publicDirectory')return exact(q,['source','field','query'])&&['school','region'].includes(q.field)&&queryText(q.query);
 if(q.source==='publicResearch')return exact(q,['source','year'])&&years.includes(q.year);
 if(q.source==='researchDeep')return exact(q,['source','years'])&&Array.isArray(q.years)&&q.years.length>=2&&q.years.length<=4&&new Set(q.years).size===q.years.length&&q.years.every(y=>years.includes(y));
 // No reader exists for these sources yet. Do not accept arbitrary query data.
 return exact(q,['source']);
}
export function createPublicArtifactReader(fetcher){
 if(typeof fetcher!=='function')throw Error('invalid public fetcher');
 const base='https://baeguindex.com/preview/beagu-v3/index.html';
 return (kind,signal)=>readPublicJson(kind,(url,options)=>fetcher(new URL(url,base).href,options),signal);
}
export function createIntelligenceReader({authorize,verifyLevel3,readPublic,reserveQuota,referenceHistory=VERIFIED_LINKS,readReferences=null,readBedubase=null,checkBedubaseRevision=null,readLevelApi=null,clock=Date.now,deadlineMs=5000,maxConcurrent=8}={}){
 if(![authorize,readPublic,reserveQuota,clock].every(f=>typeof f==='function')||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>64)throw Error('invalid reader configuration');
 if(readLevelApi!==null&&typeof readLevelApi!=='function')throw Error('invalid school reader');
 if(readBedubase!==null&&typeof readBedubase!=='function')throw Error('invalid approved export reader');
 if(checkBedubaseRevision!==null&&(typeof checkBedubaseRevision!=='function'||readBedubase===null))throw Error('invalid approved revision authority');
 const gate=createIntelligenceGate({authorize,verifyLevel3,clock,availableSources:[...ready,...(readLevelApi===null?[]:['schoolBasicStats','schoolExtended','schoolAnnual']),...(readBedubase===null?[]:['bedubaseApproved'])]});
 if(readReferences!==null&&typeof readReferences!=='function')throw Error('invalid reference reader');
 // Static seed is only an isolated preview fallback. A mounted server must
 // supply a strongly consistent authoritative snapshot on every request.
 const references=readReferences===null?createReferenceIndex(referenceHistory):null;
 async function currentReferences(signal){
  const s=await readReferences(signal);
  if(!exact(s,['revision','history'])||!Number.isSafeInteger(s.revision)||s.revision<0||signal.aborted)throw Error('reference snapshot');
  return {revision:s.revision,history:JSON.stringify(s.history),index:createReferenceIndex(s.history)};
 }
 const bdGuard=createBedubaseRevisionGuard();
 let active=0;
 return async function handle(request,context,signal){
  if(signal?.aborted)return fail('cancelled');
  if(!exact(request,['mode','queries'])||!Number.isInteger(request.mode)||request.mode<0||request.mode>3||!Array.isArray(request.queries)||request.queries.length<1||request.queries.length>8||!request.queries.every(q=>validQuery(q,readLevelApi!==null)))return fail('unsupported');
  const mode=request.mode,queries=JSON.parse(JSON.stringify(request.queries));
  if(active>=maxConcurrent)return fail('busy');
  active++;let started=false;
  try{
   return await withDeadline(signal??new AbortController().signal,async inner=>{
    started=true;let lease;
    try{
     const begun=await gate.begin({mode,sources:queries.map(q=>q.source)},context,inner);
     if(!begun.ok)return begun;lease=begun.lease;
     const quota=await gate.reserve(lease,reserveQuota,inner);if(!quota.ok)return quota;
     const out=[];let research=null,referenceSnapshot=null,bedubaseSnapshot=null,bdToken=null;
     for(const q of queries){
      const before=await gate.recheck(lease,inner);if(!before.ok)return before;
      if(q.source==='guide'){
       const route=routes[q.key];out.push({source:'guide',title:route.title,href:route.href,scope:'existing_public_route'});
      }else if(q.source==='bedubaseApproved'){
       // One authoritative snapshot per request, including multi-query batches.
       // Never overwrite it with a newer snapshot after projecting an earlier result.
       if(bedubaseSnapshot===null){
        bedubaseSnapshot=createBedubaseSnapshot(await readBedubase(inner),clock());
        bdToken=await bdGuard.observe(bedubaseSnapshot,inner);
        if(!bdToken)return fail(inner.aborted?'cancelled':'reference_changed');
       }
       const after=await gate.recheck(lease,inner);if(!after.ok)return after;
       out.push(bedubaseSnapshot.find(q,Math.min(mode,2)));
      }else if(q.source==='educationReferences'){
       if(readReferences!==null&&referenceSnapshot===null){
        referenceSnapshot=await currentReferences(inner);
        const after=await gate.recheck(lease,inner);if(!after.ok)return after;
       }
       out.push({source:q.source,...(referenceSnapshot?.index??references).find(q.topic,mode)});
      }else if(q.source==='schoolAnnual'){
       // At most two schools, each history + 2026 profile; no shared protected cache.
       out.push(await readAnnualEvidence(q,async body=>{
        const before=await gate.recheck(lease,inner);if(!before.ok)throw Error('authorization changed');
        const value=await readLevelApi(context,body,inner);
        const after=await gate.recheck(lease,inner);if(!after.ok)throw Error('authorization changed');
        return value;
       }));
      }else if(q.source==='schoolBasicStats'||q.source==='schoolExtended'){
       const response=await readLevelApi(context,schoolApiRequest(q),inner);
       const after=await gate.recheck(lease,inner);if(!after.ok)return after;
       out.push(projectSchoolEvidence(q,response));
      }else if(q.source==='publicDirectory'){
       const d=await readPublic('directory',inner);
       const after=await gate.recheck(lease,inner);if(!after.ok)return after;
       const rows=publicDirectory(d),found=lookupSchools(rows,q.query,q.field);
       out.push({source:q.source,asOf:d.generated_at,provenance:'public.schools',directoryCount:rows.length,total:found.total,items:found.items,scope:'공개 학교 명부·교육지원청 기준. 조사 표본·추천 순위 아님.'});
      }else if(q.source==='publicResearch'||q.source==='researchDeep'){
       if(research===null)research=await readPublic('research',inner);
       const after=await gate.recheck(lease,inner);if(!after.ok)return after;
       const selected=q.source==='publicResearch'?[q.year]:q.years;
       out.push({source:q.source,provenance:'public_teacher_research_stories_v1',groups:selected.map(year=>({year,...researchCards(research,year)})),scope:'공개 연구 참조. 연도 간 동등성·인과·대표성을 새로 확정하지 않음.'});
      }else return fail('source_unavailable');
     }
     if(referenceSnapshot){
      const latest=await currentReferences(inner);
      // Fail closed on any revision or content change; no stale fallback.
      if(latest.revision!==referenceSnapshot.revision||latest.history!==referenceSnapshot.history)return fail('reference_changed');
     }
     if(bedubaseSnapshot){
      const latest=createBedubaseSnapshot(await readBedubase(inner),clock());
      const latestToken=await bdGuard.observe(latest,inner);
      if(!latestToken||latestToken!==bdToken||latest.revision!==bedubaseSnapshot.revision||latest.fingerprint!==bedubaseSnapshot.fingerprint)return fail(inner.aborted?'cancelled':'reference_changed');
     }
     const final=await gate.recheck(lease,inner);if(!final.ok)return final;
     if(bedubaseSnapshot&&checkBedubaseRevision!==null){
      // Compare with a durable, independently committed head; NEVER initialize
      // that head from a candidate read or accept a cached/replica comparison.
      const proof=bdGuard.proof(bdToken);
      if(!proof)return fail('reference_changed');
      const current=await checkBedubaseRevision(proof,inner);
      if(inner.aborted)return fail('cancelled');
      if(current!==true)return fail('reference_changed');
      const afterAuthority=await gate.recheck(lease,inner);if(!afterAuthority.ok)return afterAuthority;
     }
     if(bedubaseSnapshot&&!bdGuard.isCurrent(bdToken))return fail('reference_changed');
     return {ok:true,mode,depth:begun.plan.depth,results:out};
    }catch(e){return fail(inner.aborted?'cancelled':e instanceof DirectoryFreshnessError&&e.code==='stale'?'source_stale':'unavailable')}
    finally{if(lease)gate.finish(lease);active--}
   },deadlineMs);
  }catch(e){return fail(signal?.aborted?'cancelled':e?.message==='timeout'?'timeout':'unavailable')}
  finally{if(!started)active--}
 };
}
