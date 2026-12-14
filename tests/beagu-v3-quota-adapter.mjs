import assert from 'node:assert/strict';
import {createQuotaAdapter} from '../preview/beagu-v3/quota-adapter.mjs';
async function runTests(createQuotaAdapter,assert){
  const token='session_'+'a'.repeat(64),request={subject:token,units:1};
  let count=0,calls=[];
  const rpc=async (...args)=>{calls.push(args);return {data:true,error:null}};
  const adapter=createQuotaAdapter({rpc,reserveMicros:0});
  assert(await adapter(request)===true);count++;
  assert(JSON.stringify(calls[0].slice(0,2))===JSON.stringify(['beagu_v3_reserve_quota',{p_subject:token,p_reserve_micros:0}]));count++;
  assert(await adapter({subject:'anonymous_public',units:1})===true);count++;
  const paidCandidate=createQuotaAdapter({rpc,reserveMicros:1234});
  assert(await paidCandidate(request)===true&&calls.at(-1)[1].p_reserve_micros===1234);count++;
  const rejected=async fn=>{let failed=false;try{await fn()}catch{failed=true}assert(failed);count++};
  for(const reserveMicros of [undefined,-1,1.2,Infinity,1000001,'0'])await rejected(()=>createQuotaAdapter({rpc,reserveMicros}));
  await rejected(()=>createQuotaAdapter({reserveMicros:0}));
  const before=calls.length;
  for(const bad of [null,[],{}, {subject:token,units:2},{subject:token,units:1,cost:0},{subject:'raw-user-id',units:1},{subject:'a'.repeat(64),units:1},{subject:token.toUpperCase(),units:1},{subject:token,units:'1'}])await rejected(()=>adapter(bad));
  assert(calls.length===before);count++;
  const no=createQuotaAdapter({reserveMicros:0,rpc:async()=>({data:false,error:null})});
  assert(await no(request)===false);count++;
  for(const result of [undefined,null,{data:1,error:null},{data:'true',error:null},{data:[true],error:null},{data:null,error:null},{data:true},{data:true,error:{message:'private'}}])await rejected(()=>createQuotaAdapter({reserveMicros:0,rpc:async()=>result})(request));
  let retries=0;await rejected(()=>createQuotaAdapter({reserveMicros:0,rpc:async()=>{retries++;throw Error('private')}})(request));assert(retries===1);count++;
  await rejected(()=>adapter(request,{aborted:true}));assert(calls.length===before);count++;
  const signal={aborted:false};let observed;
  await rejected(()=>createQuotaAdapter({reserveMicros:0,rpc:async(_name,_args,s)=>{observed=s;signal.aborted=true;return {data:true,error:null}}})(request,signal));
  assert(observed===signal);count++;
  // Simulated atomic shared store, NOT a SQL or network load test.
  let global=0,spent=0;const per=new Map();
  const shared=async(_name,p)=>{const n=per.get(p.p_subject)||0;if(global>=60||n>=6||spent+p.p_reserve_micros>1000)return {data:false,error:null};global++;spent+=p.p_reserve_micros;per.set(p.p_subject,n+1);return {data:true,error:null}};
  const a=createQuotaAdapter({rpc:shared,reserveMicros:10}),b=createQuotaAdapter({rpc:shared,reserveMicros:10});
  const decisions=await Promise.all(Array.from({length:500},(_,i)=>(i%2?a:b)({subject:'session_'+(i%20).toString(16).padStart(64,'0'),units:1})));
  assert(decisions.filter(Boolean).length===60&&global===60&&spent===600&&Math.max(...per.values())<=6);count++;
  return count;
}
console.log('PASS '+await runTests(createQuotaAdapter,assert)+' quota cases; 500 synthetic requests, no DB/network');
