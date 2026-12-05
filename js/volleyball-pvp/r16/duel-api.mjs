export function officialDuel({request,schoolId,makeStats}){
 if(typeof request!=="function"||typeof makeStats!=="function"||typeof schoolId!=="string"||!schoolId)return null;
 let session=null,proof=null,phase="idle",pending=null,record=null;
 function start(){
  if(pending)return pending;if(phase!=="idle")return Promise.resolve(phase==="ready"||phase==="excluded");
  phase="starting";pending=Promise.resolve().then(async()=>{try{const data=await request("POST",{action:"start",game:"volleyball_25",school_id:schoolId,matchMode:"duel"});
    if(data?.excluded===true){phase="excluded";return true;}
    if(data?.school?.eligible!==true||data.school.school_id!==schoolId||typeof data.session!=="string"||!/^[0-9a-f-]{36}$/i.test(data.session)||typeof data.duelTicket!=="string"||!/^[0-9a-f]{64}$/.test(data.duelTicket))throw Error("duel_session_unavailable");
    session=data.session;proof=data.duelTicket;phase="ready";return true;
   }catch{phase="start_failed";return false;}finally{pending=null;}});return pending;
 }
 function finish(snapshot){
  if(pending)return phase==="saving"?pending:Promise.resolve(null);
  if(record)return Promise.resolve(record);
  if(phase==="excluded")return Promise.resolve({excluded:true});
  if(phase!=="ready")return Promise.resolve(null);
  const stats=makeStats(snapshot);if(!stats)return Promise.resolve(null);
  const expected=stats.finalScore*(stats.victory?2:1);
  phase="saving";pending=Promise.resolve().then(async()=>{try{const data=await request("POST",{action:"submit",game:"volleyball_25",session,stats,matchMode:"duel",duelTicket:proof});if(data?.excluded===true){phase="excluded";record={excluded:true};return record;}
    if(data?.score!==expected||data?.duelMultiplier!==(stats.victory?2:1)||typeof data.recorded!=="boolean")throw Error("duel_result_unconfirmed");
    record={score:data.score,recorded:data.recorded,rank:data.rank??0,duelMultiplier:data.duelMultiplier};phase="saved";return record;
   }catch{phase="save_unconfirmed";return null;}finally{session=null;proof=null;pending=null;}});return pending;
 }
 function cancel(){if(phase==="saving"||phase==="starting")return false;session=null;proof=null;if(!record)phase="cancelled";return true;}
 return {start,finish,cancel,state:()=>({phase,record})};
}
