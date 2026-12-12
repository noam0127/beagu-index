'use strict';
// DEV-0596 staged public projection. Only explicitly reviewed rows from one
// exact working ledger. Do not deploy the working ledger or its notes.
const {createHash}=require('node:crypto');
const SOURCE_BLOB='3a7d35e0777589874cff95fdaaaaab69c7605856';
const TERM_IDS=Object.freeze(["kr-president-20","kr-president-21","gw-governor-39","gn-office-28"]);
const OBS_IDS=Object.freeze(["moe-20250912","moe-20261116","moe-20261126","moe-20261207","moe-lee-2024-09-11","moe-lee-2025-01-13","moe-lee-2025-05-28","kr-acting-20241214","kr-acting-20241227","kr-acting-20250324","kr-acting-20250501","kr-acting-20250502","kr-acting-20250528","kr-acting-20250404","nec-2026-08-05-0","nec-2025-12-23-chair","bs-acting-2024-12-23","bs-acting-2025-02-26","dj-east-dated-2025-07-15","dj-west-dated-2025-07-15","dj-east-dated-2026-01-29","dj-west-dated-2026-01-29","dj-east-dated-2026-09-08","dj-west-dated-2026-09-08"]);
function gitBlob(raw){
 if(typeof raw!=='string')throw Error('INVALID_SOURCE_TEXT');
 return createHash('sha1').update('blob '+Buffer.byteLength(raw,'utf8')+'\0','utf8').update(raw,'utf8').digest('hex');
}
function select(rows,ids){
 if(!Array.isArray(rows)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('INVALID_SOURCE_ROWS');
 const byId=new Map(rows.map(r=>[r.id,r]));
 return ids.map(id=>{const row=byId.get(id);if(!row)throw Error('REVIEWED_ID_MISSING');return {...row};});
}
function buildReviewedOfficeProjection(raw){
 if(gitBlob(raw)!==SOURCE_BLOB)throw Error('UNREVIEWED_SOURCE_BLOB');
 const s=JSON.parse(raw);
 if(s.schema_version!==1||s.scope!=='PILOT_PARTIAL'||s.terms.length!==132||s.observations.length!==66||s.affiliations.length||s.boundaries.length)throw Error('UNREVIEWED_SOURCE_SCOPE');
 const terms=select(s.terms,TERM_IDS),observations=select(s.observations,OBS_IDS);
 // Keep the dates, role, name, and verified limits. Add distinct dated start
 // and confirmation sources, using the official originals already checked.
 for(const row of terms){
  if(row.id==='gn-office-28'){
   row.confirmation_source=row.source;
   row.source='https://www.gwe.go.kr/promotion/bbs/view.do?bbsSn=55202&key=m2411225294640';
  }
 }
 const seats=new Set(terms.map(t=>t.seat_id));
 const seat_scopes=s.seat_scopes.filter(q=>seats.has(q.seat_id)).map(q=>({...q}));
 if(seat_scopes.length!==seats.size)throw Error('MISSING_REVIEWED_SCOPE');
 return {schema_version:1,scope:'PILOT_PARTIAL',checked_through:s.checked_through,
  notes:['1차 공개 검토용 선별 자료. 공식 근거를 재대조한 일부 재임구간과 날짜별 기록만 수록.','열린 종료일과 자료 확인일 이후 재임은 미확정. 날짜별 기록은 전체 임기나 하루 전체 재임을 뜻하지 않음.','현재 공개 학교 명부에 따른 지역 기관 맥락이며 과거 학교 법정 관할이나 선거구가 아님.','미확인은 공석이 아님. 정당 및 법정 선거구 연결 없음. 정치 평가·인과 추정 금지.'],
  terms,affiliations:[],boundaries:[],seat_scopes,observations};
}
function projectionText(raw){return JSON.stringify(buildReviewedOfficeProjection(raw),null,2)+'\n';}
module.exports={gitBlob,buildReviewedOfficeProjection,projectionText,SOURCE_BLOB,TERM_IDS,OBS_IDS};
