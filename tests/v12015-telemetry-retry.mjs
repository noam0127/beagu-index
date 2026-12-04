import {readFileSync} from 'node:fs';
async function exercise(source){
 const results=[];
 for(const scenario of [{name:"success",seq:[200],expected:1,ok:true},{name:"503 recovery",seq:[503,200],expected:2,ok:true},{name:"503 bounded",seq:[503,503,503],expected:3,ok:null},{name:"429 stop",seq:[429,200],expected:1,ok:null},{name:"403 stop",seq:[403,200],expected:1,ok:null},{name:"400 stop",seq:[400,200],expected:1,ok:null},{name:"transport recovery",seq:[0,200],expected:2,ok:true},{name:"guide no retry",seq:[503,200],expected:1,ok:null,guide:true}]){
  let calls=[],delays=[],counter=0;
  const window={setTimeout(){},setInterval(){},addEventListener(){}};window.self=window;window.top=window;
  const document={visibilityState:'visible',addEventListener(){},querySelector(){return null}};
  const store={getItem:()=>null,setItem(){},removeItem(){}};
  const crypto={randomUUID:()=> (++counter===1?'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')};
  const client={auth:{getSession:async()=>({data:{session:null},error:null})},functions:{invoke:async(name,opts)=>{calls.push(opts.body);const status=scenario.seq[calls.length-1];return status===200?{data:{today:1,month:2,total:3},error:null}:{data:null,error:status===0?Error('transport'):{context:{status}}}}}};
  const setTimeout=(fn,ms)=>{if(ms!==8000){delays.push(ms);Promise.resolve().then(fn)}return 1};
  const clearTimeout=()=>{};
  const MathStub=Object.create(Math);MathStub.random=()=>0.5;
  new Function('window','document','localStorage','sessionStorage','crypto','location','supabaseClient','AbortController','setTimeout','clearTimeout','Math',source)(window,document,store,store,crypto,{pathname:scenario.guide?'/about.html':'/'},client,class{signal={};abort(){}},setTimeout,clearTimeout,MathStub);
  const result=await window.beaguVisitReady;
  if(result!==scenario.ok||calls.length!==scenario.expected||calls.some(c=>c.event!==calls[0].event)||delays.some((d,i)=>d!==[4500,13500][i]))throw Error('failed '+scenario.name+' '+JSON.stringify({result,calls,delays}));
  results.push(scenario.name);
 }
 return results;
}
console.log('PASS isolated telemetry retries',await exercise(readFileSync('js/visit-stats.js','utf8')));
