import { createWorldCupRandom, createWorldCupActionHandler } from "../supabase/functions/_shared/school-worldcup-action-v1.mjs";
import { createSchoolWorldCupService } from "../lib/school-worldcup-service-v1.mjs";

async function runActionTests(){
  let n=0;
  const ok=(v,l)=>{if(!v)throw Error("ASSERT "+l);n++};
  const eq=(a,b,l)=>ok(JSON.stringify(a)===JSON.stringify(b),l);
  const reject=(fn,code)=>{try{fn()}catch(e){ok(e.message===code,code);return}throw Error("Expected "+code)};
  const token="a".repeat(64),hash="b".repeat(64),other="c".repeat(64),otherHash="d".repeat(64);
  const session={access_level:2,expires_at:"2099-01-01T00:00:00Z",identity_visitor_id:"PRIVATE"};
  const body={action:"school_worldcup_open"};
  const req=(b=body,s=session,t=token)=>({body:b,verifiedSession:s,sessionToken:t});
  const card=id=>({id,name:"합성 유형",culture:"합성 문화",work:null,life:null,strengthCodes:["teacher_autonomy","admin_office_cooperation"],concernCodes:["water_leaks","admin_office_work_shifting"],photoKey:"a".repeat(64),schoolIds:["PRIVATE"],rawAnswer:"PRIVATE"});
  const v={status:"playing",catalogStatus:"approved",catalogSize:64,gameId:"game-1",snapshotVersion:"v1",completedMatches:0,cards:[card("a"),card("b")],ownerKey:"PRIVATE"};
  let enabled=false,calls=[],hashes=[],answer=v,throwCode=null;
  const service={open:async d=>{calls.push(["open",d]);if(throwCode)throw Error(throwCode);return answer},choose:async(d,p)=>{calls.push(["choose",d,p]);if(throwCode)throw Error(throwCode);return answer}};
  const h=createWorldCupActionHandler({enabled:()=>enabled,service,hashSession:async s=>{hashes.push(s);return hash}});
  eq(await h.handle(req({action:"verify"})),null,"other action untouched");
  eq((await h.handle(req())).status,503,"disabled");eq(calls.length,0,"disabled no operation");eq(hashes.length,0,"disabled no hash");
  enabled=true;
  eq((await h.handle(req(body,null))).status,401,"no verified session");eq((await h.handle(req(body,session,"bad"))).status,401,"bad token");
  for(const level of [0,1,3,null,true,"02"])eq((await h.handle(req(body,{...session,access_level:level}))).status,403,"not exact level2");
  for(const expires_at of ["bad","2000-01-01T00:00:00Z"])eq((await h.handle(req(body,{...session,expires_at}))).status,401,"expired");
  eq((await h.handle(req({...body,ownerKey:"bad"}))).status,400,"no client identity");eq(calls.length,0,"no invalid transaction");eq(hashes.length,0,"no invalid hashing");
  const r=await h.handle(req());eq(r.status,200,"authorized");eq(calls[0],["open",hash],"digest only");ok(!JSON.stringify(r).includes("PRIVATE"),"projection");eq(r.body.cards.map(c=>c.id),["a","b"],"cards");
  eq(r.body.cards[0].concernCodes,["water_leaks","admin_office_work_shifting"],"tradeoff projection");eq(r.body.cards[0].strengthCodes,["teacher_autonomy","admin_office_cooperation"],"role strength projection");
  eq(r.body.cards[0].photoKey,"a".repeat(64),"approved photo projection");
  answer={...v,cards:[{...card("a"),photoKey:"https://example.invalid/img"},card("b")]};eq((await h.handle(req())).status,503,"remote photo rejected");answer=v;
  answer={...v,cards:[{...card("a"),concernCodes:["PRIVATE"]},card("b")]};eq((await h.handle(req())).status,503,"unapproved code rejected");answer=v;
  eq((await h.handle(req(body,{...session,access_level:"2"}))).status,200,"numeric string");
  const p={action:"school_worldcup_choose",gameId:"game-1",snapshotVersion:"v1",expectedMatch:0,typeId:"a"};
  answer={...v,completedMatches:1};eq((await h.handle(req(p))).status,200,"valid choice");const {action,...pick}=p;eq(calls.at(-1),["choose",hash,pick],"strict choice");
  const before=calls.length;
  for(const bad of [{...p,expectedMatch:63},{...p,typeId:"<bad>"},{...p,schoolIds:["PRIVATE"]},{...p,expectedMatch:"0"}])eq((await h.handle(req(bad))).status,400,"tampered choice");
  eq(calls.length,before,"no tampered transaction");
  for(const [code,status] of [["AUTH_REQUIRED",401],["LEVEL2_REQUIRED",403],["GAME_NOT_FOUND",409],["STALE_MATCH",409],["SNAPSHOT_MISMATCH",409],["INVALID_MATCH_CHOICE",400],["internal PRIVATE",503]]){
    throwCode=code;const a=await h.handle(req(p));eq(a.status,status,"mapped error");ok(!JSON.stringify(a).includes("PRIVATE"),"sanitized");
  }
  throwCode=null;answer={status:"unavailable",schoolIds:["PRIVATE"]};eq(await h.handle(req()),{status:200,body:{status:"unavailable"}},"closed catalog");
  answer={...v,catalogStatus:"draft"};eq((await h.handle(req())).status,503,"no draft");
  answer={...v,cards:[card("a"),card("a")]};eq((await h.handle(req())).status,503,"duplicate card");
  answer={...v,status:"complete",completedMatches:63,winner:card("a"),rewardStatus:"pending",awardedSchools:3};eq((await h.handle(req())).status,503,"no uncommitted reward");
  answer={...answer,rewardStatus:"awarded"};const won=await h.handle(req());eq(won.body.awardedSchools,3,"confirmed award");ok(!("cards" in won.body)&&!JSON.stringify(won).includes("PRIVATE"),"winner projection");
  const badHash=createWorldCupActionHandler({enabled:()=>true,service,hashSession:async t=>t});eq((await badHash.handle(req())).status,503,"no raw token");
  const broken=createWorldCupActionHandler({enabled:()=>{throw Error("PRIVATE")},service,hashSession:async()=>hash});eq((await broken.handle(req())).status,503,"configuration fail closed");
  let seq=[0xffffffff,7,0],reads=0;
  const random=createWorldCupRandom({getRandomValues(arr){reads++;if(arr instanceof Uint8Array)arr.fill(0xab);else arr[0]=seq.shift()??0;return arr}});
  eq(random.randomInt(3),1,"reject biased sample");eq(reads,2,"rejection count");eq(random.randomInt(64),0,"64 bound");eq(random.newGameId(),"wc-"+"ab".repeat(16),"128-bit ID");
  reject(()=>random.randomInt(0),"INVALID_RANDOM_BOUND");reject(()=>random.randomInt(65),"INVALID_RANDOM_BOUND");reject(()=>createWorldCupRandom(null),"SECURE_RANDOM_UNAVAILABLE");
  const stuck=createWorldCupRandom({getRandomValues(a){a.fill(0xffffffff);return a}});reject(()=>stuck.randomInt(3),"SECURE_RANDOM_UNAVAILABLE");
  const catalog={status:"approved",version:"mock-v1",types:Array.from({length:64},(_,i)=>({id:"t"+i,name:"합성 "+i,culture:"합성",schoolIds:["S"+String(i+1).padStart(6,"0")]}))};
  let game=null,authorized=true,events=0,awarded=[];
  const store={async withAuthorizedTransaction(d,fn){
    if(d!==hash||!authorized)throw Error("AUTH_REQUIRED");
    let g=game?JSON.parse(JSON.stringify(game)):null,ev=events,aw=awarded.slice();
    const result=await fn({actor:{level:2,ownerKey:"mock-owner"},readActiveCatalog:()=>catalog,readGame:()=>g,createGame:x=>{g=x},saveGame:x=>{g=x},awardOnce:plan=>{ev++;aw=plan.awards;return {status:"awarded",eventKey:plan.eventKey,schoolCount:plan.schoolCount}}});
    if(!authorized)throw Error("AUTH_REQUIRED");game=g;events=ev;awarded=aw;return result;
  }};
  const sec=createWorldCupRandom({getRandomValues(a){a.fill(0);return a}});
  const svc=createSchoolWorldCupService({store,...sec});
  const route=createWorldCupActionHandler({enabled:()=>true,service:svc,hashSession:async t=>t===token?hash:otherHash});
  let result=await route.handle(req());eq(result.status,200,"service open");
  eq((await route.handle(req(body,session,other))).status,401,"transaction rechecks digest");
  authorized=false;eq((await route.handle(req())).status,401,"revocation");authorized=true;
  let final;
  for(let i=0;i<63;i++){
    const state=result.body;final={action:"school_worldcup_choose",gameId:state.gameId,snapshotVersion:state.snapshotVersion,expectedMatch:i,typeId:state.cards[0].id};
    result=await route.handle(req(final));eq(result.status,200,"choice "+i);ok(!JSON.stringify(result).includes("schoolIds"),"no membership "+i);
  }
  eq(result.body.status,"complete","63 picks");eq(result.body.awardedSchools,1,"school count");eq(events,1,"one event");eq(awarded.length,1,"one increment");
  eq((await route.handle(req(final))).body,result.body,"final retry");eq(events,1,"no duplicate award");
  return n;
}

console.log("School World Cup server action: "+await runActionTests()+" assertions passed (isolated mocks)");
