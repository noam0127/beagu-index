// DEV-0713 isolated, read-only metadata refresh. No school rows, API key, publication or model.
import {withDeadline} from './chat-lifecycle.mjs';
import {createReferenceIndex} from './education-reference-ledger.mjs';
export const SCHOOLINFO_CATALOG=Object.freeze({
 url:'https://www.data.go.kr/catalog/15134838/fileData.json',
 landing:'https://www.data.go.kr/data/15134838/fileData.do',
 identifier:'15134838',
 provider:'한국교육학술정보원',
 title:'한국교육학술정보원_학교알리미_학교정보',
 sourceTitle:'한국교육학술정보원 학교알리미 학교정보',
 maxBytes:65536
});
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const equal=(a,b)=>['sourceId','kind','topic','url','title','publisher','publishedOn','sourceUpdatedOn','licenseNotice'].every(k=>a[k]===b[k]);
// Projection only; discard description, contact, all unlisted fields and arbitrary links.
// Licence display is metadata, never a grant to store dataset bodies or train.
export function projectSchoolInfoCatalog(raw,observedOn){
 const s=SCHOOLINFO_CATALOG;
 if(!date(observedOn)||!object(raw)||raw['@context']!=='https://schema.org'||raw['@type']!=='Dataset'||raw.identifier!==s.identifier||raw.url!==s.landing||raw.name!==s.title||raw.creator?.name!==s.provider||raw.includedInDataCatalog?.url!=='https://www.data.go.kr'||raw.encodingFormat!=='CSV'||raw.inLanguage!=='ko'||raw.isAccessibleForFree!==true||!date(raw.datePublished)||!date(raw.dateModified)||raw.datePublished>raw.dateModified||raw.dateModified>observedOn)throw Error('catalog_changed');
 if(raw.license?.name!=='이용허락범위 제한 없음'||raw.license?.url!=='https://www.data.go.kr/ugs/selectPortalPolicyView.do')throw Error('rights_review');
 const row={sourceId:'public-data',kind:'dataset',topic:'school-data',url:s.landing,title:s.sourceTitle,publisher:s.provider,publishedOn:raw.datePublished,sourceUpdatedOn:raw.dateModified,observedOn,licenseNotice:'portal-unrestricted-notice',status:'link_only',review:null};
 createReferenceIndex([row]);return row;
}
async function readCatalog(fetcher,signal,decode){
 const s=SCHOOLINFO_CATALOG;
 const res=await fetcher(s.url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal});
 const type=res?.headers?.get('content-type')?.split(';')[0].trim().toLowerCase(),len=res?.headers?.get('content-length');
 // The documented catalogue sometimes serves JSON with text/html. Require JSON parse and strict identity below.
 if(!res?.ok||res.redirected||res.url!==s.url||!['application/json','application/ld+json','text/html'].includes(type)||len!==null&&(!/^\d+$/.test(len)||Number(len)>s.maxBytes)||!res.body){
  await res?.body?.cancel?.().catch(()=>{});throw Error('catalog_http');
 }
 const reader=res.body.getReader();let done=false,size=0;
 const bytes=new Uint8Array(s.maxBytes);
 const abort=()=>{void reader.cancel().catch(()=>{})};signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
 try{
  while(true){const v=await reader.read();if(signal.aborted)throw Error('cancelled');if(v.done){done=true;break}if(!(v.value instanceof Uint8Array)||v.value.byteLength>s.maxBytes-size)throw Error('catalog_size');bytes.set(v.value,size);size+=v.value.byteLength}
  return JSON.parse(decode(bytes.subarray(0,size)));
 }finally{signal.removeEventListener('abort',abort);if(!done)void reader.cancel().catch(()=>{});reader.releaseLock()}
}
export function createCatalogRefresh({fetcher,decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes),deadlineMs=5000,clock=Date.now}={}){
 if(![fetcher,decode,clock].every(f=>typeof f==='function')||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000)throw Error('invalid configuration');
 let active=false;
 return async function refresh(history,parentSignal){
  if(parentSignal?.aborted)return {status:'cancelled'};
  if(active)return {status:'busy'};
  let prior,observedOn;
  try{
   createReferenceIndex(history);
   const snap=history.filter(r=>r.url===SCHOOLINFO_CATALOG.landing).map(r=>({...r,review:r.review?{...r.review}:null}));
   prior=snap.at(-1);const t=clock();if(!Number.isFinite(t))throw Error('clock');observedOn=new Date(t+9*3600000).toISOString().slice(0,10);
   if(prior?.observedOn>observedOn)return {status:'clock_or_history_conflict'};
   if(prior?.status==='withdrawn')return {status:'withdrawn'};
  }catch{return {status:'invalid_history'}}
  active=true;let started=false;
  try{
   return await withDeadline(parentSignal??new AbortController().signal,async signal=>{
    started=true;
    try{
     const raw=await readCatalog(fetcher,signal,decode);if(signal.aborted)return {status:'cancelled'};
     const row=projectSchoolInfoCatalog(raw,observedOn);
     // Date regressions, changes on same day, licence changes and explicit reviews
     // require operator review. No auto resurrection or replacement of approved text.
     if(prior&&(row.sourceUpdatedOn<(prior.sourceUpdatedOn??'')||row.publishedOn!==prior.publishedOn))return {status:'review_required'};
     if(prior&&equal(prior,row))return {status:'unchanged',observedOn,sourceUpdatedOn:row.sourceUpdatedOn};
     if(prior&&(prior.observedOn===observedOn||prior.status!=='link_only'||prior.licenseNotice!==row.licenseNotice))return {status:'review_required'};
     // A new/changed row is only a review candidate. Caller must CAS against latest
     // trusted ledger and approve; no persistent write or automatic source availability.
     return {status:'candidate',row,previousObservedOn:prior?.observedOn??null,previousSourceUpdatedOn:prior?.sourceUpdatedOn??null};
    }catch(e){return {status:signal.aborted?'cancelled':['catalog_changed','rights_review'].includes(e?.message)?'review_required':'unavailable'}}
    finally{active=false}
   },deadlineMs);
  }catch(e){return {status:parentSignal?.aborted?'cancelled':e?.message==='timeout'?'timeout':'unavailable'}}
  finally{if(!started)active=false}
 };
}
