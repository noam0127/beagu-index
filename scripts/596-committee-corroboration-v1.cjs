'use strict';
// Offline only: agreement between secondary sources is not official authentication.
const AS_OF='2026-12-12';
function audit(sources, statutorySeats=16){
 if(!Array.isArray(sources)||sources.length<2||!Number.isSafeInteger(statutorySeats)||statutorySeats<1)throw Error('BAD_INPUT');
 const domains=new Set(), maps=[];
 for(const s of sources){
  const u=new URL(s.url);
  if(u.protocol!=='https:'||u.username||u.password||domains.has(u.hostname)||s.kind!=='secondary'||typeof s.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||s.date>AS_OF||!Array.isArray(s.names)||s.names.length>statutorySeats)throw Error('BAD_SOURCE');
  domains.add(u.hostname);
  const names=new Set(s.names);
  if(names.size!==s.names.length||s.names.some(n=>typeof n!=='string'||!n.trim()||n!==n.trim()))throw Error('BAD_NAMES');
  const roles=s.roles||{};
  if(Object.values(roles).some(v=>!['chair','secretary'].includes(v))||Object.keys(roles).some(n=>!names.has(n))||Object.values(roles).filter(v=>v==='chair').length>1)throw Error('BAD_ROLES');
  maps.push({names,roles});
 }
 const union=[...new Set(maps.flatMap(m=>[...m.names]))].sort();
 const intersection=union.filter(n=>maps.every(m=>m.names.has(n)));
 const conflicts=union.filter(n=>new Set(maps.map(m=>m.roles[n]).filter(Boolean)).size>1);
 const roleAgreement=union.filter(n=>!conflicts.includes(n)&&maps.filter(m=>m.roles[n]).length>=2);
 return {sourceCount:sources.length,unionCount:union.length,intersectionCount:intersection.length,disagreementCount:union.length-intersection.length,roleAgreementCount:roleAgreement.length,roleConflictCount:conflicts.length,officialCurrentCount:null,officialVacancies:null,officialVerifiedPeople:null,publicationAuthorized:false};
}
module.exports={audit};
