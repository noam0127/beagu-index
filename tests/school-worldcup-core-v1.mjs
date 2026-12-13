import { replaySchoolWorldCup, planSchoolWorldCupAward } from "../lib/school-worldcup-core-v1.mjs";

function runTests(){
  let assertions=0;
  function check(value,label){if(!value)throw Error("ASSERT: "+label);assertions++}
  function equal(actual,expected,label){check(JSON.stringify(actual)===JSON.stringify(expected),label)}
  function throws(fn,code){try{fn()}catch(e){check(e.message===code,"expected "+code+", got "+e.message);return}throw Error("Expected rejection: "+code)}
  const ids=Array.from({length:64},(_,i)=>"fixture-type-"+String(i).padStart(2,"0"));
  const draw={gameId:"fixture-game-001",snapshotVersion:"fixture-catalog-001",typeIds:ids};
  const snapshot={status:"approved",version:draw.snapshotVersion,types:ids.map((id,i)=>({id,schoolIds:["T"+String(i+1).padStart(6,"0")]}))};
  snapshot.types[0].schoolIds.push("T900001","T900002");
  const before=JSON.stringify({draw,snapshot});
  let state=replaySchoolWorldCup(draw);
  equal(state.nextMatch,ids.slice(0,2),"first match");equal(state.completedMatches,0,"zero picks");
  equal(state.roundSize,64,"64 round");equal(state.totalMatches,63,"63 total");
  equal(state.winnerTypeId,null,"no premature champion");equal(state.finished,false,"not finished");
  check(!("schoolIds" in state)&&!("awards" in state),"no membership in game state");
  const choices=[];
  for(let i=0;i<63;i++){
    check(state.nextMatch?.length===2,"exactly two candidates "+i);
    choices.push(state.nextMatch[0]);state=replaySchoolWorldCup(draw,choices);
    equal(state.completedMatches,i+1,"progress "+i);
    if(i===31){equal(state.roundSize,32,"32 round");equal(state.matchNumberInRound,1,"new round")}
    if(i===47)equal(state.roundSize,16,"16 round");
    if(i===55)equal(state.roundSize,8,"8 round");
    if(i===59)equal(state.roundSize,4,"4 round");
    if(i===61)equal(state.roundSize,2,"final");
  }
  equal(state.finished,true,"finished");equal(state.nextMatch,null,"no match after final");
  equal(state.roundSize,0,"no active round");equal(state.winnerTypeId,ids[0],"left champion");
  const plan=planSchoolWorldCupAward(draw,choices,snapshot);
  equal(plan.schoolCount,3,"all winning member schools");
  equal(plan.individualPoints,0,"no personal reward");
  equal(plan.awards,[{schoolId:"T000001",delta:1},{schoolId:"T900001",delta:1},{schoolId:"T900002",delta:1}],"one trophy per winner school");
  equal(plan.eventKey,"school-worldcup-v1:fixture-game-001","idempotency key");
  equal(planSchoolWorldCupAward(draw,choices,snapshot),plan,"deterministic retry");
  check(Object.isFrozen(plan)&&Object.isFrozen(plan.awards)&&Object.isFrozen(plan.awards[0]),"immutable reward plan");
  let r=replaySchoolWorldCup(draw),right=[];
  for(let i=0;i<63;i++){right.push(r.nextMatch[1]);r=replaySchoolWorldCup(draw,right)}
  equal(r.winnerTypeId,ids[63],"right champion");equal(planSchoolWorldCupAward(draw,right,snapshot).awards,[{schoolId:"T000064",delta:1}],"only different winning school");
  equal(JSON.stringify({draw,snapshot}),before,"inputs unchanged");
  throws(()=>replaySchoolWorldCup({...draw,typeIds:ids.slice(0,63)}),"WORLD_CUP_REQUIRES_64_TYPES");
  throws(()=>replaySchoolWorldCup({...draw,typeIds:[...ids.slice(0,63),ids[0]]}),"INVALID_OR_DUPLICATE_TYPE");
  throws(()=>replaySchoolWorldCup({...draw,typeIds:[...ids.slice(0,63),null]}),"INVALID_OR_DUPLICATE_TYPE");
  throws(()=>replaySchoolWorldCup({...draw,typeIds:Array(64)}),"INVALID_OR_DUPLICATE_TYPE");
  throws(()=>replaySchoolWorldCup({...draw,gameId:"<script>"}),"INVALID_DRAW");
  throws(()=>replaySchoolWorldCup(null),"INVALID_DRAW");
  throws(()=>replaySchoolWorldCup(draw,["fixture-type-02"]),"INVALID_MATCH_CHOICE");
  throws(()=>replaySchoolWorldCup(draw,[null]),"INVALID_MATCH_CHOICE");
  throws(()=>replaySchoolWorldCup(draw,Array(1)),"INVALID_MATCH_CHOICE");
  throws(()=>replaySchoolWorldCup(draw,[...choices,ids[0]]),"INVALID_CHOICE_COUNT");
  throws(()=>replaySchoolWorldCup(draw,"not an array"),"INVALID_CHOICE_COUNT");
  throws(()=>planSchoolWorldCupAward(draw,choices.slice(0,62),snapshot),"GAME_NOT_COMPLETE");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,status:"draft"}),"CATALOG_NOT_APPROVED_OR_CHANGED");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,version:"changed"}),"CATALOG_NOT_APPROVED_OR_CHANGED");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:snapshot.types.slice(0,63)}),"CATALOG_NOT_APPROVED_OR_CHANGED");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:[...snapshot.types.slice(0,63),{id:"other-type",schoolIds:["T900003"]}]}),"DRAW_CATALOG_MISMATCH");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:[...snapshot.types.slice(0,63),snapshot.types[0]]}),"INVALID_OR_DUPLICATE_TYPE");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:[...snapshot.types.slice(0,63),{id:ids[63],schoolIds:["T000001"]}]}),"INVALID_OR_DUPLICATE_SCHOOL");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:[...snapshot.types.slice(0,63),{id:ids[63],schoolIds:[]}]}),"INVALID_TYPE_MEMBERSHIP");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:[...snapshot.types.slice(0,63),{id:ids[63],schoolIds:["bad"]}]}),"INVALID_OR_DUPLICATE_SCHOOL");
  throws(()=>planSchoolWorldCupAward(draw,choices,{...snapshot,types:[...snapshot.types.slice(0,63),{id:ids[63],schoolIds:["T000064","T000064"]}]}),"INVALID_OR_DUPLICATE_SCHOOL");
  return assertions;
}

console.log(`School World Cup pure core: ${runTests()} assertions passed`);
