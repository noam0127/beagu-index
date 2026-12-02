// Isolated real handlers with SDK and signed fixture tokens; no production access.
const check=(v:unknown,m:string)=>{if(!v)throw Error(m)};
const actor="11111111-1111-4111-8111-111111111111",session="33333333-3333-4333-8333-333333333333";
const enc=new TextEncoder(),b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/=+$/,"").replace(/\+/g,"-").replace(/\//g,"_");
const key=await crypto.subtle.importKey("raw",enc.encode("fixture-key-only-32-bytes-long-1234"),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
const now=()=>Math.floor(Date.now()/1000);
async function token(extra:Record<string,unknown>={}){
 const prefix=b64(enc.encode(JSON.stringify({alg:"HS256",typ:"JWT"})))+"."+b64(enc.encode(JSON.stringify({sub:actor,aal:"aal2",session_id:session,exp:now()+60,...extra})));
 return prefix+"."+b64(new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(prefix))));
}
function decode(s:string){return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),x=>x.charCodeAt(0))}
async function validJWT(s:string){try{const a=s.split(".");if(a.length!==3||!await crypto.subtle.verify("HMAC",key,decode(a[2]),enc.encode(a[0]+"."+a[1])))return null;const p=JSON.parse(new TextDecoder().decode(decode(a[1])));return p.exp>now()?p:null}catch{return null}}
let role="owner",enabled=true,authDown=false,dbDown=false,slow=false,forceLimited=false,clicks=0,appendCalls=0,authCalls=0;
const events=new Set<string>(),cfg={schema:1,mode:"survey-open",surveyUrl:"https://forms.gle/Fixture",routes:{home:"home",survey:"survey",game:"game","game-end":"survey",archive:"home",legacy:"home"}};
const json=(v:unknown,status=200)=>Response.json(v,{status});
const mock=Deno.serve({hostname:"127.0.0.1",port:8790,onListen:()=>{}},async(req)=>{
 const u=new URL(req.url),p=u.pathname;
 if(p==="/auth/v1/user"){
  authCalls++;if(authDown)return json({message:"unavailable",code:"fixture"},503);
  const c=await validJWT((req.headers.get("authorization")||"").replace(/^Bearer /,""));
  if(!c)return json({message:"invalid token",code:"bad_jwt"},401);
  return json({id:actor,aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{},created_at:"2026-01-01T00:00:00Z"});
 }
 check(req.headers.get("apikey")==="fixture-service-only","fixture credential");
 if(dbDown)return json({message:"unavailable",code:"fixture"},503);
 if(p.endsWith("/beagu_admin_accounts"))return json([{role,enabled}]);
 if(p.endsWith("/beagu_admin_active_mfa_session")){const x=await req.json();return json(x.p_user===actor&&x.p_session===session)}
 if(p.endsWith("/beagu_link_policy_revisions_v1")){if(slow)await new Promise(r=>setTimeout(r,300));return json(u.searchParams.get("select")==="revision,changed_at"?[{revision:1,changed_at:"2026-01-01T00:00:00Z"}]:[{revision:1,config:cfg}])}
 if(p.endsWith("/beagu_link_policy_append_v1")){appendCalls++;return json(null)}
 if(p.endsWith("/beagu_link_inflow_record_v1")){const x=await req.json();check(Object.keys(x).sort().join(",")==="p_destination,p_event,p_route,p_source","no identifying fields passed to RPC");if(forceLimited)return json("limited");if(events.has(x.p_event))return json("duplicate");events.add(x.p_event);clicks++;return json("accepted")}
 if(p.endsWith("/beagu_link_inflow_admin_v1"))return json({period:"today",rows:[],survey_submissions:null,submission_status:"not_attributed"});
 return json({message:"unknown fixture path"},404)
});
Deno.env.set("SUPABASE_URL","http://127.0.0.1:8790");Deno.env.set("SUPABASE_SERVICE_ROLE_KEY","fixture-service-only");
const serve=Deno.serve,handlers:Array<(req:Request)=>Promise<Response>>=[];
(Deno as any).serve=(h:any)=>{handlers.push(h);return {}};
await import("./routing.ts");await import("./inflow.ts");(Deno as any).serve=serve;
check(handlers.length===2,"both exact handlers imported");
const servers=handlers.map((h,i)=>serve({hostname:"127.0.0.1",port:8791+i,onListen:()=>{}},h));
const origin="https://baeguindex.com";
async function call(i:number,method:string,body?:unknown,jwt?:string,from:string|null=origin){const h:Record<string,string>={};if(from!==null)h.origin=from;if(jwt!==undefined)h.authorization="Bearer "+jwt;if(body!==undefined)h["content-type"]="application/json";return fetch("http://127.0.0.1:"+(8791+i),{method,headers:h,body:body===undefined?undefined:JSON.stringify(body)})}
let passed=0;async function expect(p:Promise<Response>,status:number,m:string){const r=await p,t=await r.text();check(r.status===status,m+": expected "+status+", got "+r.status+" "+t);passed++;return {r,t}}
try{
 for(const i of [0,1]){
  const pre=await expect(call(i,"OPTIONS"),204,"allowed CORS preflight");check(pre.r.headers.get("access-control-allow-origin")===origin,"allowed origin");
  const bad=await expect(call(i,"OPTIONS",undefined,undefined,"https://evil.invalid"),403,"foreign origin");check(bad.r.headers.get("access-control-allow-origin")!=="https://evil.invalid","no foreign CORS");
  await expect(call(i,"POST",{action:"admin_read",...(i?{period:"today"}:{})},undefined,"https://evil.invalid"),403,"foreign POST");await expect(call(i,"PUT"),405,"unsupported method")
 }
 const pub=await expect(call(0,"GET",undefined,undefined,null),200,"anonymous routing GET");check(JSON.stringify(JSON.parse(pub.t))===JSON.stringify(cfg),"only public policy fields");check(pub.r.headers.get("cache-control")==="no-store","no stale policy cache");
 const good=await token(),low=await token({aal:"aal1"}),expired=await token({exp:now()-10}),wrong=await token({sub:"22222222-2222-4222-8222-222222222222"}),stale=await token({session_id:"44444444-4444-4444-8444-444444444444"}),badSig=good.slice(0,good.lastIndexOf(".")+1)+"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
 for(const i of [0,1]){
  const body={action:"admin_read",...(i?{period:"today"}:{})};
  for(const [label,jwt] of [["missing",undefined],["malformed","abc"],["forged",badSig],["expired",expired],["AAL1",low],["wrong subject",wrong],["revoked session",stale]] as const)await expect(call(i,"POST",body,jwt),403,label);
  enabled=false;await expect(call(i,"POST",body,good),403,"disabled admin");enabled=true;role="viewer";await expect(call(i,"POST",body,good),403,"non-admin");role="owner";
  await expect(call(i,"POST",body,good),200,"active owner");role="admin";await expect(call(i,"POST",body,good),200,"active admin");role="owner";
  authDown=true;await expect(call(i,"POST",body,good),403,"auth unavailable fails closed");authDown=false;dbDown=true;await expect(call(i,"POST",body,good),503,"DB unavailable fails closed");dbDown=false
 }
 await expect(call(0,"POST",{action:"admin_save",expectedRevision:1,config:{...cfg,surveyUrl:"https://evil.invalid"}},good),400,"destination allowlist");check(appendCalls===0,"invalid configuration not written");
 await expect(call(0,"POST",{action:"admin_save",expectedRevision:1,config:cfg},good),409,"revision conflict");await expect(call(0,"POST",{action:"admin_read",padding:"x".repeat(5000)},good),413,"routing oversized");
 const click={action:"click",event:crypto.randomUUID(),source:"d001",route:"survey",destination:"survey"},before=authCalls;
 await expect(call(1,"POST",click),200,"anonymous click");await expect(call(1,"POST",click),200,"duplicate click");check(clicks===1&&authCalls===before,"click dedup no authentication");
 await expect(call(1,"POST",{...click,email:"fixture@example.invalid"}),400,"extra identity field");await expect(call(1,"POST",{...click,source:"unknown"}),400,"source rejected");await expect(call(1,"POST",click,good),400,"bearer excluded from click");await expect(call(1,"POST",click,undefined,null),403,"missing origin");await expect(call(1,"POST",{...click,padding:"x".repeat(600)}),413,"oversized inflow");
 forceLimited=true;await expect(call(1,"POST",{...click,event:crypto.randomUUID()}),429,"global DB acceptance cap propagated");forceLimited=false;
 slow=true;const batch=await Promise.all(Array.from({length:9},()=>call(0,"GET")));const statuses=batch.map(x=>x.status);await Promise.all(batch.map(x=>x.text()));slow=false;check(statuses.includes(429)&&statuses.includes(200),"per-isolate concurrent cap");await expect(call(0,"GET"),200,"slot released");
 console.log("PASS "+passed+" actual loopback HTTP response checks, signed fixture JWT/MFA, CORS, identity-field denial, body bounds, global DB 429 propagation, per-isolate concurrency");console.log("LIMITATION: mock Auth/PostgREST, not hosted gateway or distributed ingress verification")
}finally{await Promise.all(servers.map(s=>s.shutdown()));await mock.shutdown()}
