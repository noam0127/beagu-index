import assert from 'node:assert/strict';
import {createTitleActivityService,parseTitleAction,deriveTitleSubject} from '../supabase/functions/_shared/title-activity-v1.mjs';
export async function testAdapter({createTitleActivityService,parseTitleAction,deriveTitleSubject},cryptoTest=false){
 let n=0;const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('mismatch: '+JSON.stringify(a)+' expected '+JSON.stringify(b));n++;};
 const token='a'.repeat(64),secret='b'.repeat(64),subject='c'.repeat(64),id='12345678-1234-4234-8234-123456789abc',epoch='12345678-1234-4234-8234-123456789abd';
 let calls=[],verifyCalls=0,reply={data:{active:false,epoch:null,policy:'title-sync-v1'}},verified=true;
 const config={verifyIdentity:async()=>{verifyCalls++;return {opaqueIdentity:id,privacyBoundaryVerified:verified};},secret,deriveSubject:async(i,s)=>{eq(i,id);eq(s,secret);return subject;},rpc:async(name,args)=>{calls.push([name,args]);return reply;}};
 eq((await createTitleActivityService(config)(token,{action:'state'})).body.error,'TITLE_SYNC_DISABLED');eq(verifyCalls,0);eq(calls.length,0);
 const run=createTitleActivityService({...config,enabled:true});
 eq((await run(token,{action:'state',subject})).body.error,'INVALID_REQUEST');eq((await run('invalid',{action:'state'})).status,403);
 verified=false;eq((await run(token,{action:'state'})).status,403);eq(calls.length,0);verified=true;
 eq(await run(token,{action:'state'}),{status:200,body:reply.data});eq(calls.at(-1),['beagu_title_activity_state_v1',{p_subject:subject}]);
 eq(parseTitleAction({action:'sync',epoch,targets:[{kind:'like',target:'school:A123456'}],visit:true}),null);
 eq(parseTitleAction({action:'sync',epoch,targets:[{kind:'school',target:'A123456',day:'2026-10-01'}],visit:true}),null);
 eq(parseTitleAction({action:'sync',epoch,targets:Array.from({length:65},()=>({kind:'school',target:'A123456'})),visit:true}),null);
 eq((await run(token,{action:'consent',expectedEpoch:null,active:true,policy:'old'})).status,400);
 reply={data:{active:true,epoch,policy:'title-sync-v1',season:2026,lifetime:{school:2,office:1,province:0,national:1},current:{school:1,office:1,province:0,national:1},visitDays:2,streak:2}};
 eq(await run(token,{action:'consent',expectedEpoch:null,active:true,policy:'title-sync-v1'}),{status:200,body:reply.data});
 eq(calls.at(-1),['beagu_title_activity_consent_v1',{p_subject:subject,p_expected_epoch:null,p_active:true,p_policy:'title-sync-v1'}]);
 eq((await run(token,{action:'sync',epoch,targets:[{kind:'school',target:'A123456'}],visit:true})).status,200);
 eq(calls.at(-1),['beagu_title_activity_sync_v1',{p_subject:subject,p_epoch:epoch,p_targets:[{kind:'school',target:'A123456'}],p_visit:true}]);
 reply={data:{...reply.data,subject}};eq((await run(token,{action:'state'})).status,503);
 reply={data:{error:'STALE_CONSENT'}};eq((await run(token,{action:'state'})).status,409);
 reply={data:{error:'CONSENT_REQUIRED'}};eq((await run(token,{action:'state'})).status,403);
 reply={error:{message:'database secret'}};eq((await run(token,{action:'state'})).body.error,'TITLE_SYNC_UNAVAILABLE');
 if(cryptoTest){const a=await deriveTitleSubject(id,secret),b=await deriveTitleSubject(id,secret),c=await deriveTitleSubject(id,'d'.repeat(64));eq(a,b);eq(/^[a-f0-9]{64}$/.test(a),true);eq(a!==c,true);await assert.rejects(()=>deriveTitleSubject(id,'invalid'));n++;}
 return n;
}
console.log('PASS title activity service:',await testAdapter({createTitleActivityService,parseTitleAction,deriveTitleSubject},true));
