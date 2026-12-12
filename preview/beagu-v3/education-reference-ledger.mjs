// DEV-0713: document-level link discovery ledger, not a licensed training corpus.
// The input MUST be an operator-reviewed, trusted snapshot, never browser/document input.
// Deliberately no free text/body, abstract, school/person identifiers, credentials or model calls.
import {intakeDecision} from './education-knowledge-catalog.mjs';
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const topics=['school-data','education-statistics'];
const kinds={dataset:['public-data'],notice:['moe'],report:['moe']};
const licences=['unverified','kogl-type1-page','kogl-type2-page','portal-unrestricted-notice'];
// Explicitly scoped source URL contracts. Extend only after checking provider's actual URL format.
function canonical(sourceId,url){
 if(typeof url!=='string'||url.length>240)return null;
 if(sourceId==='public-data'&&/^https:\/\/www\.data\.go\.kr\/data\/[0-9]{8}\/standard\.do$/.test(url))return url;
 if(sourceId==='public-data'&&url==='https://www.data.go.kr/data/15134838/fileData.do')return url;
 if(sourceId==='moe'){
  const m=/^https:\/\/www\.moe\.go\.kr\/boardCnts\/viewRenew\.do\?boardID=(294|351)&boardSeq=([0-9]{1,9})&lev=0&m=020402$/.exec(url);
  if(m)return url;
 }
 return null;
}
const safeTitle=x=>typeof x==='string'&&x.trim()===x&&x.length>=2&&x.length<=160&&/^[가-힣A-Za-z0-9 「」『』·.,:()\-–~]+$/u.test(x);
const allowedFields=['sourceId','kind','topic','url','title','publisher','publishedOn','sourceUpdatedOn','observedOn','licenseNotice','status','review'];
function row(v){
 if(!exact(v,allowedFields)||!Object.hasOwn(kinds,v.kind)||!kinds[v.kind].includes(v.sourceId)||!topics.includes(v.topic)||!canonical(v.sourceId,v.url)||!safeTitle(v.title)||!['교육부','한국교육시설안전원','한국교육학술정보원'].includes(v.publisher)||!date(v.observedOn)||!licences.includes(v.licenseNotice)||!['link_only','withdrawn','reviewed'].includes(v.status))throw Error('invalid reference');
 if(v.sourceId==='moe'&&v.publisher!=='교육부'||v.sourceId==='public-data'&&v.publisher!==(v.url.endsWith('/15134838/fileData.do')?'한국교육학술정보원':'한국교육시설안전원'))throw Error('publisher mismatch');
 if((v.licenseNotice==='portal-unrestricted-notice'&&v.url!=='https://www.data.go.kr/data/15134838/fileData.do')||(v.url==='https://www.data.go.kr/data/15134838/fileData.do'&&!['unverified','portal-unrestricted-notice'].includes(v.licenseNotice)))throw Error('license mismatch');
 if(![v.publishedOn,v.sourceUpdatedOn].every(x=>x===null||date(x)&&x<=v.observedOn)||v.publishedOn&&v.sourceUpdatedOn&&v.publishedOn>v.sourceUpdatedOn)throw Error('invalid dates');
 if(v.status==='reviewed'){
  const d=intakeDecision(v.sourceId,v.review);
  if(d==='blocked'||v.review.reviewedOn>v.observedOn)throw Error('review blocked');
  // This ledger NEVER grants text retrieval or training. Separate body ingest required.
 }else if(v.review!==null)throw Error('unexpected review');
 return {...v,review:v.review?{...v.review}:null};
}
export function createReferenceIndex(history){
 if(!Array.isArray(history)||history.length>10000)throw Error('invalid ledger');
 const latest=new Map();
 for(const value of history){
  const r=row(value),prev=latest.get(r.url);
  if(prev&&r.observedOn<=prev.observedOn)throw Error('duplicate or nonmonotonic revision');
  if(prev&&prev.sourceId!==r.sourceId)throw Error('source changed');
  // Withdrawal persists until a later explicit review; link-only cannot resurrect it.
  if(prev?.status==='withdrawn'&&r.status==='link_only')throw Error('withdrawn reference');
  latest.set(r.url,r);
 }
 const entries=[...latest.values()].filter(v=>v.status!=='withdrawn');
 const limits=[3,6,10,12]; // Provisional result limits, not performance or cost guarantees.
 return Object.freeze({
  find(topic,mode){
   if(![...topics,'all'].includes(topic)||!Number.isInteger(mode)||mode<0||mode>3)throw Error('invalid query');
   const matched=entries.filter(v=>topic==='all'||v.topic===topic).sort((a,b)=>(b.publishedOn??b.sourceUpdatedOn??'').localeCompare(a.publishedOn??a.sourceUpdatedOn??'')||a.url.localeCompare(b.url));
   return {scope:'공식 문서 링크 목록. 본문 수집·학습·사실 검증·전수 조사 완료를 의미하지 않음.',total:matched.length,items:matched.slice(0,limits[mode]).map(v=>({title:v.title,publisher:v.publisher,url:v.url,kind:v.kind,publishedOn:v.publishedOn,sourceUpdatedOn:v.sourceUpdatedOn,observedOn:v.observedOn,licenseNotice:v.licenseNotice,usage:'reference_link_only'}))};
  },
  coverage(){return {tracked:latest.size,visible:entries.length,withdrawn:latest.size-entries.length,bodyCount:0,trainingCount:0};}
 });
}
