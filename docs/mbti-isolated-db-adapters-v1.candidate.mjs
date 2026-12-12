/* R4 review-only DB adapter factories. Connections must be physically distinct; no shared credentials, ingress or logs. Not a runtime deployable entrypoint. */
function validHash(s){return typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)}
function exact(v,ks){return v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k))}
function validSeason(s){return Number.isInteger(s)&&s>=2026&&s<=2100}
function readSingle(r,allowed){
 if(!Array.isArray(r?.rows)||r.rows.length!==1||!exact(r.rows[0],['result'])||!allowed.includes(r.rows[0].result))return null;
 return r.rows[0].result;
}
export function createSubmissionAdapter(query){
 if(typeof query!=='function')throw Error('SUBMISSION_DB_REQUIRED');
 return async v=>{
  if(!exact(v,['schoolId','questionVersion','answers','season','admissionNullifier'])||!validSeason(v.season)||typeof v.schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(v.schoolId)||v.questionVersion!=='2026-q14-q17-v1.2'||!Array.isArray(v.answers)||v.answers.length!==4||!v.answers.every(a=>Number.isInteger(a)&&a>=0&&a<=5)||!validHash(v.admissionNullifier))return 'unavailable';
  try{return readSingle(await query('SELECT mbti_submission_private.commit_aggregate($1::integer,$2::text,$3::text,$4::smallint[],$5::text) AS result',[v.season,v.schoolId,v.questionVersion,[...v.answers],v.admissionNullifier]),['accepted','used','not_open'])??'unavailable'}catch{return 'unavailable'}
 };
}

export function createRedemptionAdapter(query){
 if(typeof query!=='function')throw Error('REDEMPTION_DB_REQUIRED');
 return Object.freeze({
  commitRedemption:async v=>{
   if(!exact(v,['proofNullifier','capabilityDigest','season','scope'])||!validSeason(v.season)||v.scope!=='mbti:explore'||!validHash(v.proofNullifier)||!validHash(v.capabilityDigest)||v.proofNullifier===v.capabilityDigest)return 'unavailable';
   try{return readSingle(await query('SELECT mbti_redemption_private.commit_redemption($1::integer,$2::text,$3::text,$4::text) AS result',[v.season,v.proofNullifier,v.capabilityDigest,v.scope]),['accepted','used'])??'unavailable'}catch{return 'unavailable'}
  },
  checkCapability:async v=>{
   if(!exact(v,['capabilityDigest','season','scope'])||!validSeason(v.season)||v.scope!=='mbti:explore'||!validHash(v.capabilityDigest))return false;
   try{return readSingle(await query('SELECT mbti_redemption_private.check_capability($1::integer,$2::text,$3::text) AS result',[v.season,v.capabilityDigest,v.scope]),[true,false])===true}catch{return false}
  }
 });
}
