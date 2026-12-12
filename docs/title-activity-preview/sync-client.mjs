// Unmounted, non-exported preview only. No URL, localStorage, browser auth, timer or automatic upload.
// The separately reviewed identity provider and transport are mandatory. Never treat client records as reward proof.
const POLICY='title-sync-v1',KINDS=['school','office','province','national'];
const HEX=/^[a-f0-9]{64}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const isCount=x=>Number.isSafeInteger(x)&&x>=0;
const counts=x=>exact(x,KINDS)&&KINDS.every(k=>isCount(x[k]));
const copy=x=>x===null?null:JSON.parse(JSON.stringify(x));
const failure=error=>({ok:false,error});
function project(v){
 if(!v||v.policy!==POLICY||typeof v.active!=='boolean'||!(v.epoch===null||typeof v.epoch==='string'&&UUID.test(v.epoch)))return null;
 if(!v.active)return exact(v,['active','epoch','policy'])?{active:false,epoch:v.epoch,policy:POLICY}:null;
 if(!exact(v,['active','epoch','policy','season','lifetime','current','visitDays','streak'])||v.epoch===null||!Number.isSafeInteger(v.season)||v.season<2023||v.season>9999||!counts(v.lifetime)||!counts(v.current)||KINDS.some(k=>v.current[k]>v.lifetime[k])||!isCount(v.visitDays)||!isCount(v.streak)||v.streak>v.visitDays)return null;
 return copy(v);
}
function targetOk(x){
 if(!exact(x,['kind','target'])||typeof x.target!=='string'||x.target.length<1||x.target.length>160)return false;
 if(x.kind==='school')return /^[A-Z0-9]{7}$/.test(x.target);
 if(x.kind==='national')return x.target==='national';
 if(!['office','province'].includes(x.kind))return false;
 const p=x.target.split('\u001f');return p.length===2&&/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|재외한국학교)$/.test(p[0])&&(x.kind==='province'?p[1]==='':p[1].length>=1&&p[1].length<=120&&p[1].endsWith('교육지원청')&&!/[\x00-\x1f\x7f]/.test(p[1]));
}
export function createTitleSyncClient({enabled=false,readSession,transport}={}){
 let auth=null,current=null,serial=0,pending=null;
 const available=enabled===true&&typeof readSession==='function'&&typeof transport==='function';
 function wipe(){serial++;pending=null;auth=null;current=null;}
 function read(){
  if(!available)return null;
  try{const x=readSession();if(!x||x.verified!==true||typeof x.credential!=='string'||!HEX.test(x.credential)||!Number.isSafeInteger(x.generation)||x.generation<0)return null;return {credential:x.credential,generation:x.generation};}catch{return null;}
 }
 const same=(a,b)=>!!a&&!!b&&a.credential===b.credential&&a.generation===b.generation;
 function ensure(){
  const a=read();
  if(!a){wipe();return null;}
  if(!same(a,auth)){wipe();auth=a;}
  return auth;
 }
 function still(a,seq){return serial===seq&&same(a,auth)&&same(a,read());}
 function snapshot(){ensure();return copy(current);}
 async function request(body,{override=false}={}){
  if(!available)return failure('TITLE_SYNC_DISABLED');
  const a=ensure();if(!a)return failure('IDENTITY_REQUIRED');
  if(pending&&!override)return failure('BUSY');
  const seq=++serial;pending=body.action;
  if(body.action==='consent'&&!body.active)current=null; // hide immediately; no further uploads until reverified
  try{
   const response=await transport(a.credential,body);
   if(!still(a,seq)){if(serial===seq)wipe();return failure('STALE_SESSION');}
   const projected=response?.status===200?project(response.body):null;
   if(!projected){current=null;return failure(['STALE_CONSENT','CONSENT_REQUIRED'].includes(response?.body?.error)?response.body.error:'SYNC_UNAVAILABLE');}
   // A state response is authoritative. Other actions must agree with the requested transition.
   if(body.action==='sync'&&(!projected.active||projected.epoch!==body.epoch)||body.action==='consent'&&projected.active!==body.active){current=null;return failure('SYNC_UNAVAILABLE');}
   current=projected;return {ok:true,state:copy(current)};
  }catch{if(!still(a,seq)){if(serial===seq)wipe();return failure('STALE_SESSION');}current=null;return failure('SYNC_UNAVAILABLE');}
  finally{if(serial===seq)pending=null;}
 }
 async function refresh(){return request({action:'state'});}
 async function consent(active,policy){
  if(!available)return failure('TITLE_SYNC_DISABLED');
  if(!ensure())return failure('IDENTITY_REQUIRED');
  if(typeof active!=='boolean'||policy!==POLICY)return failure('INVALID_CONSENT');
  if(!current)return failure('STATE_REQUIRED');
  // Explicit revoke may supersede an in-flight sync; the server serializes both with consent epoch.
  const override=!active&&pending==='sync'&&current.active;
  if(pending&&!override)return failure('BUSY');
  return request({action:'consent',expectedEpoch:current.epoch,active,policy:POLICY},{override});
 }
 async function sync(targets,visit=false){
  if(!available)return failure('TITLE_SYNC_DISABLED');
  if(!ensure())return failure('IDENTITY_REQUIRED');
  if(!current?.active)return failure('CONSENT_REQUIRED');
  if(!Array.isArray(targets)||targets.length>64||typeof visit!=='boolean'||!targets.every(targetOk)||!targets.length&&!visit)return failure('INVALID_TARGET');
  const unique=new Map(targets.map(x=>[x.kind+':'+x.target,{kind:x.kind,target:x.target}]));
  return request({action:'sync',epoch:current.epoch,targets:[...unique.values()],visit});
 }
 return Object.freeze({refresh,consent,sync,snapshot,invalidate:wipe});
}
