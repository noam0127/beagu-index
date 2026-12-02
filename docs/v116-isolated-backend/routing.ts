// PROPOSAL ONLY. Do not deploy or change production configuration.
// Public GET returns only approved routing config; admin POST reuses live MFA gate.
// Review gateway public GET and JWT settings before separate approval.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.58.0";
const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",{auth:{persistSession:false,autoRefreshToken:false}});
const origins=new Set(["https://baeguindex.com","https://www.baeguindex.com"]);
const keys=["home","survey","game","game-end","archive","legacy"];
const modes=["individual","survey-open","home","survey-closed"];
const validUrl=(s:unknown)=>typeof s==="string"&&s.length<=256&&!/\s/.test(s)&&/^https:\/\/(forms[.]gle\/[A-Za-z0-9_-]+|docs[.]google[.]com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform)$/.test(s);
function validConfig(c:any){
 return !!c&&typeof c==="object"&&Object.keys(c).length===4&&c.schema===1&&modes.includes(c.mode)&&validUrl(c.surveyUrl)&&c.routes&&typeof c.routes==="object"&&Object.keys(c.routes).length===6&&keys.every(k=>Object.hasOwn(c.routes,k)&&["home","survey","game"].includes(c.routes[k]))&&c.routes.home==="home"&&c.routes.game==="game";
}
function publicConfig(c:any){return {schema:1,mode:c.mode,surveyUrl:c.surveyUrl,routes:Object.fromEntries(keys.map(k=>[k,c.routes[k]]))};}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function verify(req:Request){
 const m=/^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.get("authorization")||"");if(!m)return null;
 const jwt=m[1];const {data,error}=await db.auth.getUser(jwt);const actor=data?.user?.id;
 if(error||!actor)return null;
 let claims:any;try{const s=jwt.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");claims=JSON.parse(atob(s.padEnd(Math.ceil(s.length/4)*4,"=")));}catch{return null;}
 if(claims.sub!==actor||claims.aal!=="aal2"||!uuid.test(claims.session_id||""))return null;
 const account=await db.from("beagu_admin_accounts").select("role,enabled").eq("user_id",actor).maybeSingle();
 if(account.error)throw Error("authorization_unavailable");
 if(!account.data?.enabled||!["owner","admin"].includes(account.data.role))return null;
 const live=await db.rpc("beagu_admin_active_mfa_session",{p_user:actor,p_session:claims.session_id});
 if(live.error)throw Error("authorization_unavailable");return live.data===true?actor:null;
}
const table="beagu_link_policy_revisions_v1";
async function current(){
 const {data,error}=await db.from(table).select("revision,config").order("revision",{ascending:false}).limit(1).maybeSingle();
 if(error||!data||!Number.isSafeInteger(data.revision)||!validConfig(data.config))throw Error("policy_unavailable");return data;
}
async function adminState(){
 const c=await current();const {data,error}=await db.from(table).select("revision,changed_at").lte("revision",c.revision).order("revision",{ascending:false}).limit(50);
 if(error||!data)throw Error("history_unavailable");
 return {revision:c.revision,config:publicConfig(c.config),history:data.map(v=>({revision:v.revision,changedAt:v.changed_at}))};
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
 const h={"Access-Control-Allow-Origin":origins.has(origin)?origin:"https://baeguindex.com","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"authorization,apikey,content-type","Cache-Control":"no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"};
 const send=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...h,"Content-Type":"application/json;charset=utf-8"}});
 if(origin&&!origins.has(origin))return send({error:"origin_not_allowed"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});
 if(!enterRequest())return send({error:"limited"},429);
 try{
 try{
 if(req.method==="GET"){const c=await current();return send(publicConfig(c.config));}
 if(req.method!=="POST")return send({error:"method_not_allowed"},405);
 if(Number(req.headers.get("content-length")||0)>4096)return send({error:"too_large"},413);
 const actor=await verify(req);if(!actor)return send({error:"access_denied"},403);
 const raw=await boundedText(req,4096);if(raw===null)return send({error:"too_large"},413);
 let input:any;try{input=JSON.parse(raw);}catch{return send({error:"invalid_request"},400);}
 if(input?.action==="admin_read")return send(await adminState());
 if(!["admin_save","admin_restore"].includes(input?.action)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1)return send({error:"invalid_request"},400);
 const restore=input.action==="admin_restore";
 if(restore?(!Number.isSafeInteger(input.restoreRevision)||input.restoreRevision<1||input.restoreRevision>=input.expectedRevision):!validConfig(input.config))return send({error:"invalid_policy"},400);
 const result=await db.rpc("beagu_link_policy_append_v1",{p_expected:input.expectedRevision,p_config:restore?null:publicConfig(input.config),p_actor:actor,p_restore:restore?input.restoreRevision:null});
 if(result.error)return send({error:"write_failed"},503);
 if(result.data===null)return send({error:"revision_conflict"},409);
 const state=await adminState();if(state.revision!==result.data)return send({error:"revision_conflict"},409);return send(state);
 }catch{return send({error:"service_unavailable"},503);}
 }finally{inFlight--;}
});
