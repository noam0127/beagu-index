import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBedubaseHost} from '../preview/beagu-v3/bedubase-host.mjs';
import {bedubaseExportProof} from '../preview/beagu-v3/bedubase-approved.mjs';
import {VERIFIED_LINKS} from '../preview/beagu-v3/education-reference-seed.mjs';
const now=Date.parse('2026-12-13T10:00:00Z'),origin='https://baeguindex.com',token='a'.repeat(64);
let n=0;
const check=(v,m)=>{assert.ok(v,m);n++};
const empty=()=>({revision:1,checkedAt:now,rows:[]});
const exported=empty(),proof=await bedubaseExportProof(exported,now);
const request={mode:1,queries:[{source:'bedubaseApproved',room:'02',year:2026,metric:'school_count'}]};
const guide={mode:0,queries:[{source:'guide',key:'guide'}]};
async function setup(recheck=5000){
 let head={revision:'1',digest:proof.digest,checkedAt:String(now)},identity='first',sessionLevel=1,quota=0,reads=0,probes=0,auths=0,watchQuota=true;
 const conn=new EventEmitter();
 conn.query=async sql=>{
  if(sql==='LISTEN bedubase_approval_changed')return;
  assert.match(sql,/^SELECT revision::text AS revision, digest, checked_at AS "checkedAt"/);
  probes++;return {rows:head?[{...head}]:[]};
 };
 const options={notificationClient:conn,origins:[origin],clock:()=>now,
  execute:async ({text,values})=>{
   assert.deepEqual(values,[]);
   if(text.includes('AS "approvedExport"')){reads++;return [{revision:'1',digest:proof.digest,approvedExport:exported}]}
   assert.match(text,/^SELECT revision::text AS revision, digest, checked_at AS "checkedAt"/);return head?[{...head}]:[];
  },
  checkSession:async()=>{auths++;return sessionLevel===0?null:{access_level:sessionLevel,expires_at:new Date(now+120000).toISOString(),identity_visitor_id:identity,identity_campaign:null}},
  digestToken:async()=> 'b'.repeat(64),readPublic:async()=>{throw Error('unexpected')},
  readReferences:async()=>({revision:1,history:VERIFIED_LINKS}),
  reserveQuota:async()=>true,reserveWatch:async()=>{quota++;return watchQuota},
  callSchoolApi:async()=>{throw Error('unexpected')},watchRecheckMs:recheck,watchLeaseMs:10000};
 const host=await createBedubaseHost(options);
 const search=(data=request,t=token)=>host.intelligence(new Request('https://example.invalid/intelligence',{method:'POST',headers:{origin,'content-type':'application/json',...(t===null?{}:{'x-beagu-session':t})},body:JSON.stringify(data)}));
 const open=(t=token)=>host.watch(new Request('https://example.invalid/watch',{method:'POST',headers:{origin,...(t===null?{}:{'x-beagu-session':t})}}));
 return {host,conn,options,search,open,change:()=>{head={...head,revision:'3'}},identity:()=>{identity='second'},revoke:()=>{sessionLevel=0},deny:()=>{watchQuota=false},stats:()=>({reads,probes,auths,quota})};
}
const decode=x=>new TextDecoder().decode(x);
async function next(reader){
 let timer;try{return await Promise.race([reader.read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('watch timeout')),1500)})])}finally{clearTimeout(timer)}
}
const a=await setup();
try{
 check(Object.isFrozen(a.host)&&Object.keys(a.host).sort().join()==='close,intelligence,watch','host exposes only bound routes and close');
 const start=await a.open();
 check(start.status===200&&start.headers.get('cache-control').includes('no-store'),'watch ready private');
 const reader=start.body.getReader();
 check(decode((await next(reader)).value)==='ready\n'&&a.stats().reads===0,'watch reads metadata only');
 check((await a.search()).status===200&&a.stats().reads===2,'search uses approved export and checks authority');
 a.change(); // deliberately NO notification; search probe must invalidate same watch.
 const blocked=await a.search();
 check(blocked.status===409&&(await blocked.json()).code==='reference_changed','silent revision change blocks search');
 check(decode((await next(reader)).value)==='changed\n'&&(await next(reader)).done,'same guard synchronously invalidates active watch');
 check((await a.search(guide,null)).status===200,'public guide survives change');
 const live=await a.open();const fresh=live.body.getReader();check(decode((await next(fresh)).value)==='ready\n','explicit new watch');
 a.host.close();check(decode((await next(fresh)).value)==='changed\n','close invalidates watch');
 check((await a.search()).status===409&&(await a.open()).status===503,'both approved routes stay closed');
 check((await a.search(guide,null)).status===200,'public guide survives close');
}finally{a.host.close()}
const b=await setup(10);
try{
 const live=await b.open();const reader=live.body.getReader();check(decode((await next(reader)).value)==='ready\n','session watch starts');
 b.identity();check(decode((await next(reader)).value)==='changed\n','same-level same-expiry identity change invalidates stream');
 const fresh=(await b.open()).body.getReader();await next(fresh);
 b.revoke();check(decode((await next(fresh)).value)==='changed\n','revocation invalidates stream');
 check((await b.search()).status===401&&(await b.open()).status===503,'revoked token not downgraded');
 b.deny();check((await b.open(null)).status===503,'watch quota independently enforced');
 check((await b.open('bad')).status===401,'malformed token blocked');
}finally{b.host.close()}
const c=await setup();c.host.close();
const bad=new EventEmitter();bad.query=async()=>{throw Error('unavailable')};
await assert.rejects(createBedubaseHost({...c.options,notificationClient:bad}),/approval guard unavailable/);n++;
await assert.rejects(createBedubaseHost({...c.options,reserveWatch:null}),/watch quota required/);n++;
console.log('PASS '+n+' shared approval host checks (synthetic primary and Fetch streams)');
