// Server-only School World Cup transaction coordinator. NOT a DB adapter or endpoint.
// Production store must use the existing verified Lv.2 session, transaction isolation,
// actor-scoped locking, immutable currently approved catalog + release eligibility,
// and one unique award event with all school increments in the same transaction.
// No actual catalog or live database writes here. Reopening resumes the current game;
// starting another game requires an explicit, separately approved participation policy.
import { replaySchoolWorldCup, planSchoolWorldCupAward } from "./school-worldcup-core-v1.mjs";
import { readTradeoffs } from "./school-worldcup-tradeoffs-v1.mjs";
import { readPhotoKey } from "./school-worldcup-photo-v1.mjs";

function createSchoolWorldCupService({store, newGameId, randomInt}){
  const fail=code=>{throw Error(code)};
  const key=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(x);
  const schoolKey=x=>typeof x==="string"&&/^[A-Z0-9]{7}$/.test(x);
  const validLabel=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
  const unavailable=()=>Object.freeze({status:"unavailable"});
  if(typeof store?.withAuthorizedTransaction!=="function"||typeof newGameId!=="function"||typeof randomInt!=="function")fail("INVALID_WORLD_CUP_SERVICE");
  function readCatalog(snapshot){
    if(snapshot?.status!=="approved")return null;
    if(!key(snapshot.version)||!Array.isArray(snapshot.types)||snapshot.types.length!==64)fail("INVALID_APPROVED_CATALOG");
    const ids=new Set(),schools=new Set(),cards=new Map();
    const types=snapshot.types.map(t=>{
      if(!t||!key(t.id)||ids.has(t.id)||!validLabel(t.name,48)||!validLabel(t.culture,160)||!Array.isArray(t.schoolIds)||t.schoolIds.length<1)fail("INVALID_APPROVED_CATALOG");
      ids.add(t.id);
      const card={id:t.id,name:t.name.trim(),culture:t.culture.trim()};
      for(const k of ["work","life"]){
        if(t[k]==null||t[k]==="")card[k]=null;
        else{if(!validLabel(t[k],160))fail("INVALID_APPROVED_CATALOG");card[k]=t[k].trim()}
      }
      cards.set(t.id,Object.freeze({...card,...readTradeoffs(t,()=>fail("INVALID_APPROVED_CATALOG")),photoKey:readPhotoKey(t,()=>fail("INVALID_APPROVED_CATALOG"))}));
      const schoolIds=t.schoolIds.map(id=>{
        if(!schoolKey(id)||schools.has(id))fail("INVALID_APPROVED_CATALOG");
        schools.add(id);if(schools.size>10000)fail("INVALID_APPROVED_CATALOG");return id;
      });
      return {id:t.id,schoolIds};
    });
    if(ids.size!==64)fail("INVALID_APPROVED_CATALOG");
    return {snapshot:{status:"approved",version:snapshot.version,types},cards};
  }
  function makeDraw(catalog){
    const gameId=newGameId();
    if(!key(gameId))fail("INVALID_GAME_ID");
    const typeIds=catalog.snapshot.types.map(t=>t.id);
    for(let i=typeIds.length-1;i>0;i--){
      const j=randomInt(i+1);
      if(!Number.isInteger(j)||j<0||j>i)fail("INVALID_RANDOM_DRAW");
      [typeIds[i],typeIds[j]]=[typeIds[j],typeIds[i]];
    }
    return {gameId,snapshotVersion:catalog.snapshot.version,typeIds};
  }
  function state(game,catalog,actor){
    if(!game||game.ownerKey!==actor.ownerKey||!Array.isArray(game.choices))fail("INVALID_GAME_STATE");
    if(game.draw?.snapshotVersion!==catalog.snapshot.version)return null;
    const s=replaySchoolWorldCup(game.draw,game.choices);
    if(game.draw.typeIds.some(id=>!catalog.cards.has(id)))fail("INVALID_GAME_STATE");
    if(!s.finished&&game.receipt!=null)fail("INVALID_GAME_RECEIPT");
    if(s.finished){
      const plan=planSchoolWorldCupAward(game.draw,game.choices,catalog.snapshot);
      validateReceipt(game.receipt,plan);
    }
    return s;
  }
  function validateReceipt(receipt,plan){
    if(receipt?.status!=="awarded"||receipt.eventKey!==plan.eventKey||receipt.schoolCount!==plan.schoolCount)fail("INVALID_AWARD_RECEIPT");
  }
  function present(game,catalog,actor){
    const s=state(game,catalog,actor);
    if(!s)return unavailable();
    const common={catalogStatus:"approved",catalogSize:64,gameId:s.gameId,snapshotVersion:s.snapshotVersion,completedMatches:s.completedMatches};
    if(!s.finished)return Object.freeze({...common,status:"playing",cards:Object.freeze(s.nextMatch.map(id=>catalog.cards.get(id)))});
    return Object.freeze({...common,status:"complete",winner:catalog.cards.get(s.winnerTypeId),rewardStatus:"awarded",awardedSchools:game.receipt.schoolCount});
  }
  // withAuthorizedTransaction MUST lock/revalidate the existing server-side Lv.2
  // session, catalog approval and release eligibility, and persist game + reward
  // changes atomically. Never supply a browser identity, level, or catalog.
  function authorized(credential,fn){
    return store.withAuthorizedTransaction(credential,async tx=>{
      const actor=tx?.actor;
      if(actor?.level!==2||!key(actor.ownerKey))fail("LEVEL2_REQUIRED");
      return fn(tx,actor);
    });
  }
  function open(credential){
    return authorized(credential,async(tx,actor)=>{
      const catalog=readCatalog(await tx.readActiveCatalog());
      if(!catalog)return unavailable();
      let game=await tx.readGame();
      if(!game){
        game={ownerKey:actor.ownerKey,draw:makeDraw(catalog),choices:[],receipt:null};
        await tx.createGame(game);
      }
      return present(game,catalog,actor);
    });
  }
  function choose(credential,pick){
    const fields=["gameId","snapshotVersion","expectedMatch","typeId"];
    if(!pick||typeof pick!=="object"||Array.isArray(pick)||Object.keys(pick).length!==4||fields.some(k=>!Object.hasOwn(pick,k))||!key(pick.gameId)||!key(pick.snapshotVersion)||!key(pick.typeId)||!Number.isInteger(pick.expectedMatch)||pick.expectedMatch<0||pick.expectedMatch>62)fail("INVALID_CHOICE_REQUEST");
    const request={gameId:pick.gameId,snapshotVersion:pick.snapshotVersion,expectedMatch:pick.expectedMatch,typeId:pick.typeId};
    return authorized(credential,async(tx,actor)=>{
      const catalog=readCatalog(await tx.readActiveCatalog());
      if(!catalog)return unavailable();
      const game=await tx.readGame();
      if(!game||game.ownerKey!==actor.ownerKey||game.draw?.gameId!==request.gameId)fail("GAME_NOT_FOUND");
      if(game.draw.snapshotVersion!==request.snapshotVersion)fail("SNAPSHOT_MISMATCH");
      const s=state(game,catalog,actor);
      if(!s)return unavailable();
      if(request.expectedMatch===s.completedMatches-1&&game.choices[request.expectedMatch]===request.typeId)return present(game,catalog,actor);
      if(s.finished||s.completedMatches!==request.expectedMatch)fail("STALE_MATCH");
      if(!s.nextMatch.includes(request.typeId))fail("INVALID_MATCH_CHOICE");
      const next={...game,choices:[...game.choices,request.typeId]};
      if(next.choices.length===63){
        const plan=planSchoolWorldCupAward(next.draw,next.choices,catalog.snapshot);
        // All eligible winning schools + event ledger + game completion must
        // commit together; a malformed or failed receipt aborts the transaction.
        const receipt=await tx.awardOnce(plan);
        validateReceipt(receipt,plan);
        next.receipt={status:"awarded",eventKey:plan.eventKey,schoolCount:plan.schoolCount};
      }
      await tx.saveGame(next);
      return present(next,catalog,actor);
    });
  }
  return Object.freeze({open,choose});
}

export { createSchoolWorldCupService };
