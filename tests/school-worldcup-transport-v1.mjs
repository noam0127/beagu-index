import { createSchoolWorldCupTransport } from "../js/school-worldcup-transport-v1.mjs";
import { parseWorldCupView } from "../js/school-worldcup-ui-v1.mjs";

async function runTransportTests(){
  let n=0;
  const ok=(v,label)=>{if(!v)throw Error("ASSERT "+label);n++};
  const eq=(a,b,label)=>ok(JSON.stringify(a)===JSON.stringify(b),label);
  async function reject(fn,code){try{await fn()}catch(e){ok(e.message===code,code+": "+e.message);return}throw Error("Expected "+code)}
  const a="a".repeat(64),b="b".repeat(64);
  let session={level:2,token:a,epoch:"e1"},calls=[],denied=0;
  const card=id=>({id,name:"합성 유형",culture:"합성 문화",work:null,life:null,strengthCodes:["teacher_autonomy","student_support_team"],concernCodes:["water_leaks","support_staff_work_shifting"],photoKey:"a".repeat(64),schoolIds:["PRIVATE"],rawAnswer:"PRIVATE"});
  const view={status:"playing",catalogStatus:"approved",catalogSize:64,gameId:"game-1",snapshotVersion:"v1",completedMatches:0,cards:[card("a"),card("b")],ownerKey:"PRIVATE"};
  const response=(status,body)=>({status,ok:status>=200&&status<300,json:async()=>body});
  let responder=()=>response(200,view);
  const t=createSchoolWorldCupTransport({getSession:()=>session,fetchImpl:async(url,opts)=>{calls.push({url,opts});return responder()},onAccessDenied:()=>{denied++}});
  for(const bad of [null,{level:1,token:a,epoch:"e1"},{level:2,token:"wrong",epoch:"e1"},{level:2,token:a,epoch:""}]){
    session=bad;await reject(()=>t.open(),"LEVEL2_REQUIRED");
  }
  eq(calls.length,0,"no unauthorized requests");
  session={level:2,token:a,epoch:"e1"};
  const first=await t.open();
  eq(calls.length,1,"one open request");eq(JSON.parse(calls[0].opts.body),{action:"school_worldcup_open"},"minimal open body");
  eq(calls[0].opts.headers["X-Beagu-Session"],a,"existing credential header");
  eq([calls[0].opts.method,calls[0].opts.cache,calls[0].opts.credentials,calls[0].opts.redirect,calls[0].opts.referrerPolicy],["POST","no-store","omit","error","no-referrer"],"transport privacy");
  ok(!calls[0].url.includes(a)&&!calls[0].opts.body.includes(a),"no token in URL/body");
  ok(!JSON.stringify(first).includes("PRIVATE"),"only projected data");
  eq(parseWorldCupView(first).completedMatches,0,"compatible with UI parser");
  eq(parseWorldCupView(first).cards[0].concernCodes,["water_leaks","support_staff_work_shifting"],"tradeoffs survive transport");eq(parseWorldCupView(first).cards[0].strengthCodes,["teacher_autonomy","student_support_team"],"role strength survives transport");
  eq(parseWorldCupView(first).cards[0].photoKey,"a".repeat(64),"photo survives transport");
  const pick={gameId:"game-1",snapshotVersion:"v1",expectedMatch:0,typeId:"a"};
  responder=()=>response(200,{...view,completedMatches:1});
  eq((await t.choose(pick)).completedMatches,1,"next response");
  eq(JSON.parse(calls.at(-1).opts.body),{action:"school_worldcup_choose",...pick},"minimal choice body");
  const sent=calls.length;
  for(const bad of [null,{...pick,schoolIds:[]},{...pick,expectedMatch:63},{...pick,typeId:"<bad>"}])await reject(()=>t.choose(bad),"INVALID_CHOICE_REQUEST");
  eq(calls.length,sent,"invalid choices not sent");
  for(const status of [401,403]){responder=()=>response(status,{});await reject(()=>t.open(),"LEVEL2_REQUIRED")}
  eq(denied,2,"authorization denial signalled");
  responder=()=>response(409,{});await reject(()=>t.choose(pick),"WORLD_CUP_RESUME_REQUIRED");
  responder=()=>response(503,{});await reject(()=>t.open(),"WORLD_CUP_UNAVAILABLE");
  responder=()=>{throw Error("network secret")};const before=calls.length;await reject(()=>t.choose(pick),"WORLD_CUP_CONNECTION_UNCERTAIN");eq(calls.length,before+1,"no auto retry");
  responder=()=>response(200,{status:"unavailable",schoolIds:["PRIVATE"]});eq(await t.open(),{status:"unavailable"},"unavailable without data");
  responder=()=>response(200,{...view,catalogStatus:"draft"});await reject(()=>t.open(),"INVALID_WORLD_CUP_VIEW");
  responder=()=>({status:200,ok:true,json:async()=>{throw Error("raw failure")}});await reject(()=>t.open(),"INVALID_WORLD_CUP_RESPONSE");
  responder=()=>response(200,{status:"complete",catalogStatus:"approved",catalogSize:64,gameId:"game-1",snapshotVersion:"v1",completedMatches:63,winner:card("a"),rewardStatus:"pending",awardedSchools:99});
  eq((await t.open()).awardedSchools,null,"unconfirmed payout not exposed");
  const deferred=()=>{let resolve;const p=new Promise(r=>{resolve=r});return {p,resolve}};
  let d=deferred();responder=()=>d.p;
  const old=t.open();session={level:2,token:b,epoch:"e2"};d.resolve(response(403,{}));
  await reject(()=>old,"STALE_WORLD_CUP_SESSION");eq(denied,2,"old response cannot revoke new session");
  d=deferred();responder=()=>d.p;const old2=t.open();session={level:2,token:b,epoch:"e3"};d.resolve(response(200,view));await reject(()=>old2,"STALE_WORLD_CUP_SESSION");
  d=deferred();let began=false;responder=()=>({status:200,ok:true,json:()=>{began=true;return d.p}});const old3=t.open();
  await Promise.resolve();await Promise.resolve();ok(began,"body pending");session=null;d.resolve(view);await reject(()=>old3,"STALE_WORLD_CUP_SESSION");
  return n;
}

console.log("School World Cup transport: "+await runTransportTests()+" assertions passed (mock HTTP)");
