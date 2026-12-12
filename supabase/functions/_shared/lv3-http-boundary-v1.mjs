// DEV-0757: HTTP boundary candidate. Not an installed Edge Function.
// Only trusted server code may construct this handler with a service-role RPC client.
import {FIELDS} from './lv3-profile-v1.mjs';
const ORIGINS=Object.freeze(['https://baeguindex.com','https://www.baeguindex.com','https://noam0127.github.io']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERSION=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DIGEST=/^[0-9a-f]{64}$/;
const LIMIT=4096;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
const label=x=>typeof x==='string'&&x.length>0&&x.length<=80&&x.trim()===x&&!/[\u0000-\u001f\u007f]/.test(x);
const profileShape=x=>exact(x,FIELDS)&&FIELDS.every(k=>x[k]===null||label(x[k]));
const methods=['manual','confirmed_prediction'];
const ERRORS=Object.freeze({LV2_REQUIRED:403,REVISIT_REQUIRED:403,INVALID_REQUEST:400,INVALID_FIELDS:400,INVALID_VALUE:400,INVALID_SELECTION_METHOD:400,UNSUPPORTED_VALUE:400,REGION_OFFICE_MISMATCH:400,PROFILE_EMPTY:400,CONSENT_REQUIRED:409,CATALOG_CHANGED:409,STALE_REVISION:409,PREDICTION_CHANGED:409,CATALOG_UNAVAILABLE:503});
const responseProfile=x=>profileShape(x)?Object.fromEntries(FIELDS.map(k=>[k,x[k]])):null;
const errorStatus=x=>Object.prototype.hasOwnProperty.call(ERRORS,x)?ERRORS[x]:503;
const safeError=x=>Object.prototype.hasOwnProperty.call(ERRORS,x)?x:'LV3_UNAVAILABLE';
async function sha256(s){
 const bytes=new TextEncoder().encode(s);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
async function readBody(req,decoderFactory){
 const len=req.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>LIMIT))return {error:'TOO_LARGE',status:413};
 if(!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(req.headers.get('content-type')||''))return {error:'INVALID_CONTENT_TYPE',status:415};
 let reader;
 try{
  reader=req.body?.getReader();
  if(!reader)return {error:'INVALID_JSON',status:400};
  const decoder=decoderFactory();let size=0,raw='';
  while(true){
   if(req.signal?.aborted)return {error:'INVALID_REQUEST',status:400};
   const part=await reader.read();
   if(part.done)break;
   size+=part.value.byteLength;
   if(size>LIMIT){void Promise.resolve(reader.cancel()).catch(()=>{});return {error:'TOO_LARGE',status:413};}
   raw+=decoder.decode(part.value,{stream:true});
  }
  return {value:JSON.parse(raw+decoder.decode())};
 }catch{return {error:'INVALID_JSON',status:400};}
 finally{try{reader?.releaseLock();}catch{}}
}
export function projectCatalog(data){
 if(!object(data)||data.enabled!==true||typeof data.catalog_version!=="string"||!VERSION.test(data.catalog_version)||typeof data.consent_version!=="string"||!VERSION.test(data.consent_version))return null;
 const c=data.catalog,fields=FIELDS.filter(k=>k!=="support_office");
 if(!exact(c,["version","values","officesByRegion"])||c.version!==data.catalog_version||!exact(c.values,fields)||!object(c.officesByRegion))return null;
 const validList=a=>Array.isArray(a)&&a.length<=100&&a.every(label)&&new Set(a).size===a.length;
 if(!fields.every(k=>validList(c.values[k]))||!c.values.region.length||!exact(c.officesByRegion,c.values.region)||!Object.values(c.officesByRegion).every(validList))return null;
 const values=Object.fromEntries(fields.map(k=>[k,c.values[k].slice()]));
 const officesByRegion=Object.fromEntries(values.region.map(k=>[k,c.officesByRegion[k].slice()]));
 return {enabled:true,catalog_version:data.catalog_version,consent_version:data.consent_version,catalog:{version:c.version,values,officesByRegion}};
}
// Only allowlisted result fields leave the service boundary. No IDs or session hashes.
function project(action,data){
 if(!object(data))return null;
 if(typeof data.error==='string')return {error:safeError(data.error),status:errorStatus(data.error)};
 if(action==='observe'||action==='visit_status'){
  if(!Number.isInteger(data.visit_count)||data.visit_count<0||data.visit_count>2||data.eligible!==(data.visit_count===2))return null;
  return {body:{visit_count:data.visit_count,eligible:data.eligible}};
 }
 if(action==='catalog'){const catalog=projectCatalog(data);return catalog?{body:catalog}:null;}
 if(action==='withdraw')return data.lv3===false&&data.withdrawn===true?{body:{lv3:false,withdrawn:true}}:null;
 if(action==='status'&&data.eligible===false&&data.lv3===false)return {body:{eligible:false,lv3:false}};
 if(data.eligible!==true||typeof data.lv3!=='boolean'||typeof data.revision!=='string'||!UUID.test(data.revision)||typeof data.catalog_version!=='string'||!VERSION.test(data.catalog_version)||typeof data.consent_version!=='string'||!VERSION.test(data.consent_version))return null;
 if(action==='save'&&!data.lv3)return null;
 const profile=data.lv3?responseProfile(data.profile):null;
 if(data.lv3&&(!profile||!methods.includes(data.selection_method)))return null;
 if(!data.lv3&&data.profile!==null)return null;
 return {body:{eligible:true,lv3:data.lv3,needs_review:data.needs_review===true,revision:data.revision,catalog_version:data.catalog_version,consent_version:data.consent_version,profile,selection_method:data.lv3?data.selection_method:null}};
}
export function createLv3HttpHandler({rpc,enabled=()=>false,erasureEnabled=()=>false,resolveOffer,hash=sha256,decoderFactory=()=>new TextDecoder('utf-8',{fatal:true}),respond=(body,status,headers)=>new Response(body===null?null:JSON.stringify(body),{status,headers}),maxInFlight=16}){
 if(typeof rpc!=='function'||typeof enabled!=='function'||typeof erasureEnabled!=='function'||!Number.isInteger(maxInFlight)||maxInFlight<1||maxInFlight>64)throw new TypeError('INVALID_CONFIGURATION');
 const occupied=new Set();let active=0;
 // Separate collection and deletion controls. Default off for both.
 const allowed=action=>enabled()===true||(action==='withdraw'&&erasureEnabled()===true);
 return async function handle(req){
  const origin=req.headers.get('origin')||'';
  const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
  if(ORIGINS.includes(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type, x-beagu-session, apikey, authorization'});
  const send=(body,status=200)=>respond(body,status,headers);
  const fail=(error,status)=>send({error},status);
  if(origin&&!ORIGINS.includes(origin))return fail('ORIGIN_NOT_ALLOWED',403);
  if(req.method==='OPTIONS')return send(null,204);
  if(req.method!=='POST')return fail('METHOD_NOT_ALLOWED',405);
  if(enabled()!==true&&erasureEnabled()!==true)return fail('LV3_NOT_READY',503);
  const token=(req.headers.get('x-beagu-session')||'').trim();
  if(!DIGEST.test(token))return fail('AUTH_REQUIRED',401);
  if(active>=maxInFlight)return fail('LV3_BUSY',503);
  active++;
  let key=null,owns=false;
  try{
   key=await hash(token);
   if(typeof key!=='string'||!DIGEST.test(key))return fail('LV3_UNAVAILABLE',503);
   if(occupied.has(key))return fail('LV3_BUSY',503);
   occupied.add(key);owns=true;
   const decoded=await readBody(req,decoderFactory);
   if(decoded.error)return fail(decoded.error,decoded.status);
   const body=decoded.value;
   if(!object(body)||typeof body.action!=='string')return fail('INVALID_REQUEST',400);
   const action=body.action;
   const simple=['observe','visit_status','status','catalog','withdraw'];
   if(!simple.includes(action)&&action!=='save')return fail('INVALID_REQUEST',400);
   if(!exact(body,action==='save'?['action','revision','input']:['action']))return fail('INVALID_REQUEST',400);
   if(!allowed(action))return fail('LV3_NOT_READY',503);
   let name,args;
   if(action==='observe'||action==='visit_status'){
    name='beagu_lv3_visit_gate_v1';args={p_session_hash:key,p_action:action==='observe'?'observe':'status'};
   }else{
    name='beagu_lv3_profile_v1';args={p_session_hash:key,p_action:action,p_revision:null,p_input:null,p_offer:null};
    if(action==='save'){
     if(typeof body.revision!=='string'||!UUID.test(body.revision))return fail('INVALID_REQUEST',400);
     const input=body.input;
     if(!exact(input,['schema_version','catalog_version','consent_version','consent','selection_method','profile'])||input.schema_version!==1||typeof input.catalog_version!=='string'||!VERSION.test(input.catalog_version)||typeof input.consent_version!=='string'||!VERSION.test(input.consent_version)||!methods.includes(input.selection_method)||!profileShape(input.profile))return fail('INVALID_REQUEST',400);
     if(input.consent!==true)return fail('CONSENT_REQUIRED',409);
     args.p_revision=body.revision;args.p_input=input;
     if(input.selection_method==='confirmed_prediction'){
      // Resolve solely from an authenticated, server-owned offer. No HTTP offer/actor.
      if(typeof resolveOffer!=='function')return fail('PREDICTION_CHANGED',409);
      const offered=await resolveOffer({sessionHash:key,revision:body.revision,catalogVersion:input.catalog_version});
      if(!profileShape(offered)||!FIELDS.every(k=>offered[k]===input.profile[k]))return fail('PREDICTION_CHANGED',409);
      args.p_offer=responseProfile(offered);
     }
    }
   }
   if(req.signal?.aborted)return fail('INVALID_REQUEST',400);
   // Recheck policy after all asynchronous preparation; paused collection cannot
   // enter RPC through a request admitted while enabled. An already committed
   // transaction is not undone by toggling policy.
   if(!allowed(action))return fail('LV3_NOT_READY',503);
   const {data,error}=await rpc(name,args);
   if(error)return fail('LV3_UNAVAILABLE',503);
   const result=project(action,data);
   if(!result)return fail('LV3_UNAVAILABLE',503);
   return result.error?fail(result.error,result.status):send(result.body);
  }catch{return fail('LV3_UNAVAILABLE',503);}
  finally{if(owns)occupied.delete(key);active--;}
 };
}
