import {createWithdrawalJournal,validWithdrawalScopes} from '../preview/beagu-v3/withdrawal-journal.mjs';
import {createWithdrawalScopeIssuer} from '../preview/beagu-v3/withdrawal-scope.mjs';
import {createPreferenceSession,PREFERENCE_ENDPOINT} from '../preview/beagu-v3/preference-session.mjs';
let count=0;
function check(v,label){if(!v)throw Error(label);count++}
function reject(fn,label){let failed=false;try{fn()}catch{failed=true}check(failed,label)}
const A='1'.repeat(64),B='2'.repeat(64),C='3'.repeat(64),T='a'.repeat(64);
const m={receiptId:'1'.repeat(32),expectedRevision:4},n={receiptId:'2'.repeat(32),expectedRevision:5};
const items=new Map(),storage={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
const j=(scope,previousScopes=[])=>createWithdrawalJournal({storage,scope,previousScopes});
const key=s=>'beagu-v3:withdrawal:v1:'+s;
check(validWithdrawalScopes(A,[B])&&!validWithdrawalScopes(A,[A])&&!validWithdrawalScopes(A,[B,C])&&!validWithdrawalScopes(A,null)&&!validWithdrawalScopes(A,Array(1)),'bounded distinct scopes');
j(A).save(m,null);
check(j(B,[A]).load().receiptId===m.receiptId,'previous pending recovered');
check(j(C).load()===null,'unrelated account isolated');
j(B,[A]).save(n,m);
check(items.has(key(A))&&!items.has(key(B)),'no non-atomic migration');
reject(()=>j(B,[A]).clear(m),'stale proof denied');
j(B,[A]).clear(n);
check(items.size===0,'exact old marker cleared');
j(B,[A]).save(m,null);
check(items.has(key(B))&&!items.has(key(A)),'new write uses current key');
check(j(A,[B]).load().receiptId===m.receiptId,'rollback with overlap recovers');
j(A).save(n,null);
reject(()=>j(B,[A]).load(),'multiple pending markers fail closed');
reject(()=>j(B,[A]).save(n,m),'ambiguous save denied');
reject(()=>j(B,[A]).clear(m),'ambiguous clear denied');
check(items.size===2,'both markers preserved');
items.set(key(A),'{"bad":true}');
reject(()=>j(B,[A]).load(),'corrupt previous marker fails closed');
items.clear();
const now=1800000000000,row={access_level:2,identity_campaign:'2026',identity_visitor_id:'visitor-1',expires_at:new Date(now+60000).toISOString()};
const oldKey=new Uint8Array(32).fill(17),newKey=new Uint8Array(32).fill(23);
let next=[row,row];
const opts={enabled:true,secret:newKey,clock:()=>now,checkSession:async()=>next.shift()??null};
const invoke=async(issuer,rows=[row,row],token=T)=>{next=[...rows];return issuer(token)};
const old=await invoke(createWithdrawalScopeIssuer({...opts,secret:oldKey}));
const rotated=createWithdrawalScopeIssuer({...opts,previousSecret:oldKey});
const fresh=await invoke(rotated);
check(fresh.withdrawal_scope!==old.withdrawal_scope&&fresh.withdrawal_previous_scopes[0]===old.withdrawal_scope,'overlap includes old scope');
check(Object.keys(fresh).sort().join(',')==='expires_at,level,provisional,withdrawal_previous_scopes,withdrawal_scope','minimum rotation envelope');
check((await invoke(rotated,[row,row],'b'.repeat(64))).withdrawal_previous_scopes[0]===old.withdrawal_scope,'token renewal stable');
const other={...row,identity_visitor_id:'visitor-2'};
check((await invoke(rotated,[other,other])).withdrawal_previous_scopes[0]!==old.withdrawal_scope,'other account alias differs');
check(await invoke(rotated,[row,null])===null,'revocation blocks both scopes');
reject(()=>createWithdrawalScopeIssuer({...opts,previousSecret:newKey}),'duplicate key denied');
reject(()=>createWithdrawalScopeIssuer({...opts,previousSecret:new Uint8Array(31)}),'bad key denied');
const copy=new Uint8Array(oldKey),isolated=createWithdrawalScopeIssuer({...opts,previousSecret:copy});copy.fill(99);
check((await invoke(isolated)).withdrawal_previous_scopes[0]===old.withdrawal_scope,'previous key copied');
let lease=null,aliases=null,scope=null,answer=fresh;
const response=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
const client={endpoint:PREFERENCE_ENDPOINT,readToken:()=>T,clock:()=>now,onLease:(l,s,r,p)=>{lease=l;scope=r;aliases=p},verify:async()=>response(answer),fetcher:async()=>{throw Error('unexpected fetch')},withdrawalReceipts:true};
let s=createPreferenceSession(client);
try{check(!await s.revalidate()&&!lease,'legacy receipt client rejects rotation envelope')}finally{s.dispose()}
s=createPreferenceSession({...client,withdrawalRotation:true});
try{
 check(await s.revalidate()&&scope===fresh.withdrawal_scope&&aliases[0]===old.withdrawal_scope&&Object.isFrozen(aliases),'explicit rotation passes aliases');
 answer=old;check(!await s.revalidate()&&!lease,'missing alias denied in rotation mode');
 for(const bad of [[],null,[T],[fresh.withdrawal_scope],[A,B],['bad']]){
  answer={...fresh,withdrawal_previous_scopes:bad};
  check(!await s.revalidate()&&!lease,'invalid rotation aliases denied');
 }
 answer=fresh;check(await s.revalidate()&&lease,'valid recovery after bad response');
 j(old.withdrawal_scope).save(m,null);
 check(j(scope,aliases).load().receiptId===m.receiptId,'verified alias finds pending marker');
}finally{s.dispose()}
reject(()=>createPreferenceSession({...client,withdrawalReceipts:false,withdrawalRotation:true}),'rotation requires receipts');
console.log('PASS '+count+' withdrawal rotation checks');
