/* #596: dated public office/party jurisdiction data. Never infer a party from election results,
 * infer a district from school names, or accept an unverified date. Public basics only.
 * end_exclusive uses YYYY-MM-DD; checked_through is inclusive. */
function createPublicOfficeIndex(snapshot, metrics) {
  "use strict";
  const roles=Object.freeze({national_member:"국회의원",province_head:"광역단체장",district_head:"기초단체장",province_member:"광역의원",district_member:"기초의원"});
  const allRoles=new Set([...Object.keys(roles),"president","education_minister","national_education_member","assembly_education_member","superintendent","education_office_head"]);
  const keys=new Set(["student_count","teacher_total","male_teacher_ratio","second_grade_teacher_ratio"]);
  const nonempty=s=>typeof s==="string"&&s.trim()===s&&s.length>0;
  const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const source=s=>typeof s==="string"&&/^https:\/\/[^\s]+$/.test(s);
  const schoolId=s=>typeof s==="string"&&/^[A-Z0-9]{7}$/.test(s);
  const inside=(d,r)=>r.start<=d&&(r.end_exclusive===null||d<r.end_exclusive);
  const range=r=>date(r.start)&&(r.end_exclusive===null||date(r.end_exclusive)&&r.start<r.end_exclusive);
  const overlap=(a,b)=>(a.end_exclusive===null||b.start<a.end_exclusive)&&(b.end_exclusive===null||a.start<b.end_exclusive);
  const endWithin=(a,b)=>b.end_exclusive===null||a.end_exclusive!==null&&a.end_exclusive<=b.end_exclusive;
  const fail=code=>{throw Error(code);};
  // Public projection accepts only named fields. Unknown fields (including private contacts,
  // credentials, responses or arbitrary payloads) fail closed instead of being copied into memory.
  const fields=(x,allowed)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
  if(!fields(snapshot,["schema_version","scope","checked_through","notes","terms","affiliations","boundaries","seat_scopes","observations"])||snapshot.notes!==undefined&&(!Array.isArray(snapshot.notes)||snapshot.notes.some(n=>typeof n!=="string"))||snapshot.seat_scopes!==undefined&&!Array.isArray(snapshot.seat_scopes)||snapshot.observations!==undefined&&!Array.isArray(snapshot.observations)||snapshot.schema_version!==1||!date(snapshot.checked_through)||snapshot.scope!=="PILOT_PARTIAL"||!Array.isArray(snapshot.terms)||!Array.isArray(snapshot.affiliations)||!Array.isArray(snapshot.boundaries))fail("INVALID_OFFICE_SNAPSHOT");
  const through=snapshot.checked_through,terms=new Map(),bySeat=new Map(),aff=new Map(),boundaries=new Map();
  for(const t of snapshot.terms){
    if(!fields(t,["id","seat_id","role","name","office_label","start","end_exclusive","status","source","checked_at","occupancy","confirmation_source","authority_suspended_on","termination_event_on","transition_note"])||!nonempty(t.id)||terms.has(t.id)||!nonempty(t.seat_id)||!allRoles.has(t.role)||!["INCUMBENT","ACTING","VACANT"].includes(t.occupancy)||(t.occupancy==="VACANT"?t.name!==null:!nonempty(t.name))||!nonempty(t.office_label)||!range(t)||t.start>through||!source(t.source)||!date(t.checked_at)||t.checked_at>through||t.checked_at<t.start||!(t.status==="OFFICIAL_VERIFIED"||t.status==="REPORTED_OFFICIAL_EVENT_VERIFIED"&&t.role==="superintendent"&&source(t.confirmation_source)))fail("INVALID_OFFICE_TERM");
    if(t.transition_note!==undefined&&(t.role!=="superintendent"||!nonempty(t.transition_note)||t.transition_note.length>250))fail("INVALID_TRANSITION_NOTE");
    if(t.authority_suspended_on!==undefined||t.termination_event_on!==undefined){
      if(t.role!=="president"||t.occupancy!=="INCUMBENT"||!date(t.authority_suspended_on)||!date(t.termination_event_on)||t.authority_suspended_on<t.start||t.authority_suspended_on>t.termination_event_on||t.termination_event_on>t.checked_at||t.end_exclusive!==new Date(Date.parse(t.termination_event_on)+86400000).toISOString().slice(0,10))fail("INVALID_AUTHORITY_TRANSITION");
    }
    const peers=bySeat.get(t.seat_id)||[];
    if(peers.some(p=>p.role!==t.role||overlap(p,t)))fail("OVERLAPPING_OFFICE_TERMS");
    const copy=Object.freeze({...t});terms.set(t.id,copy);bySeat.set(t.seat_id,[...peers,copy]);
  }
  for(const a of snapshot.affiliations){
    if(!fields(a,["term_id","party_id","party_label","start","end_exclusive","status","source","checked_at"]))fail("INVALID_PARTY_AFFILIATION");
    const t=terms.get(a.term_id);
    if(!t||t.occupancy!=="INCUMBENT"||!Object.hasOwn(roles,t.role)||!nonempty(a.party_id)||!nonempty(a.party_label)||!range(a)||a.start<t.start||!endWithin(a,t)||!date(a.checked_at)||a.checked_at>through||a.checked_at<a.start||!source(a.source)||a.status!=="OFFICIAL_MEMBERSHIP_VERIFIED")fail("INVALID_PARTY_AFFILIATION");
    const peers=aff.get(a.term_id)||[];
    if(peers.some(p=>overlap(p,a)))fail("OVERLAPPING_PARTY_AFFILIATION");
    aff.set(a.term_id,[...peers,Object.freeze({...a})]);
  }
  const regionSignatures=new Map();
  for(const b of snapshot.boundaries){
    if(!fields(b,["seat_id","as_of","region_id","region_label","source","checked_at","status","school_ids"])||!nonempty(b.seat_id)||!bySeat.has(b.seat_id)||!Object.hasOwn(roles,bySeat.get(b.seat_id)[0].role)||!date(b.as_of)||b.as_of>through||!nonempty(b.region_id)||!nonempty(b.region_label)||!source(b.source)||!date(b.checked_at)||b.checked_at<b.as_of||b.checked_at>through||b.status!=="OFFICIAL_BOUNDARY_SCHOOL_MAP_VERIFIED"||!Array.isArray(b.school_ids)||!b.school_ids.length||b.school_ids.some(id=>!schoolId(id)||!metrics.school(id))||new Set(b.school_ids).size!==b.school_ids.length)fail("INVALID_ELECTORAL_BOUNDARY");
    const key=JSON.stringify([b.seat_id,b.as_of]);
    if(boundaries.has(key))fail("DUPLICATE_ELECTORAL_BOUNDARY");
    // The same role/date/region must denote exactly one verified school set,
    // regardless of the seat's party. Different regions may legitimately overlap.
    const regionKey=JSON.stringify([bySeat.get(b.seat_id)[0].role,b.as_of,b.region_id]);
    const regionSignature=JSON.stringify([b.region_label,[...b.school_ids].sort()]);
    if(regionSignatures.has(regionKey)&&regionSignatures.get(regionKey)!==regionSignature)fail("CONFLICTING_ELECTORAL_REGION_MAP");
    regionSignatures.set(regionKey,regionSignature);
    boundaries.set(key,Object.freeze({...b,school_ids:Object.freeze([...b.school_ids])}));
  }
  // Current directory association only: past school boundaries are deliberately not inferred.
  const scopes=new Map();
  for(const q of snapshot.seat_scopes??[]){
    if(!fields(q,["seat_id","province","office","nationwide","directory_provinces"])||!bySeat.has(q.seat_id)||scopes.has(q.seat_id))fail("INVALID_OFFICE_SCOPE");
    // Current school directory geography does not establish a legal electoral constituency.
    // These roles require a dated, independently verified boundary for any school association.
    if(["national_member","province_member","district_member","district_head"].includes(bySeat.get(q.seat_id)[0].role))fail("UNVERIFIED_ELECTORAL_SCOPE");
    // An education-office head must never be attached to every school in a province.
    if(bySeat.get(q.seat_id)[0].role==="education_office_head"&&(!nonempty(q.office)||q.office==="교육부"||!nonempty(q.province)||q.nationwide===true||q.directory_provinces!==undefined))fail("INVALID_OFFICE_SCOPE");
    if(q.nationwide===true){
      if(q.province!==null||q.office!==null||!["president","education_minister","national_education_member","assembly_education_member"].includes(bySeat.get(q.seat_id)[0].role))fail("INVALID_OFFICE_SCOPE");
    }else if(q.directory_provinces!==undefined){
      if(q.province!==null||q.office!==null||bySeat.get(q.seat_id)[0].role!=="superintendent"||!Array.isArray(q.directory_provinces)||q.directory_provinces.length!==2||!q.directory_provinces.includes("광주")||!q.directory_provinces.includes("전남")||bySeat.get(q.seat_id).some(t=>t.start<"2026-07-01"))fail("INVALID_OFFICE_SCOPE");
    }else if(!nonempty(q.province)||(q.office!==null&&!nonempty(q.office)))fail("INVALID_OFFICE_SCOPE");
    scopes.set(q.seat_id,Object.freeze({...q,...(q.directory_provinces?{directory_provinces:Object.freeze([...q.directory_provinces])}:{})}));
  }
  // Exact-day official observations never imply a start/end date or party membership.
  const observations=[],observationIds=new Set(),observationKeys=new Set();
  const regionalCodes=new Set(["서울","전남","광주","부산","대구","인천","대전","울산","세종","경기","강원","충북","충남","전북","경북","경남","제주"]);
  for(const o of snapshot.observations??[]){
    if(!fields(o,["id","role","name","office_label","occupancy","observed_on","source","checked_at","status","directory_provinces","evidence_basis","directory_office"])||!nonempty(o.id)||observationIds.has(o.id)||!["president","education_minister","national_education_member","assembly_education_member","superintendent","education_office_head"].includes(o.role)||!nonempty(o.name)||!nonempty(o.office_label)||!["INCUMBENT","ACTING"].includes(o.occupancy)||!date(o.observed_on)||o.observed_on>through||!date(o.checked_at)||o.checked_at<o.observed_on||o.checked_at>through||!source(o.source)||o.status!=="OFFICIAL_DAY_VERIFIED")fail("INVALID_OFFICE_OBSERVATION");
    const officeLocal=o.role==="education_office_head", local=o.role==="superintendent"||officeLocal;
    if(local){
      const p=o.directory_provinces;
      if(!Array.isArray(p)||!p.length||p.some(x=>!regionalCodes.has(x))||new Set(p).size!==p.length||p.length>2||p.length===2&&!(p.includes("전남")&&p.includes("광주")))fail("INVALID_REGIONAL_OBSERVATION");
      if(officeLocal){
        if(p.length!==1||!nonempty(o.directory_office)||o.directory_office==="교육부"||o.evidence_basis!=="OFFICIAL_DATED_RECORD"||o.observed_on<"2023-01-01")fail("INVALID_REGIONAL_OBSERVATION");
      }else if(o.directory_office!==undefined)fail("INVALID_REGIONAL_OBSERVATION");
      if(o.evidence_basis==="OFFICIAL_ROSTER_RETRIEVAL"){
        if(o.occupancy!=="INCUMBENT"||o.observed_on!==o.checked_at||o.observed_on.slice(0,4)!=="2026")fail("INVALID_REGIONAL_OBSERVATION");
      }else if(o.evidence_basis==="OFFICIAL_DATED_RECORD"){
        if(p.length!==1||o.observed_on<"2023-01-01")fail("INVALID_REGIONAL_OBSERVATION");
      }else fail("INVALID_REGIONAL_OBSERVATION");
      if(observations.some(x=>x.role===o.role&&x.observed_on===o.observed_on&&x.directory_provinces.some(c=>p.includes(c))&&(!officeLocal||x.directory_office===o.directory_office)))fail("OVERLAPPING_REGIONAL_OBSERVATION");
    }else if(o.directory_provinces!==undefined||o.directory_office!==undefined||o.evidence_basis!==undefined)fail("INVALID_REGIONAL_OBSERVATION");
    const key=JSON.stringify([o.role,o.name,o.occupancy,o.observed_on,...(officeLocal?[o.directory_provinces[0],o.directory_office]:[])]);
    if(observationKeys.has(key))fail("DUPLICATE_OFFICE_OBSERVATION");
    observationIds.add(o.id);observationKeys.add(key);observations.push(Object.freeze({...o,...(local?{directory_provinces:Object.freeze([...o.directory_provinces])}:{})}));
  }
  function observationsForSchool(id,year){
    if(!Number.isInteger(year)||year<2023||year>Number(through.slice(0,4)))fail("UNSUPPORTED_OFFICE_YEAR");
    const school=metrics.school(id);if(!school)return [];
    return observations.filter(o=>o.observed_on.slice(0,4)===String(year)&&(!["superintendent","education_office_head"].includes(o.role)||!!school.office&&school.office!=="교육부"&&o.directory_provinces.includes(school.province)&&(o.role!=="education_office_head"||o.directory_office===school.office))).sort((a,b)=>a.observed_on.localeCompare(b.observed_on)||a.id.localeCompare(b.id));
  }
  function historyForSchool(id,year){
    const school=metrics.school(id);
    if(!school)return [];
    const result=[];
    for(const [seat,q] of scopes){
      if(q.nationwide!==true&&((q.directory_provinces?!q.directory_provinces.includes(school.province):q.province!==school.province)||q.office!==null&&q.office!==school.office))continue;
      for(const t of history(seat,year)){
        if(["superintendent","education_office_head"].includes(t.role)&&(!school.office||school.office==="교육부"))continue;
        const a=(aff.get(t.id)||[]).filter(a=>a.start<(year+1)+"-01-01"&&(a.end_exclusive===null||a.end_exclusive>year+"-01-01"));
        result.push({term:t,affiliations:a,scope_basis:q.nationwide===true?"NATIONAL_INSTITUTION":"CURRENT_DIRECTORY_ONLY"});
      }
    }
    return result;
  }
  function history(seat,year){
    if(!Number.isInteger(year)||year<2023||year>Number(through.slice(0,4)))fail("UNSUPPORTED_OFFICE_YEAR");
    const start=year+"-01-01",end=(year+1)+"-01-01";
    return (bySeat.get(seat)||[]).filter(t=>t.start<end&&(t.end_exclusive===null||t.end_exclusive>start)).sort((a,b)=>a.start.localeCompare(b.start));
  }
  function partyList({party_id,role,as_of,metric,year,region_id=null}){
    if(!nonempty(party_id)||!Object.hasOwn(roles,role)||!date(as_of)||as_of>through||year!==2026||as_of.slice(0,4)!==String(year)||!keys.has(metric))fail("UNSUPPORTED_PARTY_COMPARISON");
    const possible=[...terms.values()].filter(t=>t.role===role&&inside(as_of,t));
    // An open term with older evidence is not a verified incumbent on this date.
    const active=possible.filter(t=>t.checked_at>=as_of);
    const unconfirmed_term_seats=possible.length-active.length;
    const regions=new Map(),union=new Set(),allRegions=new Map(),otherPartySchools=new Set();let other_party_missing_boundary=0,unknown_affiliation=0,missing_boundary=0,verified_party_seats=0,vacant_seats=0,acting_seats=0;
    for(const t of active){
      if(t.occupancy==="VACANT"){vacant_seats++;continue;}
      if(t.occupancy==="ACTING"){acting_seats++;continue;}
      const a=(aff.get(t.id)||[]).find(a=>inside(as_of,a)&&a.checked_at>=as_of);
      if(!a){unknown_affiliation++;continue;}
      const b=boundaries.get(JSON.stringify([t.seat_id,as_of]));
      if(a.party_id!==party_id){
        if(b)for(const id of b.school_ids)otherPartySchools.add(id);
        else other_party_missing_boundary++;
        continue;
      }
      verified_party_seats++;
      if(!b){missing_boundary++;continue;}
      if(!allRegions.has(b.region_id))allRegions.set(b.region_id,{label:b.region_label,ids:new Set(),seat_memberships:0});
      const g=allRegions.get(b.region_id);
      if(g.label!==b.region_label)fail("CONFLICTING_REGION_LABEL");
      g.seat_memberships+=b.school_ids.length;
      for(const id of b.school_ids)g.ids.add(id);
    }
    if(region_id!==null&&!allRegions.has(region_id))fail("UNVERIFIED_REGION");
    for(const [id,g] of allRegions){if(region_id!==null&&id!==region_id)continue;regions.set(id,g);for(const s of g.ids)union.add(s);}
    function aggregate(ids){let sum=0,valid=0;for(const id of ids){const v=metrics.value(id,metric,year);if(typeof v==="number"&&Number.isFinite(v)){sum+=v;valid++;}}return {total:ids.size,valid,without_value:ids.size-valid,mean:valid?sum/valid:null};}
    const rows=region_id===null?[...regions].map(([key,g])=>({key,label:g.label,...aggregate(g.ids)})):[...union].map(key=>({key,label:metrics.school(key).name,...aggregate(new Set([key]))}));
    const memberships=[...regions.values()].reduce((n,g)=>n+g.ids.size,0),seatMemberships=[...regions.values()].reduce((n,g)=>n+g.seat_memberships,0);
    const definition=metrics.definition?.(metric,year)??null;
    return {metric,year,kind:"party",unit:metrics.metrics[metric],definition,metric_source_year:definition?.source_year??null,metric_source_as_of:definition?.source_as_of??null,party_id,role,as_of,scope:snapshot.scope,method:"EQUAL_SCHOOL_WEIGHT",...aggregate(union),rows:rows.sort((a,b)=>a.label.localeCompare(b.label,"ko")||a.key.localeCompare(b.key)),overlap_school_memberships:seatMemberships-union.size,cross_region_overlap:memberships-union.size,seat_school_memberships:seatMemberships,cross_party_overlap_school_count:[...union].filter(id=>otherPartySchools.has(id)).length,other_party_missing_boundary,verified_party_seats,unknown_affiliation,missing_boundary,vacant_seats,acting_seats,known_role_seats:active.length,unconfirmed_term_seats,possible_role_seats:possible.length,coverage_complete:false};
  }
  return Object.freeze({roles,history,historyForSchool,observationsForSchool,partyList,checked_through:through});
}
if(typeof module==="object"&&module.exports)module.exports=createPublicOfficeIndex;
else if(typeof window!=="undefined")window.BeaguCreatePublicOfficeIndex=createPublicOfficeIndex;
