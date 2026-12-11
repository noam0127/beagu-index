'use strict';
// DEV-0596 internal Stage 1 evidence validation. Never a publication decision.
const AS_OF='2026-12-12';
const LEGAL=Object.freeze({effective:'2026-07-30',checkedThrough:AS_OF,seats:16,source:'https://www.law.go.kr/LSW/lsInfoP.do?ancYnChk=0&chrClsCd=010202&efYd=20260730&lsiSeq=288747'});
const DATASETS=Object.freeze({members:'https://www.data.go.kr/data/15126035/openapi.do',overview:'https://www.data.go.kr/data/15126037/openapi.do',assembly:'https://www.data.go.kr/data/15126133/openapi.do'});
const official=s=>typeof s==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*assembly\.go\.kr(?:\/|$)/i.test(s);
const id=s=>typeof s==='string'&&/^[A-Z0-9]{8}$/.test(s);
function provisionalAudit(ids,asOf=AS_OF){
 if(asOf!==AS_OF||!Array.isArray(ids)||ids.some(x=>!id(x))||new Set(ids).size!==ids.length||ids.length>LEGAL.seats)throw Error('INVALID_PROVISIONAL');
 return {asOf,statutorySeats:LEGAL.seats,provisionalDistinctIds:ids.length,officialCurrentCount:null,officialVerifiedPeople:null,vacancies:null,releaseEligible:null,publicationAuthorized:false};
}
// Two independently obtained, same-day official observations: committee roster and overview.
// The upstream fetcher must attest provenance; this checks only structural consistency.
function validateCommittee(input,asOf=AS_OF){
 if(asOf!==AS_OF||!input||input.asOf!==asOf||input.committee!=='교육위원회'||input.rosterComplete!==true||!official(input.rosterSource)||!official(input.overviewSource)||input.rosterSource===input.overviewSource)throw Error('OFFICIAL_EVIDENCE_REQUIRED');
 if(input.statutorySeats!==LEGAL.seats||!Number.isInteger(input.currentCount)||input.currentCount<0||input.currentCount>LEGAL.seats||!Array.isArray(input.rows)||input.rows.length!==input.currentCount)throw Error('COUNT_MISMATCH');
 const ids=new Set();let chairs=0,secretaries=0;
 for(const x of input.rows){
  if(!x||!id(x.id)||ids.has(x.id)||x.asOf!==asOf||x.current!==true||x.committee!=='교육위원회'||typeof x.name!=='string'||!x.name.trim()||typeof x.party!=='string'||!x.party.trim()||!['chair','secretary','member'].includes(x.role)||!['district','proportional'].includes(x.seatType)||!official(x.source))throw Error('UNVERIFIED_ROW');
  if(x.seatType==='proportional'&&x.districtId!=null)throw Error('PROPORTIONAL_HAS_DISTRICT');
  // Electoral district labels may be recorded later; do not infer boundary IDs.
  if(x.districtId!=null&&(typeof x.districtId!=='string'||!x.districtId.trim()))throw Error('INVALID_DISTRICT_ID');
  ids.add(x.id);chairs+=+(x.role==='chair');secretaries+=+(x.role==='secretary');
 }
 if(chairs>1)throw Error('MULTIPLE_CHAIRS');
 // Missing chair/secretary can be genuine vacancy; never synthesize incumbents.
 return {asOf,statutorySeats:LEGAL.seats,observedCurrentCount:input.currentCount,observedVacancies:LEGAL.seats-input.currentCount,chairs,secretaries,structuralIds:[...ids].sort(),requiresSourceAuthentication:true,publicationAuthorized:false};
}
module.exports={LEGAL,DATASETS,provisionalAudit,validateCommittee};
