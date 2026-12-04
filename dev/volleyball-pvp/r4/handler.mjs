export function createHandler({rpc,origin,randomHex,hash}){
 const hex=(v,n)=>typeof v==="string"&&v.length===n&&/^[a-f0-9]+$/.test(v);
 const bad=(code,status=400)=>({status,body:{ok:false,code}});
 return async q=>{
  if(q.method!=="POST"||q.origin!==origin||q.contentType!=="application/json")return bad("request_denied",403);
  if(typeof q.body!=="string"||q.body.length>2048)return bad("bad_request");
  let b;try{b=JSON.parse(q.body)}catch{return bad("bad_request")}
  const a=b?.action;if(!["session","create","join","resume","status","ready","cancel","reissue"].includes(a))return bad("bad_request");
  if(a!=="session"&&!/^Bearer [a-f0-9]{64}$/.test(q.authorization||""))return bad("invalid_session",401);
  if(["status","ready","cancel","reissue"].includes(a)&&!hex(b.roomId,48))return bad("bad_request");
  if(a==="join"&&!hex(b.invite,48))return bad("bad_request");
  if(a==="ready"&&typeof b.value!=="boolean")return bad("bad_request");
  try{
   const raw=a==="session"?randomHex(32):q.authorization.slice(7),invite=["create","reissue"].includes(a)?randomHex(24):null;
   const rid=a==="create"?randomHex(24):["status","ready","cancel","reissue"].includes(a)?b.roomId:null;
   if(!hex(raw,64)||invite&&!hex(invite,48)||rid&&!hex(rid,48))throw Error("entropy");
   const digest=await hash(raw),iv=a==="join"?await hash(b.invite):invite?await hash(invite):null;
   if(!hex(digest,64)||iv&&!hex(iv,64))throw Error("digest");
   const x=await rpc({p_action:a,p_digest:digest,p_room:rid,p_invite_digest:iv,p_ready:a==="ready"?b.value:null});
   if(x?.ok===false){const c={invalid_session:401,rate_limited:429,bad_request:400,room_unavailable:404,already_in_room:409,invite_unavailable:409,self_invite:409,invalid_transition:409};return Object.hasOwn(c,x.code)?bad(x.code,c[x.code]):bad("unavailable",503);}
   if(x?.ok!==true)throw Error("shape");
   if(a==="session")return {status:200,body:{ok:true,token:raw}};
   if(a==="resume"&&x.room===null)return {status:200,body:{ok:true,room:null}};
   const {roomId,role,status,revision,target,mode,expiresAt,hostReady,guestReady}=x;
   if(!hex(roomId,48)||!["host","guest"].includes(role)||!["waiting","paired","ready","cancelled","expired"].includes(status)||!Number.isSafeInteger(revision)||revision<1||target!==25||mode!=="friend"||!Number.isFinite(expiresAt)||typeof hostReady!=="boolean"||typeof guestReady!=="boolean")throw Error("shape");
   if(invite&&(role!=="host"||status!=="waiting"))throw Error("shape");
   return {status:200,body:{ok:true,roomId,role,status,revision,target,mode,expiresAt,hostReady,guestReady,...(invite?{invite}:{})}};
  }catch{return bad("unavailable",503)}
 };
}
