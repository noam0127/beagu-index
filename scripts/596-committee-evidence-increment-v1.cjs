'use strict';
const {audit}=require('./596-committee-profile-history-v1.cjs');
// Offline evidence coverage only. A profile is not an appointment record.
function auditIncrement(roster,previous,additions,observedAt){
 if(!Array.isArray(additions)||!/^\d{4}-\d{2}-\d{2}$/.test(observedAt)||!Number.isFinite(Date.parse(observedAt))||new Date(observedAt).toISOString().slice(0,10)!==observedAt)throw Error('BAD_INPUT');
 const base=audit(roster,previous.rows,previous.secondary);
 const target=new Set(roster), old=new Map(previous.rows.filter(r=>target.has(r.name)).map(r=>[r.name,r])),covered=new Set(old.keys()),individual=new Set([...old.values()].filter(r=>r.kind==='individual').map(r=>r.name)), ids=new Map(),seen=new Set(),conflicts=[...base.conflicts];
 function id(k,v,n){const key=k+':'+v;if(ids.has(key)&&ids.get(key)!==n)throw Error('ID_COLLISION');ids.set(key,n);}
 for(const r of previous.rows)if(r.kind==='individual')id('ampos',r.id,r.name);
 for(const r of additions){
  if(!r||Object.keys(r).sort().join(',')!=='committeeEvidence,district,id,kind,name,observedAt,party,sourceAsOf,url'||!target.has(r.name)||seen.has(r.name)||r.sourceAsOf!==null||r.observedAt!==observedAt||typeof r.party!=='string'||!r.party.trim()||typeof r.district!=='string'||!r.district.trim())throw Error('BAD_ADDITION');
  seen.add(r.name);
  if(r.kind==='ampos'){if(!/^G[0-9]{7}$/.test(r.id)||r.url!=='https://ampos.nanet.go.kr/activityCongressDetail.do?congress_no='+r.id||r.committeeEvidence!=='term22_history')throw Error('BAD_AMPOS');}
  else if(r.kind==='argos'){if(!/^[0-9]{7}$/.test(r.id)||!['https://argos.nanet.go.kr/main/mobile/personalizeGuest.do?deptCd=','https://argos.nanet.go.kr/main/personalize/personalizeGuest.do?deptCd='].some(x=>r.url===x+r.id+'&pageIndex=1')||r.committeeEvidence!=='undated_profile_label')throw Error('BAD_ARGOS');}
  else throw Error('BAD_KIND');
  id(r.kind,r.id,r.name);const before=old.get(r.name);if(before)for(const field of ['party','district'])if(before[field]!==r[field])conflicts.push({name:r.name,field});
  covered.add(r.name);individual.add(r.name);
 }
 return {candidateCount:roster.length,previousCoverage:base.observedCount,newCoverage:covered.size,newlyCovered:covered.size-base.observedCount,previousIndividual:base.profileCount,individualCoverage:individual.size,missing:roster.filter(n=>!covered.has(n)).sort(),outsideRoster:base.outsideRoster,conflicts,officialCurrentCount:null,verifiedAppointmentCount:null,verifiedVacancies:null,publicationAuthorized:false};
}
module.exports={auditIncrement};
