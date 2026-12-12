/* DEV-0723 R3 isolated server contract candidate ONLY. No deployment or cryptography implementation. */
function plain(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
function exact(x,ks){return plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k))}
function id(x){return typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x)}
function type(x){return typeof x==='string'&&/^[EI][SN][TF][JP]$/.test(x)}
function hash(x){return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)}
function opaque(x){return typeof x==='string'&&x.length>=64&&x.length<=2048&&/^[A-Za-z0-9_-]+$/.test(x)}
function season(x){return Number.isInteger(x)&&x>=2026&&x<=2100}
function result(httpStatus,status,extra={}){return {httpStatus,body:{status,...extra}}}
export function parseSubmission(x){
 if(!exact(x,['action','schoolId','questionVersion','answers','admissionProof','blindedRequest'])||x.action!=='submit'||!id(x.schoolId)||x.questionVersion!=='2026-q14-q17-v1.2'||!Array.isArray(x.answers)||x.answers.length!==4||!x.answers.every(n=>Number.isInteger(n)&&n>=0&&n<=5)||!opaque(x.admissionProof)||!opaque(x.blindedRequest))return null;
 return {schoolId:x.schoolId,questionVersion:x.questionVersion,answers:[...x.answers],admissionProof:x.admissionProof,blindedRequest:x.blindedRequest};
}

export async function submitAnonymous({body,currentSeason,isolatedTransport,verifyAdmission,blindSign,commitAggregate}={}){
 const v=parseSubmission(body);if(!v)return result(400,'invalid_request');
 if(isolatedTransport!==true||!season(currentSeason)||![verifyAdmission,blindSign,commitAggregate].every(f=>typeof f==='function'))return result(503,'unavailable');
 try{
  const admission=await verifyAdmission({proof:v.admissionProof,season:currentSeason});
  if(!exact(admission,['valid','nullifier','season'])||admission.valid!==true||admission.season!==currentSeason||!hash(admission.nullifier))return result(403,'admission_denied');
  const signature=await blindSign({blindedRequest:v.blindedRequest,season:currentSeason});
  if(!opaque(signature))return result(503,'unavailable');
  // Adapter must atomically check eligibility, consume anonymous admission
  // and increment aggregate counters; persist no individual answer records.
  const accepted=await commitAggregate({schoolId:v.schoolId,questionVersion:v.questionVersion,answers:v.answers,season:currentSeason,admissionNullifier:admission.nullifier});
  if(accepted==='used')return result(409,'already_used');
  if(accepted==='not_open')return result(409,'school_not_open');
  if(accepted!=='accepted')return result(503,'unavailable');
  return result(200,'accepted',{blindSignature:signature});
 }catch{return result(503,'unavailable')}
}

export async function redeemAnonymous({body,currentSeason,isolatedTransport,verifyUnblindedProof,mintCapability,commitRedemption}={}){
 if(!exact(body,['action','proof'])||body.action!=='redeem'||!opaque(body.proof))return result(400,'invalid_request');
 if(isolatedTransport!==true||!season(currentSeason)||![verifyUnblindedProof,mintCapability,commitRedemption].every(f=>typeof f==='function'))return result(503,'unavailable');
 try{
  // Separate service, verification and storage. No school/answer input.
  const proof=await verifyUnblindedProof({proof:body.proof,season:currentSeason});
  if(!exact(proof,['valid','nullifier','season'])||proof.valid!==true||proof.season!==currentSeason||!hash(proof.nullifier))return result(403,'proof_denied');
  const cap=await mintCapability({season:currentSeason});
  if(!exact(cap,['token','digest'])||!opaque(cap.token)||!hash(cap.digest)||cap.digest===proof.nullifier)return result(503,'unavailable');
  const saved=await commitRedemption({proofNullifier:proof.nullifier,capabilityDigest:cap.digest,season:currentSeason,scope:'mbti:explore'});
  if(saved==='used')return result(409,'already_used');
  if(saved!=='accepted')return result(503,'unavailable');
  return result(200,'granted',{capability:cap.token,scope:'mbti:explore',season:currentSeason});
 }catch{return result(503,'unavailable')}
}

export function effectiveDisplayLevel(base,entitlement){
 if(![0,1,2,3].includes(base))return null;
 return base<2&&entitlement===true?base+0.5:base;
}

export async function readTypeList({body,capability,currentSeason,isolatedTransport,readAuthorizedPage}={}){
 if(!exact(body,['action','type','page'])||body.action!=='list'||!type(body.type)||!Number.isInteger(body.page)||body.page<1||body.page>750)return result(400,'invalid_request');
 if(!opaque(capability))return result(403,'capability_required');
 if(isolatedTransport!==true||!season(currentSeason)||typeof readAuthorizedPage!=='function')return result(503,'unavailable');
 try{
  const raw=await readAuthorizedPage({capability,season:currentSeason,scope:'mbti:explore',type:body.type,page:body.page,limit:20});
  if(raw?.status==='denied')return result(403,'capability_required');
  if(!plain(raw)||raw.status!=='ready'||raw.current!==true||raw.authorized!==true||raw.season!==currentSeason||raw.type!==body.type||raw.page!==body.page||!Number.isInteger(raw.total)||raw.total<0||raw.total>15000||!Array.isArray(raw.rows)||raw.rows.length!==Math.min(20,Math.max(0,raw.total-(body.page-1)*20)))return result(503,'unavailable');
  const seen=new Set(),rows=[];
  for(const r of raw.rows){
   if(!plain(r)||!id(r.schoolId)||seen.has(r.schoolId)||r.type!==body.type||r.current!==true||r.listApproved!==true||r.revoked!==false||r.held!==false)return result(503,'unavailable');
   seen.add(r.schoolId);rows.push({schoolId:r.schoolId,type:r.type});
  }
  return result(200,'ready',{type:body.type,page:body.page,total:raw.total,rows});
 }catch{return result(503,'unavailable')}
}
