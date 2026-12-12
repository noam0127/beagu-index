// Review-only. No existing Edge entrypoint imports this module. Disabled by default.
const HEX=/^[a-f0-9]{64}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const POLICY='title-sync-v1';
const KINDS=['school','office','province','national'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const exact=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const error=(status,code)=>({status,body:{error:code}});
const count=v=>Number.isSafeInteger(v)&&v>=0;
function validCounts(v){return exact(v,KINDS)&&KINDS.every(k=>count(v[k]));}
export async function deriveTitleSubject(opaqueIdentity,secret,webCrypto=globalThis.crypto){
 if(typeof opaqueIdentity!=='string'||!UUID.test(opaqueIdentity)||typeof secret!=='string'||!HEX.test(secret)||!webCrypto?.subtle)throw Error('TITLE_IDENTITY_UNAVAILABLE');
 const key=await webCrypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),x=>parseInt(x,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const mac=await webCrypto.subtle.sign('HMAC',key,new TextEncoder().encode('beagu:title-activity:v1:'+opaqueIdentity));
 return Array.from(new Uint8Array(mac),v=>v.toString(16).padStart(2,'0')).join('');
}
export function parseTitleAction(body){
 if(exact(body,['action'])&&body.action==='state')return {rpc:'beagu_title_activity_state_v1',args:{}};
 if(exact(body,['action','expectedEpoch','active','policy'])&&body.action==='consent'&&(body.expectedEpoch===null||typeof body.expectedEpoch==='string'&&UUID.test(body.expectedEpoch))&&typeof body.active==='boolean'&&body.policy===POLICY)
  return {rpc:'beagu_title_activity_consent_v1',args:{p_expected_epoch:body.expectedEpoch,p_active:body.active,p_policy:POLICY}};
 if(exact(body,['action','epoch','targets','visit'])&&body.action==='sync'&&typeof body.epoch==='string'&&UUID.test(body.epoch)&&typeof body.visit==='boolean'&&Array.isArray(body.targets)&&body.targets.length<=64&&body.targets.every(x=>exact(x,['kind','target'])&&KINDS.includes(x.kind)&&typeof x.target==='string'&&x.target.length>=1&&x.target.length<=160))
  return {rpc:'beagu_title_activity_sync_v1',args:{p_epoch:body.epoch,p_targets:body.targets.map(x=>({kind:x.kind,target:x.target})),p_visit:body.visit}};
 return null;
}
function safeState(data){
 if(!data||data.policy!==POLICY||typeof data.active!=='boolean'||!(data.epoch===null||typeof data.epoch==='string'&&UUID.test(data.epoch)))return null;
 if(!data.active)return exact(data,['active','epoch','policy'])?{active:false,epoch:data.epoch,policy:POLICY}:null;
 if(!exact(data,['active','epoch','policy','season','lifetime','current','visitDays','streak'])||data.epoch===null||!Number.isSafeInteger(data.season)||data.season<2023||data.season>9999||!validCounts(data.lifetime)||!validCounts(data.current)||KINDS.some(k=>data.current[k]>data.lifetime[k])||!count(data.visitDays)||!count(data.streak)||data.streak>data.visitDays)return null;
 return {active:true,epoch:data.epoch,policy:POLICY,season:data.season,lifetime:Object.fromEntries(KINDS.map(k=>[k,data.lifetime[k]])),current:Object.fromEntries(KINDS.map(k=>[k,data.current[k]])),visitDays:data.visitDays,streak:data.streak};
}
export function createTitleActivityService({enabled=false,verifyIdentity,secret,rpc,deriveSubject=deriveTitleSubject}={}){
 return async function handle(session,body){
  if(enabled!==true)return error(503,'TITLE_SYNC_DISABLED');
  const request=parseTitleAction(body);
  if(!request)return error(400,'INVALID_REQUEST');
  if(typeof session!=='string'||!HEX.test(session)||typeof verifyIdentity!=='function'||typeof rpc!=='function'||typeof secret!=='string'||!HEX.test(secret))return error(403,'IDENTITY_REQUIRED');
  try{
   // This must be supplied by a separately audited server adapter. Never derive identity from a visitor ID or request body.
   const identity=await verifyIdentity(session);
   if(identity?.privacyBoundaryVerified!==true||typeof identity.opaqueIdentity!=='string'||!UUID.test(identity.opaqueIdentity))return error(403,'IDENTITY_REQUIRED');
   const subject=await deriveSubject(identity.opaqueIdentity,secret);
   if(typeof subject!=='string'||!HEX.test(subject))return error(503,'TITLE_SYNC_UNAVAILABLE');
   const result=await rpc(request.rpc,{p_subject:subject,...request.args});
   if(result?.error)return error(503,'TITLE_SYNC_UNAVAILABLE');
   const data=result?.data;
   if(data?.error==='STALE_CONSENT')return error(409,'STALE_CONSENT');
   if(data?.error==='CONSENT_REQUIRED')return error(403,'CONSENT_REQUIRED');
   if(['INVALID_REQUEST','INVALID_CONSENT','INVALID_TARGET'].includes(data?.error))return error(400,data.error);
   const safe=safeState(data);
   return safe?{status:200,body:safe}:error(503,'TITLE_SYNC_UNAVAILABLE');
  }catch{return error(503,'TITLE_SYNC_UNAVAILABLE');}
 };
}
