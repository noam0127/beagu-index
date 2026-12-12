'use strict';
// Internal evidence audit only. No release authorization, roster inference or school mapping.
const labels=Object.freeze(['국회 교육위원회','나머지 지역구 국회의원','나머지 비례대표 국회의원','교육감·교육장','광역·기초단체장','광역의회 교육위원회']);
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const priority=r=>{
 switch(r.role){
 case 'assembly_education_member':return 1;
 case 'national_member':return null; // no membership/committee proof in the legacy schema
 case 'superintendent':case 'education_office_head':return 4;
 case 'province_head':case 'district_head':return 5;
 case 'province_member':return null; // committee assignment not present
 default:return null;
 }
};
function audit(snapshot,asOf){
 if(!date(asOf)||!date(snapshot.checked_through)||!Array.isArray(snapshot.terms)||!Array.isArray(snapshot.observations))throw Error('INVALID_SNAPSHOT');
 const groups=Array.from({length:6},(_,i)=>({priority:i+1,label:labels[i],terms:0,observations:0,exactDayObservations:0,checkedActiveTerms:0,denominator:null,verifiedCurrentPeople:null,releaseEligible:null}));
 const deferred={terms:0,observations:0},seen=new Set();
 for(const kind of ['terms','observations'])for(const r of snapshot[kind]){
  if(typeof r.id!=='string'||!r.id||seen.has(kind+':'+r.id))throw Error('DUPLICATE_OR_MISSING_RECORD_ID');
  seen.add(kind+':'+r.id);
  if(!date(r.checked_at)||r.checked_at>snapshot.checked_through)throw Error('INVALID_CHECK_DATE');
  if(kind==='terms'&&(!date(r.start)||r.end_exclusive!==null&&(!date(r.end_exclusive)||r.start>=r.end_exclusive)))throw Error('INVALID_TERM');
  if(kind==='observations'&&(!date(r.observed_on)||r.observed_on>r.checked_at))throw Error('INVALID_OBSERVATION');
  const p=priority(r);if(p===null){deferred[kind]++;continue;}
  const g=groups[p-1];g[kind]++;
  if(kind==='observations'&&r.observed_on===asOf&&r.checked_at===asOf&&r.occupancy==='INCUMBENT'&&r.status==='OFFICIAL_DAY_VERIFIED')g.exactDayObservations++;
  if(kind==='terms'&&r.checked_at===asOf&&r.start<=asOf&&(r.end_exclusive===null||asOf<r.end_exclusive)&&r.occupancy==='INCUMBENT'&&r.status==='OFFICIAL_VERIFIED')g.checkedActiveTerms++;
 }
 return {asOf,checkedThrough:snapshot.checked_through,groups,deferred,records:seen.size,firstUnresolvedPriority:1,publicationAuthorized:false,notes:['Record counts, not unique people. No roster denominator or stable person identity in legacy schema.','Exact-day counts are evidence only; no current membership or jurisdiction inferred.','Preserve existing artifacts; no automatic selection, release, or change of historic records.']};
}
// Independent roster input, for reuse of official identity evidence (e.g. DEV-0759).
// An explicitly attested, exact-date complete education committee roster is required
// before sorting the remainder of the national parliament. This still grants no publication.
function partitionAssembly(input,asOf){
 if(!date(asOf)||!input||input.asOf!==asOf||!Number.isInteger(input.total)||!Number.isInteger(input.committeeTotal)||input.total<=0||input.committeeTotal<=0||input.committeeTotal>input.total||input.complete!==true||input.committeeComplete!==true||!Array.isArray(input.members)||input.members.length!==input.total)throw Error('INCOMPLETE_ROSTER');
 const official=s=>typeof s==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*assembly\.go\.kr(?:\/|$)/i.test(s);
 if(!official(input.rosterSource)||!official(input.committeeSource))throw Error('OFFICIAL_SOURCE_REQUIRED');
 const ids=new Set(),groups=[[],[],[]];
 for(const x of input.members){
  if(!x||typeof x.id!=='string'||!x.id.trim()||ids.has(x.id)||x.asOf!==asOf||x.current!==true||typeof x.educationCommittee!=='boolean'||!['district','proportional'].includes(x.seatType)||!official(x.source))throw Error('UNVERIFIED_MEMBER');
  if(x.seatType==='proportional'&&x.districtId!=null)throw Error('PROPORTIONAL_HAS_DISTRICT');
  if(x.seatType==='district'&&(typeof x.districtId!=='string'||!x.districtId.trim()))throw Error('DISTRICT_ID_REQUIRED');
  ids.add(x.id);groups[x.educationCommittee?0:x.seatType==='district'?1:2].push(x.id);
 }
 if(groups[0].length!==input.committeeTotal)throw Error('COMMITTEE_COUNT_MISMATCH');
 return {asOf,counts:groups.map(x=>x.length),groups:groups.map(x=>x.sort()),publicationAuthorized:false};
}
module.exports={audit,partitionAssembly,priority};
