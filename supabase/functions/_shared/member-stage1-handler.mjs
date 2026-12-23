// No level-session creation and no survey/referral/telemetry writes in this API.
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
export const memberHash = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
const digestPattern = /^[a-f0-9]{64}$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function createMemberHandler({admin, siteKey='', secretKey='', origins=[], enabled=false, fetchImpl=fetch}) {
  const freshToken=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
  const allowed=new Set(origins);
  // Public test keys must never enable real member creation.
  const ready=enabled&&siteKey.length>=20&&secretKey.length>=20&&![siteKey,secretKey].some(value=>/^[123]x0{10}/.test(value));
  return async request => {
    const origin=request.headers.get('Origin')||'';
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache',
      'X-Content-Type-Options':'nosniff','Vary':'Origin',
      'Access-Control-Allow-Headers':'content-type, x-beagu-session, x-beagu-member',
      'Access-Control-Allow-Methods':'POST, OPTIONS',...(allowed.has(origin)?{'Access-Control-Allow-Origin':origin}:{})};
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    if(!allowed.has(origin))return reply({error:'ORIGIN_NOT_ALLOWED'},403);
    if(new URL(request.url).search)return reply({error:'INVALID_REQUEST'},400);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
    try {
      const reader=request.body?.getReader();if(!reader)return reply({error:'INVALID_REQUEST'},400);
      let size=0,raw='';const decoder=new TextDecoder();
      while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;
        if(size>4096){await reader.cancel();return reply({error:'TOO_LARGE'},413);}raw+=decoder.decode(next.value,{stream:true});}
      let body;try{body=JSON.parse(raw+decoder.decode());}catch{return reply({error:'INVALID_JSON'},400);}
      if(!body||Array.isArray(body)||typeof body!=='object'||!['status','create','logout','issue_lv1'].includes(body.action)||
        Object.keys(body).some(k=>!['action','visitor','deviceSecret','challenge'].includes(k)))return reply({error:'INVALID_REQUEST'},400);
      const key=request.headers.get('X-Beagu-Member')||'',session=request.headers.get('X-Beagu-Session')||'';
      if((key&&!digestPattern.test(key))||(session&&!digestPattern.test(session)))return reply({error:'AUTH_REQUIRED'},401);
      const proof=body.visitor!==undefined||body.deviceSecret!==undefined;
      if(proof&&(!uuidPattern.test(body.visitor||'')||!digestPattern.test(body.deviceSecret||'')))return reply({error:'INVALID_PROOF'},400);
      const args={p_action:body.action,p_credential_hash:key?await memberHash(key):null,
        p_digest:session?await memberHash(session):null,p_visitor:proof?body.visitor:null,
        p_device_hash:proof?await memberHash(body.deviceSecret):null,p_challenge_hash:null};
      const invoke=async action=>{
        const {data,error}=await admin.rpc('beagu_member_v1',{...args,p_action:action});
        if(error||!data)throw Error('UNAVAILABLE');return data;
      };
      if(body.action==='create'){
        if(!key)return reply({error:'AUTH_REQUIRED'},401);
        // A lost response or another tab must retrieve the same membership even
        // when its single-use CAPTCHA token has already been consumed.
        const current=await invoke('status');
        if(current.available||current.existing)return reply(current);
        if(current.error)return reply({error:current.error},401);
        if(!ready)return reply({error:'CREATION_UNAVAILABLE'},503);
        if(typeof body.challenge!=='string'||!body.challenge||body.challenge.length>2048)return reply({error:'CHALLENGE_REQUIRED'},400);
        const verification=await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
          method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
          body:JSON.stringify({secret:secretKey,response:body.challenge})});
        if(!verification.ok)return reply({error:'CHALLENGE_UNAVAILABLE'},503);
        const result=await verification.json();
        if(result.success!==true||result.hostname!==new URL(origin).hostname||result.action!=='member_create'||result.cdata!==args.p_credential_hash)
          return reply({error:'CHALLENGE_FAILED'},403);
        args.p_challenge_hash=await memberHash(body.challenge);
      }
      if(body.action==='issue_lv1'){
        // The just-verified shared Lv.1 session proves the common code;
        // the member header proves (or establishes) the device member.
        // No Turnstile: the common code plus the login budget gate minting.
        if(!key||!session)return reply({error:'AUTH_REQUIRED'},401);
        const token=freshToken();
        const {data:issued,error}=await admin.rpc('beagu_member_issue_lv1_v1',{
          p_shared_digest:await memberHash(session),p_member_hash:await memberHash(key),
          p_new_session_hash:await memberHash(token)});
        if(error||!issued)return reply({error:'ISSUE_UNAVAILABLE'},503);
        if(issued.error)return reply({error:issued.error},
          issued.error==='RATE_LIMITED'?429:issued.error==='MEMBER_AUTH_EXPIRED'?401:403);
        return reply({...issued,token});
      }
      const data=await invoke(body.action);
      if(data.error)return reply({error:data.error},data.error==='RATE_LIMITED'?429:data.error==='CHALLENGE_REUSED'?409:401);
      return reply({...data,...(body.action==='status'?{creationReady:ready,siteKey:ready?siteKey:null}:{})});
    } catch {return reply({error:'MEMBER_UNAVAILABLE'},503);}
  };
}
