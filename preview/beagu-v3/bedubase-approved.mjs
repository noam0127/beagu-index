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
  const {digest:hash}=await bedubaseSnapshotProof(snapshot);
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

// Shared canonical digest for publisher and reader. checkedAt is freshness,
// not edition content; all validated rows (including withdrawals) are hashed.
async function bedubaseSnapshotProof(snapshot){
 const bytes=new TextEncoder().encode(snapshot.fingerprint);
 if(bytes.length>2000000)throw Error('approved export too large');
 const digest=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return Object.freeze({revision:snapshot.revision,digest});
}
export async function bedubaseExportProof(raw,now){
 return bedubaseSnapshotProof(createBedubaseSnapshot(raw,now));
}
const validProof=p=>exact(p,['revision','digest'])&&Number.isSafeInteger(p.revision)&&p.revision>=0&&typeof p.digest==='string'&&/^[a-f0-9]{64}$/.test(p.digest);
const sameProof=(a,b)=>validProof(a)&&validProof(b)&&a.revision===b.revision&&a.digest===b.digest;

// Unmounted publisher-side contract; ONLY a separately authorized publisher
// may hold the commit adapter. It must atomically CAS the durable head AND
// the validated export in one transaction. A request worker cannot bootstrap,
// publish, use a stale replica, or infer an approval from a candidate row.
// Missing head denies; explicit provisioning belongs to the approval path.
export function createBedubasePublisher({commitApprovedExport,clock=Date.now}={}){
 if(typeof commitApprovedExport!=='function'||typeof clock!=='function')throw Error('invalid approval publisher');
 return async function publish(expected,raw,signal){
  if(signal?.aborted||!validProof(expected))return false;
  const previous=Object.freeze({revision:expected.revision,digest:expected.digest});
  try{
   const checkedAt=raw?.checkedAt;
   const snapshot=createBedubaseSnapshot(raw,clock());
   if(snapshot.revision!==previous.revision+1||!Number.isSafeInteger(previous.revision+1))return false;
   const next=await bedubaseSnapshotProof(snapshot);
   if(signal?.aborted)return false;
   // Reconstruct from validated canonical projection, never pass arbitrary
   // worksheet columns or mutable caller-owned rows to the transaction.
   const approvedExport={revision:next.revision,checkedAt,rows:JSON.parse(snapshot.fingerprint)};
   createBedubaseSnapshot(approvedExport,clock());
   const committed=await commitApprovedExport({expected:previous,next,approvedExport},signal);
   // Timeout/abort can be ambiguous about whether storage committed. Do not
   // retry blindly: read the authoritative head before any further publish.
   return !signal?.aborted&&committed===true;
  }catch{return false}
 };
}
// Reader-side adapter only. It has no commit capability; proof comparison
// must use a strongly consistent committed head, never local or replica cache.
export function createBedubaseAuthorityCheck({readCommittedHead}={}){
 if(typeof readCommittedHead!=='function')throw Error('invalid approval authority');
 return async function check(proof,signal){
  if(signal?.aborted||!validProof(proof))return false;
  const expected={revision:proof.revision,digest:proof.digest};
  try{
   const head=await readCommittedHead(signal);
   return !signal?.aborted&&sameProof(expected,head);
  }catch{return false}
 };
}
