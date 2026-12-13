import { createSchoolWorldCupService } from "../lib/school-worldcup-service-v1.mjs";

async function runServiceTests(){
  let n=0;
  const ok=(v,label)=>{if(!v)throw Error("ASSERT: "+label);n++};
  const equal=(a,b,label)=>ok(JSON.stringify(a)===JSON.stringify(b),label);
  async function reject(fn,code){try{await fn()}catch(e){ok(e.message===code,`expected ${code}: ${e.message}`);return}throw Error("Expected rejection: "+code)}
  const ids=Array.from({length:64},(_,i)=>"fixture-"+i);
  const catalog={status:"approved",version:"fixture-v1",types:ids.map((id,i)=>({id,name:"합성 유형 "+i,culture:"합성 문화",work:null,life:"합성 환경",schoolIds:["S"+String(i+1).padStart(6,"0")],rawAnswer:"NEVER_SEND"}))};
  catalog.types[0].schoolIds.push("S000101","S000102");
  catalog.types[0].strengthCodes=["small_classes","head_support"];catalog.types[0].concernCodes=["rat_sightings","water_leaks","management_abuse"];catalog.types[0].photoKey="a".repeat(64);
  const clone=x=>JSON.parse(JSON.stringify(x));
  function fixture(){
    let data={catalog:clone(catalog),games:{},events:{},trophies:{}},queue=Promise.resolve(),count=0,mode=null;
    const actors={a:{level:2,ownerKey:"actor-a"},b:{level:2,ownerKey:"actor-b"},low:{level:1,ownerKey:"actor-low"},revoked:null};
    const store={withAuthorizedTransaction(credential,fn){
      const execute=async()=>{
        const draft=clone(data),actor=actors[credential]??null;
        const tx={actor,
          readActiveCatalog:()=>draft.catalog,
          readGame:()=>draft.games[actor.ownerKey]??null,
          createGame:g=>{if(draft.games[actor.ownerKey])throw Error("GAME_EXISTS");draft.games[actor.ownerKey]=clone(g)},
          saveGame:g=>{draft.games[actor.ownerKey]=clone(g);if(mode==="save-fail")throw Error("SAVE_FAILED")},
          awardOnce:p=>{
            if(mode==="award-fail")throw Error("AWARD_FAILED");
            if(draft.events[p.eventKey])return clone(draft.events[p.eventKey]);
            for(const a of p.awards)draft.trophies[a.schoolId]=(draft.trophies[a.schoolId]||0)+a.delta;
            const receipt={status:"awarded",eventKey:p.eventKey,schoolCount:p.schoolCount};
            draft.events[p.eventKey]=receipt;
            return mode==="bad-receipt"?{...receipt,schoolCount:p.schoolCount+1}:receipt;
          }};
        const value=await fn(tx);
        if(actors[credential]?.level!==2)throw Error("LEVEL2_REQUIRED");
        data=draft;return value;
      };
      const result=queue.then(execute);queue=result.catch(()=>{});return result;
    }};
    const service=createSchoolWorldCupService({store,newGameId:()=>"game-"+(++count),randomInt:max=>max-1});
    return {service,get data(){return data},setCatalog:x=>{data.catalog=clone(x)},setMode:x=>{mode=x},actors};
  }
  const f=fixture(),s=f.service;
  const pick=(v,i=0)=>({gameId:v.gameId,snapshotVersion:v.snapshotVersion,expectedMatch:v.completedMatches,typeId:v.cards[i].id});
  await reject(()=>s.open("low"),"LEVEL2_REQUIRED");await reject(()=>s.open("revoked"),"LEVEL2_REQUIRED");
  equal(Object.keys(f.data.games).length,0,"no unauthorized game");
  const initial=await s.open("a");
  equal(initial.completedMatches,0,"starts at zero");equal(initial.cards.map(c=>c.id),ids.slice(0,2),"server draw");
  equal(initial.cards[0].concernCodes,["rat_sightings","water_leaks","management_abuse"],"approved tradeoffs");equal(initial.cards[0].strengthCodes,["small_classes","head_support"],"role strengths from catalog");equal(initial.cards[1].strengthCodes,null,"unknown tradeoffs");
  equal(initial.cards[0].photoKey,"a".repeat(64),"approved photo");equal(initial.cards[1].photoKey,null,"missing photo");
  ok(!JSON.stringify(initial).includes("schoolIds")&&!JSON.stringify(initial).includes("NEVER_SEND")&&!JSON.stringify(initial).includes("ownerKey"),"response allowlist");
  equal(await s.open("a"),initial,"resume same game");
  const second=await s.open("b");ok(initial.gameId!==second.gameId,"separate owner game");
  await reject(()=>s.choose("b",pick(initial)),"GAME_NOT_FOUND");
  await reject(()=>s.choose("low",pick(initial)),"LEVEL2_REQUIRED");
  await reject(()=>s.choose("a",{...pick(initial),schoolIds:["S000001"]}),"INVALID_CHOICE_REQUEST");
  await reject(()=>s.choose("a",{...pick(initial),expectedMatch:63}),"INVALID_CHOICE_REQUEST");
  await reject(()=>s.choose("a",{...pick(initial),snapshotVersion:"wrong"}),"SNAPSHOT_MISMATCH");
  await reject(()=>s.choose("a",{...pick(initial),typeId:"fixture-2"}),"INVALID_MATCH_CHOICE");
  await reject(()=>s.choose("a",{...pick(initial),expectedMatch:1}),"STALE_MATCH");
  const first=pick(initial),both=await Promise.all([s.choose("a",first),s.choose("a",first)]);
  equal(both[0],both[1],"concurrent exact retry");equal(both[0].completedMatches,1,"only one choice appended");
  await reject(()=>s.choose("a",{...first,typeId:ids[1]}),"STALE_MATCH");
  let v=both[0];
  while(v.completedMatches<62){v=await s.choose("a",pick(v));ok(v.status==="playing","intermediate round");}
  equal(Object.keys(f.data.events).length,0,"no early payout");
  const final=pick(v);
  for(const [mode,error] of [["award-fail","AWARD_FAILED"],["bad-receipt","INVALID_AWARD_RECEIPT"],["save-fail","SAVE_FAILED"]]){
    f.setMode(mode);await reject(()=>s.choose("a",final),error);
    equal(Object.keys(f.data.events).length,0,"rollback event "+mode);
    equal(Object.keys(f.data.trophies).length,0,"rollback increments "+mode);
    equal((await s.open("a")).completedMatches,62,"rollback final choice "+mode);
  }
  f.setMode(null);
  const result=await Promise.all([s.choose("a",final),s.choose("a",final)]);
  equal(result[0],result[1],"final duplicate returns same receipt");
  equal(result[0].status,"complete","completed");equal(result[0].winner.id,ids[0],"winning type");
  equal(result[0].awardedSchools,3,"exact school count");
  equal(f.data.trophies,{S000001:1,S000101:1,S000102:1},"each winner school exactly once");
  equal(Object.keys(f.data.events).length,1,"one event");
  equal(await s.open("a"),result[0],"completed game resumes");
  ok(!JSON.stringify(result[0]).includes("S000001")&&!JSON.stringify(result[0]).includes("eventKey"),"no private membership or ledger in result");
  await reject(()=>s.choose("a",{...final,typeId:ids[32]}),"STALE_MATCH");
  f.setCatalog({...catalog,status:"withdrawn"});
  equal(await s.open("a"),{status:"unavailable"},"withdrawn result concealed");
  equal(await s.choose("b",pick(second)),{status:"unavailable"},"withdrawn game cannot advance");
  f.setCatalog({...catalog,version:"fixture-v2"});
  equal(await s.open("b"),{status:"unavailable"},"changed snapshot cannot resume");
  equal(await s.choose("b",pick(second)),{status:"unavailable"},"changed snapshot cannot advance");
  equal(f.data.games["actor-b"].choices.length,0,"no stale progress");
  const bad=fixture();const duplicate=clone(catalog);duplicate.types[1].schoolIds=[duplicate.types[0].schoolIds[0]];bad.setCatalog(duplicate);
  await reject(()=>bad.service.open("a"),"INVALID_APPROVED_CATALOG");equal(Object.keys(bad.data.games).length,0,"invalid catalog no game");
  const empty=clone(catalog);empty.types[0].schoolIds=[];bad.setCatalog(empty);await reject(()=>bad.service.open("a"),"INVALID_APPROVED_CATALOG");
  const fewer=clone(catalog);fewer.types.pop();bad.setCatalog(fewer);await reject(()=>bad.service.open("a"),"INVALID_APPROVED_CATALOG");
  const invalid=clone(catalog);invalid.types[0].name="";bad.setCatalog(invalid);await reject(()=>bad.service.open("a"),"INVALID_APPROVED_CATALOG");
  const badTradeoff=clone(catalog);badTradeoff.types[0].concernCodes=["raw response"];bad.setCatalog(badTradeoff);await reject(()=>bad.service.open("a"),"INVALID_APPROVED_CATALOG");
  const badPhoto=clone(catalog);badPhoto.types[0].photoKey="https://example.invalid/img";bad.setCatalog(badPhoto);await reject(()=>bad.service.open("a"),"INVALID_APPROVED_CATALOG");
  bad.setCatalog({...catalog,status:"draft"});equal(await bad.service.open("a"),{status:"unavailable"},"draft unavailable");
  const auth=fixture();const a=await auth.service.open("a");auth.actors.a=null;await reject(()=>auth.service.choose("a",pick(a)),"LEVEL2_REQUIRED");equal(auth.data.games["actor-a"].choices.length,0,"revocation blocks progression");
  return n;
}

console.log("School World Cup service: "+await runServiceTests()+" assertions passed (mock transaction adapter, not live DB)");
