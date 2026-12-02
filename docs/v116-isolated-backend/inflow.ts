// PROPOSAL ONLY. Public click POST; admin aggregate POST requires live MFA.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.58.0";
const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",{auth:{persistSession:false,autoRefreshToken:false}});
const origins=new Set(["https://baeguindex.com","https://www.baeguindex.com"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const eventUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sources=new Set([...Array.from({length:69},(_,i)=>"d"+String(i+1).padStart(3,"0")),"game-volley","game-run","game-other","ext-run09","ext-run10","ext-game","other"]);
const routes=new Set(["home","survey","game","game-end","archive","legacy"]);
const destinations=new Set(["home","survey","game"]);
function validClick(x:any){
 return !!x&&typeof x==="object"&&Object.keys(x).length===5&&x.action==="click"&&sources.has(x.source)&&routes.has(x.route)&&destinations.has(x.destination)&&typeof x.event==="string"&&eventUuid.test(x.event);
}
async function verify(req:Request){
 const m=/^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.get("authorization")||"");if(!m)return false;
 const jwt=m[1],{data,error}=await db.auth.getUser(jwt),actor=data?.user?.id;if(error||!actor)return false;
 let claims:any;try{const s=jwt.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");claims=JSON.parse(atob(s.padEnd(Math.ceil(s.length/4)*4,"=")));}catch{return false;}
 if(claims.sub!==actor||claims.aal!=="aal2"||!uuid.test(claims.session_id||""))return false;
 const account=await db.from("beagu_admin_accounts").select("role,enabled").eq("user_id",actor).maybeSingle();
 if(account.error)throw Error("authorization_unavailable");
 if(!account.data?.enabled||!["owner","admin"].includes(account.data.role))return false;
 const live=await db.rpc("beagu_admin_active_mfa_session",{p_user:actor,p_session:claims.session_id});
 if(live.error)throw Error("authorization_unavailable");return live.data===true;
}
// Per-isolate, non-identifying resource guard. Not a distributed gateway rate limit.
let requestTokens=60,lastRefill=performance.now(),inFlight=0;
function enterRequest(){
 const now=performance.now();requestTokens=Math.min(60,requestTokens+Math.max(0,now-lastRefill)*600/60000);lastRefill=now;
 if(inFlight>=8||requestTokens<1)return false;
 requestTokens-=1;inFlight++;return true;
}
async function boundedText(req:Request,limit:number):Promise<string|null>{
 if(!req.body)return "";
 const reader=req.body.getReader();let total=0;const decoder=new TextDecoder();let raw="";
 try{for(;;){const {done,value}=await reader.read();if(done)return raw+decoder.decode();total+=value.byteLength;
  if(total>limit){void reader.cancel().catch(()=>{});return null;}raw+=decoder.decode(value,{stream:true});
 }}finally{reader.releaseLock();}
}

Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin")||"";
 const h={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://baeguindex.com","Access-Control-Allow-Methods":"POST,OPTIONS","Access-Control-Allow-Headers":"content-type,apikey,authorization","Cache-Control":"no-store,private","Vary":"Origin","X-Content-Type-Options":"nosniff"};
 const send=(b:unknown,status=200)=>new Response(JSON.stringify(b),{status,headers:{...h,"Content-Type":"application/json;charset=utf-8"}});
 if(!origins.has(origin))return send({error:"origin_not_allowed"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(!enterRequest())return send({error:"limited"},429);
 try{
 if(req.method!=="POST")return send({error:"method_not_allowed"},405);
 try{
 if(Number(req.headers.get("content-length")||0)>512)return send({error:"too_large"},413);
 const raw=await boundedText(req,512);if(raw===null)return send({error:"too_large"},413);
 let x:any;try{x=JSON.parse(raw);}catch{return send({error:"invalid_request"},400);}
 if(x?.action==="click"){
 if(!validClick(x)||req.headers.has("authorization"))return send({error:"invalid_click"},400);
 const r=await db.rpc("beagu_link_inflow_record_v1",{p_event:x.event,p_source:x.source,p_route:x.route,p_destination:x.destination});
 if(r.error)return send({error:"unavailable"},503);
 if(r.data==="limited")return send({error:"limited"},429);
 if(!["accepted","duplicate"].includes(r.data))return send({error:"unavailable"},503);
 return send({ok:true});
 }
 if(x?.action!=="admin_read"||Object.keys(x).length!==2||!["today","7d","30d","90d"].includes(x.period))return send({error:"invalid_request"},400);
 if(!await verify(req))return send({error:"access_denied"},403);
 const r=await db.rpc("beagu_link_inflow_admin_v1",{p_period:x.period});
 if(r.error||!r.data)return send({error:"unavailable"},503);
 return send(r.data);
 }catch{return send({error:"unavailable"},503);}
 }finally{inFlight--;}
});
