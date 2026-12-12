'use strict';
// Offline candidate crosswalk only.
function auditCandidateCrosswalk(roster,rows,ledger,priorProfiles,asOf){
 const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const exact=(a,ks)=>a&&Object.keys(a).sort().join('|')===ks.slice().sort().join('|');
 if(!dateOk(asOf)||!Array.isArray(roster)||!roster.length||roster.some(x=>typeof x!=='string'||!x.trim())||new Set(roster).size!==roster.length||!Array.isArray(rows)||!Array.isArray(ledger?.terms)||!Array.isArray(ledger?.observations)||!Array.isArray(priorProfiles))throw Error('BAD_INPUT');
 const target=new Set(roster),names=new Set(),dept=new Set(),codes=new Set(),prior=new Map(),recordIds=new Set();
 for(const p of priorProfiles){if(p.kind==='argos'){if(prior.has(p.name))throw Error('DUPLICATE_PRIOR');prior.set(p.name,p.id);}}
 for(const row of rows){
  if(!exact(row,['name','secondaryMemberCode','argosDeptCd','profileUrl','sourceAsOf'])||!target.has(row.name)||names.has(row.name)||!/^[A-Z0-9]{8}$/.test(row.secondaryMemberCode)||!/^977\d{4}$/.test(row.argosDeptCd)||row.sourceAsOf!==null)throw Error('BAD_ROW');
  const m=typeof row.profileUrl==='string'&&row.profileUrl.match(/^https:\/\/argos\.nanet\.go\.kr\/main\/(?:mobile|personalize)\/personalizeGuest\.do\?deptCd=(977\d{4})&pageIndex=1(?:&srchkwd=)?$/);
  if(!m||m[1]!==row.argosDeptCd)throw Error('BAD_URL');
  if(dept.has(row.argosDeptCd)||codes.has(row.secondaryMemberCode))throw Error('DUPLICATE_NAMESPACE_ID');
  if(prior.has(row.name)&&prior.get(row.name)!==row.argosDeptCd)throw Error('PRIOR_ARGOS_CONFLICT');
  names.add(row.name);dept.add(row.argosDeptCd);codes.add(row.secondaryMemberCode);
 }
 const candidates=[];
 for(const [kind,records] of [['term',ledger.terms],['observation',ledger.observations]]){
  for(const record of records){
   if(typeof record.id!=='string'||!record.id||recordIds.has(record.id))throw Error('DUPLICATE_RECORD_ID');recordIds.add(record.id);
   if(!names.has(record.name)||record.role!=='assembly_education_member')continue;
   const date=kind==='term'?record.start:record.observed_on;
   if(!dateOk(date)||date>asOf)throw Error('BAD_RECORD_DATE');
   candidates.push({name:record.name,recordId:record.id,recordKind:kind,recordDate:date,matchKind:'NAME_ROLE_ONLY',canonicalPersonId:null});
  }
 }
 return {rosterCount:roster.length,profileCandidateCount:names.size,missing:roster.filter(x=>!names.has(x)),priorArgosAgreement:rows.filter(x=>prior.get(x.name)===x.argosDeptCd).length,candidates:candidates.sort((a,b)=>a.recordId.localeCompare(b.recordId)),canonicalPersonIds:[],officialCurrentCount:null,officialVacancies:null,publicRows:[],publicationAuthorized:false};
}
module.exports={auditCandidateCrosswalk};
