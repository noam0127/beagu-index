// Run with Node 22+: node tests/beagu-v3-withdrawal-http.mjs
import {createPreferenceContract} from '../preview/beagu-v3/preference-contract.mjs';
import {createPreferenceTransport} from '../preview/beagu-v3/preference-transport.mjs';
import {transitionWithWithdrawalReceipt} from '../preview/beagu-v3/withdrawal-receipt.mjs';
const origin='https://example.test',url=origin+'/preferences',A='a'.repeat(64),B='b'.repeat(64),C='c'.repeat(64),D='d'.repeat(64),id='1'.repeat(32),id2='2'.repeat(32);
const expiry=new Date(Date.now()+600000).toISOString(),sessions=new Map([[A,'alice'],[B,'alice'],[C,'bob']]),rows=new Map();
let calls=0,reads=0,override=null,revokeAfter=false,count=0;
const check=(ok,msg)=>{if(!ok)throw Error(msg);count++};
const auth=async t=>{reads++;return sessions.has(t)?{access_level:2,identity_campaign:'2026',identity_visitor_id:sessions.get(t),expires_at:expiry}:null};
const secret=new Uint8Array(32).fill(7);
const executeAuthorized=async ({principal,sessionDigest,expiresAt,command})=>{
 calls++;
 if(!/^[0-9a-f]{64}$/.test(principal)||! /^[0-9a-f]{64}$/.test(sessionDigest)||expiresAt!==Date.parse(expiry))throw Error('bad context');
 // Synthetic atomic storage; actual DB must check the session/identity inside this transaction.
 if(override)return override;
 const out=transitionWithWithdrawalReceipt(rows.get(principal)??null,command);
 if(out.nextRow)rows.set(principal,out.nextRow);
 if(revokeAfter)sessions.delete(B);
 return out.result;
};
const build=(server=true,http=true)=>createPreferenceTransport({handle:createPreferenceContract({checkSession:auth,executeAuthorized,secret,withdrawalReceipts:server}),origins:[origin],withdrawalReceipts:http});
const run=build();
const bad=code=>({ok:false,code}),committed=revision=>({ok:true,receipt:{status:'committed',revision}}),unknown={ok:true,receipt:{status:'unknown'}};
const receipt=(receiptId=id)=>({action:'withdrawalReceipt',receiptId});
const withdraw=(expectedRevision,receiptId=id)=>({action:'withdrawWithReceipt',expectedRevision,receiptId});
const state=(enabled,revision,selected=[])=>({ok:true,state:{enabled,revision,selected}});
async function send(command,token=A,status=200,expected,handler=run){
 const response=await handler(new Request(url,{method:'POST',headers:{origin,'content-type':'application/json','x-beagu-session':token},body:JSON.stringify(command)}));
 const data=await response.json();
 check(response.status===status&&JSON.stringify(data)===JSON.stringify(expected)&&response.headers.get('cache-control')==='private, no-store, max-age=0','wrong response '+JSON.stringify({command,status:response.status,data}));
 return data;
}
await send(receipt(),A,400,bad('unsupported'),build(true,false));
await send(receipt(),A,400,bad('unsupported'),build(false,true));
check(calls===0&&reads===0,'default off before auth');
await send(receipt(),D,401,bad('unauthorized'));
await send({...receipt(),subject:'alice'},A,400,bad('unsupported'));
await send(receipt('INVALID'),A,400,bad('unsupported'));
await send(withdraw(Number.MAX_SAFE_INTEGER),A,400,bad('unsupported'));
await send({action:'get'},A,200,state(false,0));
await send({action:'enable',expectedRevision:0},A,200,state(true,1));
await send({action:'setTopics',expectedRevision:1,selected:['culture']},A,200,state(true,2,['culture']));
await send(withdraw(1),A,409,bad('conflict'));
await send(receipt(),A,200,unknown);
await send(withdraw(2),A,200,committed(3));
await send({action:'get'},A,200,state(false,3));
await send(receipt(),C,200,unknown);
await send(receipt(),B,200,committed(3)); // token rotated, same stable principal
await send(withdraw(2),B,200,committed(3)); // idempotent response
await send(withdraw(3),B,409,bad('conflict')); // same ID, different revision
await send({action:'enable',expectedRevision:3},B,200,state(true,4));
await send(withdraw(2),B,200,committed(3));
await send({action:'get'},B,200,state(true,4)); // historical receipt cannot erase newer consent
await send(withdraw(4,id2),B,200,committed(5));
await send(receipt(),B,200,unknown);
await send(receipt(id2),B,200,committed(5));
override={ok:true,receipt:{status:'committed',revision:5,principal:'private'}};
await send(receipt(id2),B,503,bad('unavailable'));
override=committed(99);await send(withdraw(5),B,503,bad('unavailable'));
override=unknown;await send(withdraw(5),B,503,bad('unavailable'));
override=state(false,6);await send(receipt(id2),B,503,bad('unavailable'));
override=null;
const fake=result=>createPreferenceTransport({handle:async()=>result,origins:[origin],withdrawalReceipts:true});
await send(receipt(),B,503,bad('unavailable'),fake({ok:true,receipt:{status:'unknown'},token:B}));
await send(withdraw(5),B,503,bad('unavailable'),fake(committed(99)));
await send(receipt(),B,503,bad('unavailable'),fake(state(false,5)));
revokeAfter=true;await send(receipt(id2),B,403,bad('authorization_changed'));revokeAfter=false;
await send(receipt(id2),B,401,bad('unauthorized'));
await send(receipt(id2),A,200,committed(5));
check(rows.size===1,'receipt read did not create another principal row');
console.log('PASS '+count+' withdrawal HTTP checks');
