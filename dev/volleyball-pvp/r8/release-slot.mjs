export function releaseSlot({request,roomId,onStatus=()=>{}}){
 let confirmed=false,inflight=null;
 function finish(){
  if(confirmed)return Promise.resolve(true);if(inflight)return inflight;
  inflight=Promise.resolve().then(async()=>{
   try{const x=await request("finish",{roomId});
    if(x?.ok&&x.status==="finished"&&x.roomId===roomId){confirmed=true;onStatus("released");return true;}
    // Lost response or already finished: resume confirms this room is no longer active.
    const r=await request("resume",{});
    if(r?.ok&&(r.room===null||typeof r.roomId==="string"&&r.roomId!==roomId)){confirmed=true;onStatus("released");return true;}
   }catch{}
   onStatus("retry_needed");return false;
  }).finally(()=>{inflight=null;});
  return inflight;
 }
 return {finish,confirmed:()=>confirmed};
}
