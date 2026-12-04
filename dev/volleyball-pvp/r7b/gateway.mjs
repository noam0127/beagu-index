export function gateway({rpc,resolveSchool,hash,randomHex,origin}){
 const hex=(s,n)=>typeof s==="string"&&s.length===n&&/^[a-f0-9]+$/.test(s);
 const bad=(code)=>({ok:false,code});
 return async ({action,body={},token,requestOrigin})=>{
  if(requestOrigin!==origin)return bad("request_denied");
  if(!["session","school","random","friend","join","resume","recruit","cancel","finish","signal_send","signal_poll"].includes(action)||!body||typeof body!=="object")return bad("bad_request");
  if(action!=="session"&&!hex(token,64))return bad("invalid_session");
  try{
   const raw=action==="session"?randomHex(32):token,d=await hash(raw);if(!hex(raw,64)||!hex(d,64))return bad("unavailable");
   let j={},invite=null;
   if(action==="school"){
    // Preflight verifies session before hitting existing school API.
    const auth=await rpc("resume",d,{});if(!auth?.ok)return bad(auth?.code||"unavailable");
    if(auth.roomId)return bad("school_locked");
    if(typeof body.schoolId!=="string"||!body.schoolId||body.schoolId.length>128)return bad("school_unavailable");
    const school=await resolveSchool(body.schoolId);
    if(school?.eligible!==true||school.school_id!==body.schoolId||typeof school.school_name!=="string"||!school.school_name||school.school_name.length>120)return bad("school_unavailable");
    j={schoolId:school.school_id,schoolName:school.school_name};
   }
   if(["random","friend","join"].includes(action)){j.newRoom=randomHex(24);if(!hex(j.newRoom,48))return bad("unavailable");}
   if(["friend","recruit"].includes(action)){invite=randomHex(24);if(!hex(invite,48))return bad("unavailable");j.newInviteDigest=await hash(invite);if(!hex(j.newInviteDigest,64))return bad("unavailable");}
   if(action==="join"){if(!hex(body.invite,48))return bad("invite_unavailable");j.inviteDigest=await hash(body.invite);if(!hex(j.inviteDigest,64))return bad("unavailable");}
   if(["recruit","cancel","finish","signal_send","signal_poll"].includes(action)){if(!hex(body.roomId,48))return bad("bad_request");j.roomId=body.roomId;}
   if(action==="signal_poll"){if(!Number.isSafeInteger(body.after)||body.after<0||body.after>64)return bad("bad_request");j.after=body.after;}
   if(action==="signal_send"){
    const m=body.message;
    if(m?.kind==="ice"&&typeof m.candidate?.candidate==="string"&&m.candidate.candidate.length<=4096){
     const c=m.candidate;
     if(c.sdpMid!=null&&(typeof c.sdpMid!=="string"||c.sdpMid.length>128)||c.sdpMLineIndex!=null&&(!Number.isInteger(c.sdpMLineIndex)||c.sdpMLineIndex<0||c.sdpMLineIndex>64))return bad("bad_request");
     j.message={kind:"ice",candidate:{candidate:c.candidate,sdpMid:c.sdpMid??null,sdpMLineIndex:c.sdpMLineIndex??null}};
    }else if(["offer","answer"].includes(m?.kind)&&m.description?.type===m.kind&&typeof m.description.sdp==="string"&&m.description.sdp.length<=65536)j.message={kind:m.kind,description:{type:m.kind,sdp:m.description.sdp}};
    else return bad("bad_request");
   }
   const x=await rpc(action,d,j);
   if(!x?.ok){const allowed=["invalid_session","rate_limited","school_locked","school_unavailable","school_required","invite_unavailable","already_in_room","capacity","room_unavailable","invalid_transition","queue_full","bad_request"];return bad(allowed.includes(x?.code)?x.code:"unavailable");}
   if(action==="session")return {ok:true,token:raw};
   if(action==="school")return {ok:true,schoolName:x.schoolName};
   if(action==="signal_send")return Number.isSafeInteger(x.id)&&x.id>0?{ok:true,id:x.id}:bad("unavailable");
   if(action==="signal_poll")return Array.isArray(x.messages)&&x.messages.length<=64?{ok:true,messages:x.messages}:bad("unavailable");
   if(action==="resume"&&x.room===null)return {ok:true,room:null,schoolName:x.schoolName??null};
   const {roomId,role,status,mode,revision,target,queuePosition,mySchool,opponentSchool,createdAt,expiresAt}=x;
   if(!hex(roomId,48)||!["host","guest"].includes(role)||!["waiting","queued","paired","cancelled","expired","finished"].includes(status)||!["friend","random"].includes(mode)||target!==25||!Number.isSafeInteger(revision)||typeof mySchool!=="string"||!Number.isFinite(createdAt)||!Number.isFinite(expiresAt)||opponentSchool!==null&&typeof opponentSchool!=="string")return bad("unavailable");
   if(status==="queued"&&(!Number.isSafeInteger(queuePosition)||queuePosition<1))return bad("unavailable");
   if(invite&&(role!=="host"||status!=="waiting"))return bad("unavailable");
   return {ok:true,roomId,role,status,mode,revision,target,queuePosition:status==="queued"?queuePosition:null,mySchool,opponentSchool,createdAt,expiresAt,...(invite?{invite}:{})};
  }catch{return bad("unavailable");}
 };
}
