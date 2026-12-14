// Unmounted server-only verifier for the opt-in withdrawal recovery protocol.
// checkSession MUST use the existing authoritative session and earned-credit check.
// Never expose this key, the visitor identity, or the preference principal to the client.
const tokenPattern=/^[a-f0-9]{64}$/;
const identityPattern=/^[A-Za-z0-9_-]{1,128}$/;
const bytes=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
function eligible(row,now){
 if(row?.access_level!==2||row.identity_campaign!=='2026'||typeof row.identity_visitor_id!=='string'||!identityPattern.test(row.identity_visitor_id)||typeof row.expires_at!=='string')return null;
 const expiry=Date.parse(row.expires_at);
 return Number.isSafeInteger(expiry)&&expiry>now?{identity:row.identity_visitor_id,expiry}:null;
}
export function createWithdrawalScopeIssuer({enabled=false,checkSession,secret,previousSecret=null,clock=Date.now}={}){
 if(typeof enabled!=='boolean'||typeof checkSession!=='function'||typeof clock!=='function'||!(secret instanceof Uint8Array)||secret.length!==32)throw Error('invalid scope configuration');
 if(previousSecret!==null&&(!(previousSecret instanceof Uint8Array)||previousSecret.length!==32||previousSecret.every((v,i)=>v===secret[i])))throw Error('invalid previous scope key');
 // Copy once; never retain a caller-mutable key buffer. Do not import a key for disabled candidates.
 const key=enabled?crypto.subtle.importKey('raw',new Uint8Array(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']):null;
 const previous=enabled&&previousSecret!==null?crypto.subtle.importKey('raw',new Uint8Array(previousSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']):null;
 return async function verifyScope(token,signal){
  if(!enabled||signal?.aborted||typeof token!=='string'||!tokenPattern.test(token))return null;
  try{
   const before=eligible(await checkSession(token,signal),clock());
   if(!before||signal?.aborted)return null;
   // Different domain from beagu-v3-preferences:2026: (storage principal).
   const scope=hex(await crypto.subtle.sign('HMAC',await key,bytes.encode('beagu-v3-withdrawal-scope:v1:2026:'+before.identity)));
   const aliases=previous?[hex(await crypto.subtle.sign('HMAC',await previous,bytes.encode('beagu-v3-withdrawal-scope:v1:2026:'+before.identity)))]:[];
   if(signal?.aborted||scope===token||aliases.includes(token)||aliases.includes(scope)||before.expiry<=clock())return null;
   const after=eligible(await checkSession(token,signal),clock());
   if(signal?.aborted||!after||after.identity!==before.identity||after.expiry!==before.expiry)return null;
   return {level:2,provisional:false,expires_at:new Date(after.expiry).toISOString(),withdrawal_scope:scope,...(previous?{withdrawal_previous_scopes:aliases}:{})};
  }catch{return null}
 };
}
