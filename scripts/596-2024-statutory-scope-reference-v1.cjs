'use strict';
// Offline reference, only for 2024-10-08. Legal scope is NOT school identity,
// historical address evidence or an authorization to fill nulls/publish.
const DATE='2024-10-08';
const rows=[
 ['광주광역시동부교육지원청','광주광역시',['동구','북구'],1],
 ['광주광역시서부교육지원청','광주광역시',['서구','남구','광산구'],1],
 ['강원특별자치도강릉교육지원청','강원특별자치도',['강릉시'],2],
 ...['순천시','나주시','여수시','광양시','목포시','담양군','곡성군','구례군','고흥군','보성군','화순군','장흥군','강진군','해남군','영암군','무안군','함평군','영광군','장성군','완도군','진도군','신안군'].map((d,i)=>['전라남도'+d.slice(0,-1)+'교육지원청','전라남도',[d],i<2?3:4]),
 ['경상남도창원교육지원청','경상남도',['창원시'],5]
];
const byName=new Map(rows.map(([name,province,areas,page])=>[name,Object.freeze({name,province,areas:Object.freeze(areas),page})]));
function referenceFor(date,name){
 return date===DATE&&typeof name==='string' ? byName.get(name)||null : null;
}
function checkScope({date,office,province,municipality}={}){
 const ref=referenceFor(date,office);
 const status=!ref?'UNVERIFIED_REFERENCE':typeof province!=='string'||typeof municipality!=='string'||!province||!municipality?'MISSING_HISTORICAL_LOCATION':ref.province===province&&ref.areas.includes(municipality)?'LEGAL_SCOPE_MATCH_ONLY':'LEGAL_SCOPE_CONFLICT';
 return Object.freeze({status,schoolIdentityVerified:false,historicalSchoolLocationVerified:false,comparisonEnabled:false,productionReady:false});
}
function auditTriage(evidence){
 if(evidence?.year!==2024||!Array.isArray(evidence.pairs)||!Array.isArray(evidence.missing))throw Error('INVALID_EVIDENCE');
 let knownOldLabel=0,unknownOldLabel=0,unresolvedMissing=0;
 const seen=new Set();
 for(const row of evidence.pairs){
  if(!Array.isArray(row)||row.length!==3||typeof row[0]!=='string'||typeof row[1]!=='string'||row[0]===row[1]||!Number.isSafeInteger(row[2])||row[2]<=0)throw Error('INVALID_PAIR');
  const [old,now,n]=row,k=JSON.stringify([old,now]);if(seen.has(k))throw Error('DUPLICATE_PAIR');seen.add(k);
  const canonical=old==='창원교육지원청'?'경상남도창원교육지원청':old;
  if(referenceFor(DATE,canonical))knownOldLabel+=n;else unknownOldLabel+=n;
 }
 seen.clear();
 for(const row of evidence.missing){
  if(!Array.isArray(row)||row.length!==4||!row.slice(0,3).every(x=>typeof x==='string'&&x.length>0)||!Number.isSafeInteger(row[3])||row[3]<=0)throw Error('INVALID_MISSING');
  const k=JSON.stringify(row.slice(0,3));if(seen.has(k))throw Error('DUPLICATE_MISSING');seen.add(k);unresolvedMissing+=row[3];
 }
 if(!Number.isSafeInteger(evidence.same)||evidence.same<0||!Number.isSafeInteger(evidence.cohort)||knownOldLabel+unknownOldLabel+unresolvedMissing+evidence.same!==evidence.cohort)throw Error('COHORT_MISMATCH');
 return Object.freeze({referenceCount:byName.size,knownOldLabel,unknownOldLabel,unresolvedMissing,schoolIdentityVerified:false,historicalSchoolLocationVerified:false,comparisonEnabled:false,productionReady:false});
}
module.exports={DATE,referenceFor,checkScope,auditTriage};
