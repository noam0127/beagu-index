"use strict";
const {planPeopleQueries}=require("../scripts/596-edugraph-detail-query-plan-v1.cjs");
const prior=require("../docs/596-committee-identity-run104.json");
function runTests(plan,prior){
 let n=0;
 function equal(a,b){n++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error("assert "+n+": "+JSON.stringify(a)+" != "+JSON.stringify(b));}
 function throws(fn){n++;try{fn()}catch(e){if(e.message==="INVALID_EDUGRAPH_CONSUMER_CONTEXT")return;throw e}throw Error("expected reject "+n)}
 const at="2026-12-12",ctx=(unit,bindings=[])=>({unit,entityId:"fixture",asOf:at,bindings});
 const b=(kind,ids,status="VERIFIED_COMPLETE")=>({kind,ids,status,asOf:at,entityId:"fixture"});
 const roles=x=>x.groups.map(g=>g.role);
 equal(roles(plan(ctx("nation"))),["president","education_minister","national_education_member","assembly_education_member"]);
 equal(roles(plan(ctx("province"))),["province_head","superintendent","province_education_committee_member"]);
 equal(roles(plan(ctx("education_office"))),["district_head","education_office_head","superintendent","district_education_committee_member"]);
 equal(roles(plan(ctx("school"))),["national_member","education_office_head"]);
 const nation=plan(ctx("nation",[b("nation",["nat"])]));equal(nation.groups.flatMap(g=>g.queries).length,4);equal(nation.scopeResolutionComplete,true);equal(nation.publishable,false);
 const prov=plan(ctx("province",[b("province",["prov"])]));equal(prov.groups.flatMap(g=>g.queries).length,3);
 const office=plan(ctx("education_office",[b("municipality",["z","a"]),b("province",["prov"]),b("education_office",["office"])]));
 equal(office.groups.flatMap(g=>g.queries).length,6);equal(office.groups[0].queries.map(q=>q.jurisdictionId),["a","z"]);equal(office.groups[3].queries.map(q=>q.jurisdictionId),["a","z"]);equal(office.scopeResolutionComplete,true);
 const school=plan(ctx("school",[b("assembly_constituency",["seat"]),b("education_office",["office"])]));equal(school.groups[0].queries[0],{role:"national_member",jurisdictionId:"seat",asOf:at,verification:"OFFICIAL_ONLY",representation:"DISTRICT_ONLY"});equal(school.groups[1].queries[0].jurisdictionId,"office");equal(school.groups.length,2);equal(school.publishable,false);
 const unresolved=plan(ctx("school",[b("education_office",["office"])]));equal(unresolved.groups[0].status,"UNCONFIRMED");equal(unresolved.groups[0].queries,[]);equal(unresolved.scopeResolutionComplete,false);
 const na=plan(ctx("school",[b("assembly_constituency",[],"NOT_APPLICABLE"),b("education_office",["office"])]));equal(na.groups[0].status,"NOT_APPLICABLE");equal(na.groups[0].queries,[]);equal(na.scopeResolutionComplete,true);equal(na.publishable,false);
 equal(plan(ctx("nation",[b("nation",[],"UNCONFIRMED")])).groups.every(g=>g.status==="UNCONFIRMED"&&g.queries.length===0),true);
 throws(()=>plan(ctx("school",[b("province",["prov"])])));
 throws(()=>plan(ctx("school",[b("assembly_constituency",["a","b"])])));
 throws(()=>plan(ctx("education_office",[b("municipality",["a","a"])])));
 throws(()=>plan(ctx("school",[b("education_office",["office"]),b("education_office",["office"])])));
 throws(()=>plan(ctx("school",[b("education_office",[])])));
 throws(()=>plan(ctx("school",[b("education_office",["x"],"UNCONFIRMED")])));
 throws(()=>plan(ctx("school",[{...b("education_office",["office"]),asOf:"2025-12-12"}])));
 throws(()=>plan(ctx("school",[{...b("education_office",["office"]),entityId:"other"}])));
 throws(()=>plan({...ctx("school"),asOf:"2026-02-30"}));
 throws(()=>plan({...ctx("school"),metric:"restricted"}));
 throws(()=>plan(ctx("school",[{...b("education_office",["office"]),schoolName:"유천초"}])));
 throws(()=>plan(ctx("school",[b("education_office",["bad space"])])));
 throws(()=>plan(ctx("school",[b("education_office",["office"],"GUESS")])));
 throws(()=>plan(ctx("school",prior.rows)));
 equal(prior.rows.length,16);
 const pilot=plan({unit:"school",entityId:"pilot-yucheon-unresolved",asOf:at,bindings:[]});
 equal(pilot.groups.map(g=>g.status),["UNCONFIRMED","UNCONFIRMED"]);equal(pilot.groups.flatMap(g=>g.queries),[]);equal(pilot.publishable,false);
 return n;
}
console.log("DEV-0596 assertions:",runTests(planPeopleQueries,prior));
