export function createController({request,storage,now=()=>Date.now()}){
 let token=storage.getItem("pvp-r4-token"),room=null,invite=null,busy=false,error="",blockedUntil=0;
 const snapshot=()=>({room,invite,busy,error,blockedUntil});
 async function run(action,data={}){
  if(busy||now()<blockedUntil)return false;
  busy=true;
  try{
   if(!token){if(action==="resume")return true;const s=await request("session",{},null);if(!s.ok)throw s;token=s.token;storage.setItem("pvp-r4-token",token);}
   const j=await request(action,data,token);if(!j.ok)throw j;
   if(j.room===null){room=null;invite=null;}
   else if(room?.roomId!==j.roomId||j.revision>=room.revision){if(room?.roomId!==j.roomId)invite=null;room=j;if(j.invite)invite=j.invite;if(j.status!=="waiting")invite=null;}
   error="";return true;
  }catch(e){error=e.code||"network_error";if(error==="invalid_session"){token=null;room=null;invite=null;storage.removeItem("pvp-r4-token");}if(error==="rate_limited")blockedUntil=now()+60000;return false;}
  finally{busy=false;}
 }
 return {run,snapshot};
}
