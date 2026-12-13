// Staged client transport; not connected to the operating menu or API route.
import { parseWorldCupView } from "./school-worldcup-ui-v1.mjs";

function createSchoolWorldCupTransport({getSession,fetchImpl,onAccessDenied=()=>{}}){
  // This is an unmounted adapter contract for the existing level API. Its
  // actions must not be enabled or requested by the operating UI until the
  // authenticated server route and transactional store have been verified.
  const endpoint="https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api";
  const fail=code=>{throw Error(code)};
  const key=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(x);
  if(typeof getSession!=="function"||typeof fetchImpl!=="function"||typeof onAccessDenied!=="function")fail("INVALID_WORLD_CUP_TRANSPORT");
  const current=()=>{
    const s=getSession();
    if(s?.level!==2||typeof s.token!=="string"||!/^[a-f0-9]{64}$/.test(s.token)||typeof s.epoch!=="string"||!s.epoch||s.epoch.length>128)return null;
    return {token:s.token,epoch:s.epoch};
  };
  function assertCurrent(initial){
    const now=current();
    if(!now||now.token!==initial.token||now.epoch!==initial.epoch)fail("STALE_WORLD_CUP_SESSION");
  }
  async function call(body){
    const session=current();
    if(!session)fail("LEVEL2_REQUIRED");
    let response;
    try{
      response=await fetchImpl(endpoint,{
        method:"POST",cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",
        headers:{"Content-Type":"application/json","X-Beagu-Session":session.token},
        body:JSON.stringify(body)
      });
    }catch(_){
      assertCurrent(session);
      // No automatic replay: a selection may have been committed. The UI
      // must resume via open rather than assume the request failed.
      fail("WORLD_CUP_CONNECTION_UNCERTAIN");
    }
    assertCurrent(session);
    if(response?.status===401||response?.status===403){
      onAccessDenied();
      fail("LEVEL2_REQUIRED");
    }
    if(response?.status===409)fail("WORLD_CUP_RESUME_REQUIRED");
    if(!response?.ok||response.status!==200)fail("WORLD_CUP_UNAVAILABLE");
    let raw;
    try{raw=await response.json()}catch(_){
      assertCurrent(session);fail("INVALID_WORLD_CUP_RESPONSE");
    }
    assertCurrent(session);
    const safe=parseWorldCupView(raw);
    if(safe.status==="unavailable")return safe;
    // UI's parser expects the wire envelope; retain only its projected fields.
    return Object.freeze({...safe,catalogStatus:"approved",catalogSize:64});
  }
  function open(){return call({action:"school_worldcup_open"})}
  function choose(pick){
    const fields=["gameId","snapshotVersion","expectedMatch","typeId"];
    if(!pick||typeof pick!=="object"||Array.isArray(pick)||Object.keys(pick).length!==4||fields.some(k=>!Object.hasOwn(pick,k))||!key(pick.gameId)||!key(pick.snapshotVersion)||!key(pick.typeId)||!Number.isInteger(pick.expectedMatch)||pick.expectedMatch<0||pick.expectedMatch>62)fail("INVALID_CHOICE_REQUEST");
    return call({action:"school_worldcup_choose",gameId:pick.gameId,snapshotVersion:pick.snapshotVersion,expectedMatch:pick.expectedMatch,typeId:pick.typeId});
  }
  return Object.freeze({open,choose});
}

export { createSchoolWorldCupTransport };
