export function makeSheetGateway({origin,resolveSchool,randomHex,clock=()=>Date.now(),sign,post}){
 return async ({requestOrigin,action,body={},token})=>{
 if(requestOrigin!==origin||!["session","school","random","friend","join","resume","recruit","cancel","finish","signal_send","signal_poll","home","rematch","rematch_cancel","rematch_withdraw"].includes(action)||!body||typeof body!=="object"||Array.isArray(body))return {ok:false,code:"bad_request"};
 if(action!=="session"&&!/^[a-f0-9]{64}$/.test(token||""))return {ok:false,code:"invalid_session"};
 try{
 let b={};if(action==="school"){if(!/^[A-Z0-9]{7}$/.test(body.schoolId||""))return {ok:false,code:"school_unavailable"};const s=await resolveSchool(body.schoolId);if(s?.eligible!==true||s.school_id!==body.schoolId||typeof s.school_name!=="string"||!s.school_name||s.school_name.length>120)return {ok:false,code:"school_unavailable"};b={schoolId:s.school_id,schoolName:s.school_name};}
 if(action==="join")b={invite:body.invite};
 if(["recruit","cancel","finish","rematch","rematch_cancel","rematch_withdraw","signal_send","signal_poll"].includes(action)){if(!/^[a-f0-9]{48}$/.test(body.roomId||""))return {ok:false,code:"bad_request"};b={roomId:body.roomId,...(action==="signal_send"?{message:body.message}:action==="signal_poll"?{after:body.after}:{})};}
 if(action==="join"&&!/^[a-f0-9]{48}$/.test(b.invite||""))return {ok:false,code:"invite_unavailable"};
 const payload=JSON.stringify({action,body:b,token:action==="session"?null:token,ts:clock(),nonce:randomHex(24),random32:randomHex(32),random24:[randomHex(24),randomHex(24)]});if(payload.length>75000)return {ok:false,code:"bad_request"};
 const mac=await sign(payload);if(!/^[a-f0-9]{64}$/.test(mac||""))throw Error("signature");const answer=await post(JSON.stringify({payload,mac}));return answer&&typeof answer.ok==="boolean"?answer:{ok:false,code:"unavailable"};
 }catch{return {ok:false,code:"unavailable"};}
 };
}
