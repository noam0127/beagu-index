function isScriptEndpoint(s){return typeof s==="string"&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{10,}\/exec$/.test(s);}

function isContentRedirect(s){return typeof s==="string"&&/^https:\/\/script\.googleusercontent\.com\/macros\/echo\?[^\s#]+$/.test(s);}

function makeScriptPost({endpoint,fetcher,signal,readJson}){
 if(!isScriptEndpoint(endpoint))throw Error("script_endpoint_invalid");
 return async envelope=>{
  if(typeof envelope!=="string"||envelope.length>100000)throw Error("payload_too_large");
  let res=await fetcher(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:envelope,redirect:"manual",signal});
  if(res.status===302||res.status===303){const loc=res.headers.get("location");if(!isContentRedirect(loc))throw Error("script_redirect_denied");res=await fetcher(loc,{method:"GET",redirect:"manual",signal});}
  if(!res.ok)throw Error("script_http_error");
  const result=await readJson(res,800000);
  if(!result||typeof result.ok!=="boolean")throw Error("script_result_invalid");return result;
 };
}

export async function boundedJson(message,maxBytes){
 const declared=message.headers.get("content-length");if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))throw Error("payload_too_large");
 if(!message.body)throw Error("invalid_body");
 const reader=message.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,raw="";
 try{for(;;){const x=await reader.read();if(x.done)break;bytes+=x.value.byteLength;if(bytes>maxBytes){await reader.cancel();throw Error("payload_too_large");}raw+=decoder.decode(x.value,{stream:true});}raw+=decoder.decode();return JSON.parse(raw);}finally{reader.releaseLock();}
}

export function makeLobbyRoute({enabled,origin,endpoint,secret,resolveSchool,makeGateway,randomHex,sign,fetcher,makeTimeout,readJson=boundedJson}){
 return async req=>{
  const bad=code=>({ok:false,code});
  if(!enabled||!isScriptEndpoint(endpoint)||typeof secret!=="string"||secret.length<32)return bad("unavailable");
  if(req.method!=="POST"||req.headers.get("origin")!==origin)return bad("request_denied");
  try{
   const q=await readJson(req,80000);if(!q||Array.isArray(q)||typeof q!=="object")return bad("bad_request");
   const timeout=makeTimeout(9000);
   try{const post=makeScriptPost({endpoint,fetcher,signal:timeout.signal,readJson});
    const gate=makeGateway({origin,resolveSchool,randomHex,sign:s=>sign(secret,s),post});
    return await gate({requestOrigin:origin,action:q.action,body:q.body,token:q.token});
   }finally{timeout.clear();}
  }catch(e){return bad(e?.message==="payload_too_large"?"bad_request":"unavailable");}
 };
}

export function makeBrowserLobby({endpoint,fetcher,makeTimeout,readJson=boundedJson}){
 if(typeof endpoint!=="string"||!/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/arcade-leaderboard\?duel_lobby=1$/.test(endpoint))throw Error("invalid_lobby_endpoint");
 return async(action,body={},token=null)=>{
  const timer=makeTimeout(11000);
  try{const payload=JSON.stringify({action,body,token});if(payload.length>75000)return {ok:false,code:"bad_request"};
   const res=await fetcher(endpoint,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:payload,signal:timer.signal,redirect:"error"});
   if(res.status===429)return {ok:false,code:"rate_limited"};if(res.status===503)return {ok:false,code:"unavailable"};if(!res.ok)return {ok:false,code:"bad_request"};
   const x=await readJson(res,800000);if(!x||typeof x.ok!=="boolean")return {ok:false,code:"unavailable"};return x;
  }catch{return {ok:false,code:"unavailable"};}finally{timer.clear();}
 };
}

export function timer(ms){const c=new AbortController(),id=setTimeout(()=>c.abort(),ms);return {signal:c.signal,clear:()=>clearTimeout(id)};}
