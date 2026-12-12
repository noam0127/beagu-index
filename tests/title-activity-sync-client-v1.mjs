import {createTitleSyncClient} from '../docs/title-activity-preview/sync-client.mjs';
import {createTitleActivityService} from '../docs/title-activity-preview/server-adapter.mjs';
// Two synthetic devices use the real adapter and an in-memory RPC model.
// Real SQL behavior is tested independently by title-activity-server-assertions.sql.
export async function testSync(createTitleSyncClient,createTitleActivityService){
 let n=0;const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('sync '+JSON.stringify(a)+' expected '+JSON.stringify(b));n++;};
 const token1='a'.repeat(64),token2='b'.repeat(64),token3='c'.repeat(64),subject1='1'.repeat(64),subject2='2'.repeat(64),id1='12345678-1234-4234-8234-123456789abc',id2='12345678-1234-4234-8234-123456789abd',policy='title-sync-v1';
 let a={credential:token1,generation:1,verified:true},b={credential:token2,generation:1,verified:true};
 const identities=new Map([[token1,id1],[token2,id1],[token3,id2]]),rows=new Map(),calls=[],held=[];let seq=0,hold=false,failNext=false,malformed=false;
 const ep=()=> '12345678-1234-4234-8234-'+String(++seq).padStart(12,'0');
 const aggregate=r=>{if(!r)return {active:false,epoch:null,policy};if(!r.active)return {active:false,epoch:r.epoch,policy};const counts={school:0,office:0,province:0,national:0};for(const v of r.targets.values())counts[v.kind]++;return {active:true,epoch:r.epoch,policy,season:2026,lifetime:counts,current:{...counts},visitDays:r.visit?1:0,streak:r.visit?1:0};};
 const service=createTitleActivityService({enabled:true,secret:'d'.repeat(64),verifyIdentity:async t=>({opaqueIdentity:identities.get(t),privacyBoundaryVerified:identities.has(t)}),deriveSubject:async id=>id===id1?subject1:subject2,rpc:async(name,x)=>{
  const subject=x.p_subject;let r=rows.get(subject);calls.push([name,subject,x]);
  if(name==='beagu_title_activity_state_v1')return {data:aggregate(r)};
  if(name==='beagu_title_activity_consent_v1'){
   if((r?.epoch??null)!==x.p_expected_epoch)return {data:{error:'STALE_CONSENT'}};
   if(!r&&!x.p_active)return {data:aggregate(null)};
   if(!r||r.active!==x.p_active){r={epoch:ep(),active:x.p_active,targets:new Map(),visit:false};rows.set(subject,r);}
   return {data:aggregate(r)};
  }
  if(!r?.active)return {data:{error:'CONSENT_REQUIRED'}};
  if(r.epoch!==x.p_epoch)return {data:{error:'STALE_CONSENT'}};
  for(const t of x.p_targets)r.targets.set(t.kind+':'+t.target,t);
  if(x.p_visit)r.visit=true;
  return {data:aggregate(r)};
 }});
 const transport=async (t,body)=>{
  if(failNext){failNext=false;throw Error('network failure');}
  const result=await service(t,body);
  if(malformed){malformed=false;return {...result,body:{...result.body,subject:subject1}};}
  if(hold&&body.action==='sync'){hold=false;return new Promise(resolve=>held.push(()=>resolve(result)));}
  return result;
 };
 const make=reader=>createTitleSyncClient({enabled:true,readSession:reader,transport});
 const A=make(()=>a),B=make(()=>b),off=createTitleSyncClient({readSession:()=>{throw Error('must not read');},transport});
 eq((await off.refresh()).error,'TITLE_SYNC_DISABLED');eq(calls.length,0);
 eq((await A.sync([{kind:'school',target:'A123456'}],true)).error,'CONSENT_REQUIRED');eq(calls.length,0);
 eq((await A.refresh()).state.active,false);eq((await A.consent(true,'old')).error,'INVALID_CONSENT');
 eq((await A.consent(true,policy)).state.active,true);
 const school={kind:'school',target:'A123456'},office={kind:'office',target:'부산\u001f동래교육지원청'};
 eq((await A.sync([school,school],true)).state.lifetime.school,1);eq(calls.at(-1)[2].p_targets.length,1);
 eq((await B.refresh()).state.lifetime.school,1);eq((await B.sync([office],true)).state.lifetime.office,1);eq((await A.refresh()).state.lifetime.office,1);
 const snapshot=A.snapshot();snapshot.lifetime.school=999;eq(A.snapshot().lifetime.school,1);
 for(const bad of [{kind:'like',target:'A123456'},{...school,day:'2026-10-01'},{kind:'school',target:'bad'},{kind:'office',target:'부산\u001fbad'},{kind:'province',target:'부산\u001fwrong'}])eq((await A.sync([bad])).error,'INVALID_TARGET');
 const before=calls.length;eq((await A.sync(Array(65).fill(school))).error,'INVALID_TARGET');eq(calls.length,before);
 // A delayed successful upload must not reappear after explicit revoke.
 hold=true;const delayed=A.sync([{kind:'school',target:'A123457'}]);for(let i=0;i<40&&!held.length;i++)await Promise.resolve();eq(held.length,1);
 eq((await A.sync([school])).error,'BUSY');
 const revoked=await A.consent(false,policy);eq(revoked.state.active,false);eq(A.snapshot().active,false);
 held.shift()();eq((await delayed).error,'STALE_SESSION');eq(A.snapshot().active,false);
 eq((await B.sync([school])).error,'CONSENT_REQUIRED');eq(B.snapshot(),null);
 eq((await B.refresh()).state.active,false);eq((await B.consent(true,policy)).state.lifetime.school,0);
 eq((await A.sync([school])).error,'CONSENT_REQUIRED');eq((await A.refresh()).state.active,true);
 // Logout or account switch invalidates cached aggregate before returning and rejects late response.
 hold=true;const old=A.sync([school]);for(let i=0;i<40&&!held.length;i++)await Promise.resolve();eq(held.length,1);a={credential:token3,generation:2,verified:true};eq(A.snapshot(),null);
 held.shift()();eq((await old).error,'STALE_SESSION');eq((await A.refresh()).state.active,false);eq((await A.consent(true,policy)).state.lifetime.school,0);
 failNext=true;eq((await A.sync([school])).error,'SYNC_UNAVAILABLE');eq(A.snapshot(),null);eq((await A.sync([school])).error,'CONSENT_REQUIRED');
 eq((await A.refresh()).state.active,true);malformed=true;eq((await A.refresh()).error,'SYNC_UNAVAILABLE');eq(A.snapshot(),null);
 a=null;eq((await A.refresh()).error,'IDENTITY_REQUIRED');eq(A.snapshot(),null);
 eq((await B.refresh()).state.lifetime.school,1);B.invalidate();eq(B.snapshot(),null);
 return n;
}
console.log('PASS title sync preview:',await testSync(createTitleSyncClient,createTitleActivityService));
