import {createPreferenceSession,PREFERENCE_ENDPOINT} from '../preview/beagu-v3/preference-session.mjs';
let count=0;const check=(v,l)=>{if(!v)throw Error(l);count++};
const A='a'.repeat(64),S='1'.repeat(64),id='2'.repeat(32),now=1700000000000;
let token=A,scope=undefined,lease=null,seenScope=null,requests=[],reply={ok:true,receipt:{status:'committed',revision:4}};
const response=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
const options={endpoint:PREFERENCE_ENDPOINT,readToken:()=>token,clock:()=>now,onLease:(l,s,rs)=>{lease=l;seenScope=rs},verify:async()=>response({level:2,provisional:false,expires_at:new Date(now+60000).toISOString(),withdrawal_scope:scope}),fetcher:async(url,o)=>{requests.push(JSON.parse(o.body));return response(reply)}};
const sig=()=>new AbortController().signal;
const query={action:'withdrawalReceipt',receiptId:id},write={action:'withdrawWithReceipt',receiptId:id,expectedRevision:3};
let session=createPreferenceSession(options);
try{
 check(await session.revalidate()&&seenScope===null,'legacy verifier still works');
 check(!(await session.request(query,lease,sig())).ok&&requests.length===0,'legacy receipt disabled');
}finally{session.dispose()}
session=createPreferenceSession({...options,withdrawalReceipts:true});
try{
 check(!await session.revalidate()&&!lease,'missing scope denied');
 scope=A;check(!await session.revalidate()&&!lease,'raw token scope denied');
 scope='not-a-scope';check(!await session.revalidate()&&!lease,'invalid scope denied');
 scope=S;check(await session.revalidate()&&seenScope===S,'trusted scope passed to bridge');
 check((await session.request(write,lease,sig())).receipt.revision===4,'validated write receipt');
 reply={ok:true,receipt:{status:'committed',revision:9}};check(!(await session.request(write,lease,sig())).ok,'wrong revision denied');
 reply={ok:true,receipt:{status:'unknown'}};check((await session.request(query,lease,sig())).receipt.status==='unknown','unknown lookup');
 reply={ok:true,receipt:{status:'committed',revision:4,identity:'private'}};check(!(await session.request(query,lease,sig())).ok,'private extra denied');
 const n=requests.length;check(!(await session.request({...query,scope:S},lease,sig())).ok&&requests.length===n,'scope never in request');
 token='b'.repeat(64);check(!(await session.request(query,lease,sig())).ok&&!lease,'changed token denied');
 check(requests.every(c=>Object.keys(c).every(k=>['action','receiptId','expectedRevision'].includes(k))),'fixed receipt fields');
 console.log('PASS '+count+' receipt session checks');
}finally{session.dispose()}
