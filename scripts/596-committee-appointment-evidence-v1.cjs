'use strict';
// Offline cross-check only. Never turn historical observations into a current-membership projection.
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const keys=(x,allowed)=>x&&Object.keys(x).sort().join(',')===allowed.slice().sort().join(',');
function auditAppointmentEvidence(roster,events,observations,asOf){
 if(!dateOk(asOf)||!Array.isArray(roster)||!roster.length||roster.some(n=>typeof n!=='string'||!n.trim())||new Set(roster).size!==roster.length||!Array.isArray(events)||!Array.isArray(observations))throw Error('BAD_INPUT');
 const target=new Set(roster),names=new Map(),eventKeys=new Set(),obs=new Set(),latest=new Map();
 for(const e of events){
  if(!keys(e,['meetingDate','reportedAppointmentDate','session','meeting','page','sourceKind','sourceUrl','officialUrl','officialOriginalVerified','names'])||!dateOk(e.meetingDate)||!dateOk(e.reportedAppointmentDate)||e.reportedAppointmentDate>e.meetingDate||e.meetingDate>asOf||![e.session,e.meeting,e.page].every(x=>Number.isInteger(x)&&x>0)||e.sourceKind!=='third_party_transcript_copy'||e.officialOriginalVerified!==false||!/^https:\/\/www\.scribd\.com\/document\/\d+\/$/.test(e.sourceUrl)||!/^https:\/\/record\.assembly\.go\.kr\/assembly\/viewer\/minutes\/download\/pdf\.do\?id=\d+$/.test(e.officialUrl)||!Array.isArray(e.names)||!e.names.length)throw Error('BAD_EVENT');
  const k=e.session+':'+e.meeting;if(eventKeys.has(k))throw Error('DUPLICATE_EVENT');eventKeys.add(k);
  for(const name of e.names){if(!target.has(name)||names.has(name))throw Error('UNEXPECTED_OR_DUPLICATE_NAME');names.set(name,e.reportedAppointmentDate);}
 }
 for(const o of observations){
  if(!keys(o,['date','kind','url','name'])||!target.has(o.name)||!dateOk(o.date)||o.date>asOf||!names.has(o.name)||o.date<names.get(o.name))throw Error('BAD_OBSERVATION');
  if(o.kind==='third_party_attendance'){if(!/^https:\/\/watch\.peoplepower21\.org\/Member\?member_seq=\d+$/.test(o.url))throw Error('BAD_SOURCE');}
  else if(o.kind==='third_party_speaker_role'){if(!/^https:\/\/assembly\.datapopcorn\.ai\/minutes\/\d+\/$/.test(o.url))throw Error('BAD_SOURCE');}
  else throw Error('BAD_KIND');
  const k=o.name+':'+o.date+':'+o.kind;if(obs.has(k))throw Error('DUPLICATE_OBSERVATION');obs.add(k);if(!latest.has(o.name)||latest.get(o.name)<o.date)latest.set(o.name,o.date);
 }
 return {candidateCount:roster.length,reportedAppointmentCoverage:names.size,missing:roster.filter(n=>!names.has(n)).sort(),recentObservationCoverage:latest.size,reportedDateGroups:Object.fromEntries([...new Set(names.values())].sort().map(d=>[d,[...names.values()].filter(v=>v===d).length])),officialCurrentCount:null,officialAppointmentCount:null,officialVacancies:null,publicRows:[],publicationAuthorized:false};
}
module.exports={auditAppointmentEvidence};
