// Unified credential exchange only. No visitor UUID, survey, promotion, or record writes.
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const fresh=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export function createParticipationAuth({admin,allowLevel3=false}){
 return async (body,credential='')=>{
  const action=body?.action,login=action==='login';
  const fail=(error,status)=>({body:{error},status});
  if(!['login','verify','logout'].includes(action)||Object.keys(body).some(k=>!['action',...(login?['code']:[])].includes(k)))return fail('INVALID_REQUEST',400);
  const code=typeof body.code==='string'?body.code.trim():'';
  if(login&&!/^[A-Za-z0-9-]{8,120}$/.test(code))return fail('INVALID_CODE',401);
  if(!login&&!/^[a-f0-9]{64}$/.test(credential))return fail('AUTH_REQUIRED',401);
  const token=login?fresh():credential;
  const {data,error}=await admin.rpc('beagu_participation_auth_v2',{p_action:action,p_token_hash:await hash(token),
   p_code_hash:login?await hash(code):null,p_personal_hash:login?await hash(code.toUpperCase()):null,p_allow_level3:allowLevel3===true});
  if(error||!data)return fail('AUTH_UNAVAILABLE',503);
  if(data.error)return fail(data.error,data.error==='RATE_LIMITED'?429:401);
  return {body:{...data,...(login?{token}:{})},status:200};
 };
}
