import {createTitleMemberController} from '../docs/title-activity-preview/member-activity.mjs';
import {createTitleSyncClient} from '../docs/title-activity-preview/sync-client.mjs';
export async function testMember(createTitleMemberController,createTitleSyncClient){
 let n=0;const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('member '+JSON.stringify(a)+' expected '+JSON.stringify(b));n++;};
 const token='a'.repeat(64),tokenB='b'.repeat(64),policy='title-sync-v1',ep='12345678-1234-4234-8234-123456789abc';
 let session=null,active=false,accept=false,fail=false,delay=false,held=[],calls=[];
 const aggregate=()=>active?{active:true,epoch:ep,policy,season:2026,lifetime:{school:15,office:2,province:1,national:1},current:{school:5,office:1,province:1,national:1},visitDays:7,streak:3}:{active:false,epoch:ep,policy};
 const transport=async (t,b)=>{calls.push([t,b]);if(fail){fail=false;return {status:503,body:{error:'secret-not-for-ui'}};}if(b.action==='consent')active=b.active;const body=aggregate();if(delay){delay=false;return new Promise(resolve=>held.push(()=>resolve({status:200,body})));}return {status:200,body};};
 const c=createTitleSyncClient({enabled:true,readSession:()=>session,transport});
 const m=createTitleMemberController({client:c,readEligible:()=>!!session,confirmWithdrawal:()=>accept});
 const states=[];const un=m.subscribe(s=>states.push(s));
 eq(m.snapshot().phase,'hidden');eq(await m.refresh(),false);eq(calls.length,0);
 session={credential:token,generation:1,verified:true};eq(await m.refresh(),true);eq(m.snapshot().phase,'inactive');
 eq(await m.save(),false);eq(calls.length,1);m.agree(true);eq(m.snapshot().checked,true);eq(await m.save(),true);eq(calls.at(-1)[1],{action:'consent',expectedEpoch:ep,active:true,policy});
 eq(m.snapshot().metrics.lifetime.school,15);eq(m.snapshot().metrics.current.school,5);eq(Object.keys(m.snapshot()).sort(),['checked','message','metrics','phase']);eq(JSON.stringify(m.snapshot()).includes(ep),false);
 eq(await m.withdraw(),false);eq(m.snapshot().phase,'active');accept=true;delay=true;const revoke=m.withdraw();eq(m.snapshot().phase,'withdrawing');eq(m.snapshot().metrics,null);for(let i=0;i<20&&!held.length;i++)await Promise.resolve();eq(held.length,1);held.shift()();eq(await revoke,true);eq(m.snapshot().phase,'inactive');eq(m.snapshot().checked,false);
 m.agree(true);eq(await m.save(),true);delay=true;const old=m.refresh();for(let i=0;i<20&&!held.length;i++)await Promise.resolve();session={credential:tokenB,generation:2,verified:true};m.invalidate();eq(m.snapshot().metrics,null);eq(m.snapshot().phase,'hidden');held.shift()();eq(await old,false);eq(m.snapshot().phase,'hidden');
 active=false;eq(await m.refresh(),true);eq(m.snapshot().phase,'inactive');fail=true;eq(await m.refresh(),false);eq(m.snapshot().phase,'error');eq(m.snapshot().message.includes('secret-not-for-ui'),false);
 session=null;m.invalidate();eq(m.snapshot().phase,'hidden');eq(m.snapshot().metrics,null);eq(states.some(x=>x.phase==='withdrawing'&&x.metrics!==null),false);un();return n;
}
console.log('PASS title member controller:',await testMember(createTitleMemberController,createTitleSyncClient));
