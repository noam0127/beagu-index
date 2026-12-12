// School World Cup v1 — pure research-stage tournament and award planning.
// No real school data, network, database writes, auth, or automatic payouts.
// The award planner is server-only. A future authorized endpoint must retrieve
// an approved immutable catalog and draw, revalidate eligibility and atomically
// record the unique event and all school trophy increments. Never trust browser inputs.

function fail(code){throw new Error(code)}

function safeKey(x){return typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(x)}

function schoolKey(x){return typeof x==="string"&&/^[A-Z0-9]{7}$/.test(x)}

function checkedTypeIds(ids){
  if(!Array.isArray(ids)||ids.length!==64)fail("WORLD_CUP_REQUIRES_64_TYPES");
  const seen=new Set();
  for(const id of ids){if(!safeKey(id)||seen.has(id))fail("INVALID_OR_DUPLICATE_TYPE");seen.add(id)}
  return [...ids];
}

function checkedDraw(draw){
  if(!draw||typeof draw!=="object"||!safeKey(draw.gameId)||!safeKey(draw.snapshotVersion))fail("INVALID_DRAW");
  return {gameId:draw.gameId,snapshotVersion:draw.snapshotVersion,typeIds:checkedTypeIds(draw.typeIds)};
}

function replaySchoolWorldCup(draw, choices=[]){
  const d=checkedDraw(draw);
  if(!Array.isArray(choices)||choices.length>63)fail("INVALID_CHOICE_COUNT");
  let round=d.typeIds.slice(),next=[],index=0,completed=0;
  for(const pick of choices){
    if(round.length===1)fail("GAME_ALREADY_COMPLETE");
    const a=round[index],b=round[index+1];
    if(typeof pick!=="string"||(pick!==a&&pick!==b))fail("INVALID_MATCH_CHOICE");
    next.push(pick);index+=2;completed++;
    if(index===round.length){round=next;next=[];index=0}
  }
  const finished=round.length===1;
  return Object.freeze({gameId:d.gameId,snapshotVersion:d.snapshotVersion,
    completedMatches:completed,totalMatches:63,roundSize:finished?0:round.length,
    matchNumberInRound:finished?0:index/2+1,matchesInRound:finished?0:round.length/2,
    nextMatch:finished?null:Object.freeze([round[index],round[index+1]]),
    winnerTypeId:finished?round[0]:null,finished});
}

function planSchoolWorldCupAward(draw, choices, approvedSnapshot){
  // Pure calculation only. All three inputs MUST originate from a trusted server
  // session/catalog; this module does not authenticate, persist, or issue rewards.
  const d=checkedDraw(draw);
  if(!approvedSnapshot||approvedSnapshot.status!=="approved"||
      approvedSnapshot.version!==d.snapshotVersion||!Array.isArray(approvedSnapshot.types)||
      approvedSnapshot.types.length!==64)fail("CATALOG_NOT_APPROVED_OR_CHANGED");
  const types=approvedSnapshot.types;
  const ids=checkedTypeIds(Array.from(types,t=>t?.id));
  const catalogIds=new Set(ids);
  if(d.typeIds.some(id=>!catalogIds.has(id)))fail("DRAW_CATALOG_MISMATCH");
  const members=new Map(),allSchools=new Set();
  for(const t of types){
    if(!Array.isArray(t.schoolIds)||!t.schoolIds.length||t.schoolIds.length>10000)
      fail("INVALID_TYPE_MEMBERSHIP");
    const schools=[];
    for(const id of t.schoolIds){
      if(!schoolKey(id)||allSchools.has(id))fail("INVALID_OR_DUPLICATE_SCHOOL");
      allSchools.add(id);schools.push(id);
      if(allSchools.size>10000)fail("TOO_MANY_SCHOOLS");
    }
    members.set(t.id,schools);
  }
  const result=replaySchoolWorldCup(d,choices);
  if(!result.finished)fail("GAME_NOT_COMPLETE");
  const winningSchools=members.get(result.winnerTypeId);
  if(!winningSchools?.length)fail("WINNER_HAS_NO_ELIGIBLE_SCHOOLS");
  const awards=Object.freeze(winningSchools.map(schoolId=>Object.freeze({schoolId,delta:1})));
  return Object.freeze({eventKey:"school-worldcup-v1:"+d.gameId,gameId:d.gameId,
    snapshotVersion:d.snapshotVersion,winnerTypeId:result.winnerTypeId,
    individualPoints:0,schoolCount:awards.length,awards});
}

export { replaySchoolWorldCup, planSchoolWorldCupAward };
