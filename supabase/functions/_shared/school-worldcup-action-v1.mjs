// Staged server boundary. Not registered or enabled. No actual DB adapter.

import { readTradeoffs } from "../../../lib/school-worldcup-tradeoffs-v1.mjs";
import { readPhotoKey } from "../../../lib/school-worldcup-photo-v1.mjs";

function createWorldCupRandom(cryptoImpl){
  if(typeof cryptoImpl?.getRandomValues!=="function")throw Error("SECURE_RANDOM_UNAVAILABLE");
  return Object.freeze({
    newGameId(){const bytes=new Uint8Array(16);cryptoImpl.getRandomValues(bytes);return "wc-"+Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("")},
    randomInt(max){
      if(!Number.isInteger(max)||max<1||max>64)throw Error("INVALID_RANDOM_BOUND");
      const range=0x100000000,limit=range-range%max,words=new Uint32Array(1);
      for(let i=0;i<128;i++){cryptoImpl.getRandomValues(words);if(words[0]<limit)return words[0]%max}
      throw Error("SECURE_RANDOM_UNAVAILABLE");
    }
  });
}

function createWorldCupActionHandler({enabled,service,hashSession}){
  // Only called behind existing HTTP guards and check(req). The session object
  // is server verified, never a request field. The real service adapter MUST
  // recheck digest/expiry/revocation/ownership/catalog in the same transaction
  // as game and award persistence. This preflight does not replace that check.
  if(typeof enabled!=="function"||typeof service?.open!=="function"||typeof service?.choose!=="function"||typeof hashSession!=="function")throw Error("INVALID_WORLD_CUP_HANDLER");
  const key=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(x);
  const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
  const label=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
  const invalid=()=>{throw Error("INVALID_WORLD_CUP_RESPONSE")};
  function card(x){
    if(!x||!key(x.id)||!label(x.name,48)||!label(x.culture,160))invalid();
    const out={id:x.id,name:x.name.trim(),culture:x.culture.trim()};
    for(const k of ["work","life"]){if(x[k]==null||x[k]==="")out[k]=null;else{if(!label(x[k],160))invalid();out[k]=x[k].trim()}}
    return {...out,...readTradeoffs(x,invalid),photoKey:readPhotoKey(x,invalid)};
  }
  function publicView(v){
    if(v?.status==="unavailable")return {status:"unavailable"};
    if(v?.catalogStatus!=="approved"||v.catalogSize!==64||!key(v.gameId)||!key(v.snapshotVersion)||!Number.isInteger(v.completedMatches)||v.completedMatches<0||v.completedMatches>63)invalid();
    const common={status:v.status,catalogStatus:"approved",catalogSize:64,gameId:v.gameId,snapshotVersion:v.snapshotVersion,completedMatches:v.completedMatches};
    if(v.status==="playing"){
      if(v.completedMatches===63||!Array.isArray(v.cards)||v.cards.length!==2)invalid();
      const cards=v.cards.map(card);if(cards[0].id===cards[1].id)invalid();return {...common,cards};
    }
    if(v.status!=="complete"||v.completedMatches!==63||v.rewardStatus!=="awarded"||!Number.isSafeInteger(v.awardedSchools)||v.awardedSchools<1||v.awardedSchools>10000)invalid();
    return {...common,winner:card(v.winner),rewardStatus:"awarded",awardedSchools:v.awardedSchools};
  }
  const error=(status,code)=>({status,body:{error:code}});
  const isAction=x=>x==="school_worldcup_open"||x==="school_worldcup_choose";
  async function handle({body,sessionToken,verifiedSession}={}){
    if(!isAction(body?.action))return null;
    try{
      if(enabled()!==true)return error(503,"WORLD_CUP_UNAVAILABLE");
      if(!digest(sessionToken)||!verifiedSession)return error(401,"AUTH_REQUIRED");
      if(verifiedSession.access_level!==2&&verifiedSession.access_level!=="2")return error(403,"LEVEL2_REQUIRED");
      const expiry=Date.parse(verifiedSession.expires_at);
      if(!Number.isFinite(expiry)||expiry<=Date.now())return error(401,"AUTH_REQUIRED");
      const open=body.action==="school_worldcup_open";
      const fields=open?["action"]:["action","gameId","snapshotVersion","expectedMatch","typeId"];
      if(typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==fields.length||fields.some(k=>!Object.hasOwn(body,k)))return error(400,"INVALID_BODY");
      if(!open&&(!key(body.gameId)||!key(body.snapshotVersion)||!key(body.typeId)||!Number.isInteger(body.expectedMatch)||body.expectedMatch<0||body.expectedMatch>62))return error(400,"INVALID_CHOICE_REQUEST");
      const pick=open?null:{gameId:body.gameId,snapshotVersion:body.snapshotVersion,expectedMatch:body.expectedMatch,typeId:body.typeId};
      const hashed=await hashSession(sessionToken);
      if(!digest(hashed)||hashed===sessionToken)return error(503,"WORLD_CUP_UNAVAILABLE");
      return {status:200,body:publicView(open?await service.open(hashed):await service.choose(hashed,pick))};
    }catch(e){
      switch(e?.message){
        case "AUTH_REQUIRED":return error(401,"AUTH_REQUIRED");
        case "LEVEL2_REQUIRED":return error(403,"LEVEL2_REQUIRED");
        case "GAME_NOT_FOUND":case "SNAPSHOT_MISMATCH":case "STALE_MATCH":return error(409,"WORLD_CUP_RESUME_REQUIRED");
        case "INVALID_CHOICE_REQUEST":case "INVALID_MATCH_CHOICE":return error(400,"INVALID_CHOICE_REQUEST");
        default:return error(503,"WORLD_CUP_UNAVAILABLE");
      }
    }
  }
  return Object.freeze({isAction,handle});
}

export { createWorldCupRandom, createWorldCupActionHandler };
