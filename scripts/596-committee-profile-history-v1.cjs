'use strict';
// DEV-0596 offline audit only. A 22nd-term committee history is NOT a current roster.
const prefix='https://ampos.nanet.go.kr/';
function audit(candidates, rows, secondary){
 if(!Array.isArray(candidates)||candidates.length!==16||new Set(candidates).size!==16||candidates.some(n=>typeof n!=='string'||!n.trim())||!Array.isArray(rows)||!secondary||typeof secondary!=='object')throw Error('BAD_INPUT');
 const names=new Set(), ids=new Set(), set=new Set(candidates), observed=[], outside=[], conflicts=[];
 for(const row of rows){
  if(!row||typeof row.name!=='string'||!row.name.trim()||row.name!==row.name.trim()||names.has(row.name)||row.committeeHistory22!==true||row.sourceAsOf!==null||typeof row.party!=='string'||!row.party.trim()||typeof row.district!=='string'||!row.district.trim())throw Error('BAD_ROW');
  names.add(row.name);
  if(row.kind==='individual'){
   if(typeof row.id!=='string'||!/^G[0-9]{7}$/.test(row.id)||ids.has(row.id)||row.url!==prefix+'activityCongressDetail.do?congress_no='+row.id)throw Error('BAD_ID');
   ids.add(row.id);
  }else if(row.kind==='party_page'||row.kind==='material_page'){
   const pattern=row.kind==='party_page'?/^https:\/\/ampos\.nanet\.go\.kr\/activityPartyDetail\.do\?party_no=[0-9]+$/:/^https:\/\/ampos\.nanet\.go\.kr\/materialSeminarDetail\.do\?control_no=PAMP[0-9]+$/;
   if(row.id!==null||typeof row.url!=='string'||!pattern.test(row.url))throw Error('BAD_CONTEXT');
  }else throw Error('BAD_KIND');
  if(!set.has(row.name)){outside.push(row.name);continue;}
  observed.push(row.name);
  if(!Object.hasOwn(secondary,row.name))continue;
  const s=secondary[row.name];
  if(!s||typeof s.party!=='string'||typeof s.district!=='string')throw Error('BAD_SECONDARY');
  if(s.party!==row.party)conflicts.push({name:row.name,field:'party'});
  if(s.district!==row.district)conflicts.push({name:row.name,field:'districtLabel'});
 }
 return {candidateCount:candidates.length,profileCount:rows.filter(r=>set.has(r.name)&&r.kind==='individual').length,contextCount:rows.filter(r=>set.has(r.name)&&r.kind!=='individual').length,observedCount:observed.length,missing:candidates.filter(n=>!names.has(n)).sort(),outsideRoster:outside.sort(),conflicts,officialCurrentCount:null,officialVacancies:null,verifiedAppointmentCount:null,publicationAuthorized:false};
}
module.exports={audit};
