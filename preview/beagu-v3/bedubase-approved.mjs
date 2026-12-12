// DEV-0713: private, server-only projection of the separately approved Bedubase export.
// Never read worksheet rows here. No raw data, names, free text, sheet URLs or provider calls.
// Adapter must read authoritative CURRENT approvals (including withdrawals), not a cached export.
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const rooms=['01','02','03','04','05','06','07','08'];
const metrics=Object.freeze({reference:{unit:null},school_count:{room:'02',unit:'schools',min:0},teacher_count:{room:'02',unit:'teachers',min:0},survey_response_count:{room:'07',unit:'responses',min:2}});
const year=v=>Number.isInteger(v)&&v>=1900&&v<=2100;
const metric=(room,m)=>typeof m==='string'&&Object.hasOwn(metrics,m)&&(m==='reference'||metrics[m].room===room);
const source=v=>typeof v==='string'&&(/^https:\/\/www\.data\.go\.kr\/data\/[0-9]{8}\/(standard|fileData)\.do$/.test(v)||/^https:\/\/www\.moe\.go\.kr\/boardCnts\/viewRenew\.do\?boardID=(294|351)&boardSeq=[0-9]{1,9}&lev=0&m=020402$/.test(v));
const fields=['id','room','metric','year','basisOn','publishedOn','observedOn','sourceUrl','edition','minimumLevel','status','aiApproved','privacy','value','unit','sampleSize'];
export function validBedubaseQuery(q){
 return exact(q,['source','room','year','metric'])&&q.source==='bedubaseApproved'&&rooms.includes(q.room)&&year(q.year)&&metric(q.room,q.metric);
}
function validRow(v,today){
 if(!exact(v,fields)||typeof v.id!=='string'||!/^bd_[a-f0-9]{32}$/.test(v.id)||!rooms.includes(v.room)||!metric(v.room,v.metric)||!year(v.year)||!date(v.basisOn)||v.basisOn.slice(0,4)!==String(v.year)||!date(v.observedOn)||v.observedOn>today||v.basisOn>v.observedOn||!(v.publishedOn===null||date(v.publishedOn)&&v.publishedOn<=v.observedOn)||!source(v.sourceUrl)||!Number.isSafeInteger(v.edition)||v.edition<1||![0,1,2].includes(v.minimumLevel)||!['verified','candidate','held','withdrawn'].includes(v.status)||typeof v.aiApproved!=='boolean')return false;
 if(v.metric==='reference')return v.privacy==='public_document'&&v.value===null&&v.unit===null&&v.sampleSize===null;
 // Only explicitly approved NATIONAL counts are supported; no school/person or subgroup identifiers.
 const def=metrics[v.metric];
 return v.privacy==='national_aggregate'&&v.unit===def.unit&&Number.isSafeInteger(v.value)&&v.value>=0&&v.value<=100000000&&
 (v.room==='07'?v.minimumLevel>=def.min&&Number.isSafeInteger(v.sampleSize)&&v.sampleSize>0&&v.sampleSize===v.value:v.sampleSize===null);
}
export function createBedubaseSnapshot(raw,now){
 if(!Number.isSafeInteger(now)||!exact(raw,['revision','checkedAt','rows'])||!Number.isSafeInteger(raw.revision)||raw.revision<0||!Number.isSafeInteger(raw.checkedAt)||raw.checkedAt>now||now-raw.checkedAt>60000||!Array.isArray(raw.rows)||raw.rows.length>2000)throw Error('invalid approved export');
 const today=new Date(now).toISOString().slice(0,10);
 const ids=new Set(),rows=[];
 for(const v of raw.rows){
  if(!validRow(v,today)||ids.has(v.id))throw Error('invalid approved row');
  ids.add(v.id);rows.push(Object.fromEntries(fields.map(k=>[k,v[k]])));
 }
 rows.sort((a,b)=>a.id.localeCompare(b.id));
 // Include ALL statuses in the fingerprint, not just visible rows. A same-revision
 // correction or withdrawal also invalidates an in-flight response. Not a signature.
 const fingerprint=JSON.stringify(rows);
 return Object.freeze({revision:raw.revision,fingerprint,find(q,mode){
  if(!validBedubaseQuery(q)||![0,1,2].includes(mode))throw Error('invalid approved query');
  const matched=rows.filter(v=>v.room===q.room&&v.year===q.year&&v.metric===q.metric);
  const eligible=matched.filter(v=>v.status==='verified'&&v.aiApproved===true&&v.minimumLevel<=mode);
  // Conflicting national counts are not averaged or resolved by lower-level visibility.
  if(q.metric!=='reference'&&new Set(matched.filter(v=>v.status==='verified'&&v.aiApproved).map(v=>JSON.stringify([v.basisOn,v.value,v.unit,v.sampleSize]))).size>1)
   return {source:q.source,scope:'national_aggregate',items:[],state:'unavailable'};
  const items=eligible.slice(0,10).map(v=>({room:v.room,metric:v.metric,year:v.year,basisOn:v.basisOn,publishedOn:v.publishedOn,observedOn:v.observedOn,sourceUrl:v.sourceUrl,edition:v.edition,value:v.value,unit:v.unit,sampleSize:v.sampleSize}));
  return {source:q.source,scope:q.metric==='reference'?'public_document_reference':'national_aggregate',items,state:items.length?'available':'unavailable'};
 }});
}

// Process-local rollback fence, not an authorization grant or a shared response cache.
// The authoritative export must advance a durable revision on every change.
// Keep only a digest and opaque token; never retain rows across requests.
export function createBedubaseRevisionGuard(){
 let highest=-1,digest=null,token=null,tainted=false;
 async function observe(snapshot,signal){
  if(signal?.aborted)return null;
  const bytes=new TextEncoder().encode(snapshot.fingerprint);
  if(bytes.length>2000000)throw Error('approved export too large');
  const hash=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(signal?.aborted||snapshot.revision<highest)return null;
  if(snapshot.revision>highest){highest=snapshot.revision;digest=hash;tainted=false;token=Object.freeze({});return token}
  if(tainted)return null;
  if(hash!==digest){tainted=true;token=null;return null}
  return token;
 }
 // A proof contains no rows, session or identifiers. Only the trusted server adapter
 // may compare it with the independently committed authoritative head.
 const isCurrent=t=>t!==null&&t===token&&!tainted;
 return Object.freeze({observe,isCurrent,proof:t=>isCurrent(t)?Object.freeze({revision:highest,digest}):null});
}
