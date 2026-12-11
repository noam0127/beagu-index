import {auditSchoolStaff} from "../lib/school-worldcup-public-staff-audit-v1.mjs";
function runTests(fn){
 const mk=(id,name="가상초",closed="N",suspended="N",est="공립")=>[id,name,"가상교육청","가상지원청","가상",est,"N",closed,suspended];
 const raw=(id,name="가상초",est="공립")=>[id,name,2,est,"N",null];
 const base=(left,staff,states,right,rawStaff)=>{
   const p=(header,rows,modified)=>({values:[header,...rows],modified,firstRow:1,lastRow:rows.length+3});
   return {identity:p(["공시코드","학교명","시도교육청","교육지원청","지역","설립구분","분교","폐교","휴교"],left,"a"),staff:p(["교원총계","남교원","여교원","휴직교원"],staff,"a"),state:p(["공시교원자료상태"],states,"a"),rawIdentity:p(["정보공시 학교코드","학교명","학교급코드","설립구분","제외여부","제외사유"],right,"b"),rawStaff:p(["총계(남)","총계(여)","총계(휴직교원)","총계(계)"],rawStaff,"b")};
 };
 const u="S000000001",v="S000000002",w="S000000003",x="S000000004",y="S000000005",z="S000000006";
 const valid=base([mk(u),mk(v,"폐교","Y"),mk(w,"휴교","N","Y"),mk(x,"중복","Y","Y"),mk(y,"운영"),mk(z,"불명","?")],[[12,5,7,1],[],[],[],[],[]],[["MATCHED"],["MISSING"],["MISSING"],["MISSING"],["MISSING"],["MISSING"]],[raw(u)],[[5,7,1,12]]);
 let n=0;const ok=(v,m)=>{if(!v)throw Error(m);n++;};const throws=(f,m)=>{let did=false;try{f()}catch{did=true}ok(did,m);};
 let r=fn(valid);ok(r.comparable===1,"one comparable");ok(r.equalAll===1,"reordered columns");ok(r.onlyMerged===5,"unlinked count");for(const k of ["closedOnly","suspendedOnly","both","neither","unknown"])ok(r.unlinkedStatus[k]===1,k);ok(r.matchingRate===1,"rate");ok(r.approvedMembership===null&&!r.schoolPopulationConfirmed&&!r.historicalIdentityConfirmed,"research only");ok(!JSON.stringify(r).includes(u),"no school id");
 const copy=()=>JSON.parse(JSON.stringify(valid));
 let q=copy();q.rawStaff.values[1][3]=11;r=fn(q);ok(r.mismatch.total===1&&r.mismatchAll===1,"mismatch");
 q=copy();q.rawStaff.values[1][0]=null;r=fn(q);ok(r.invalidCounts===1&&r.matchingRate===null,"no missing as zero");
 q=copy();q.rawIdentity.values[1][0]="B000000001";r=fn(q);ok(r.invalidCodes.raw===1&&r.comparable===0,"namespace distinct");
 q=copy();q.rawIdentity.values[1][1]="동명이교";ok(fn(q).identityMismatch===1,"name mismatch");
 q=copy();q.rawIdentity.values[1][3]="사립";ok(fn(q).identityMismatch===1,"establishment mismatch");
 q=copy();q.rawIdentity.values[1][4]="Y";ok(fn(q).sourceStateMismatch===1,"excluded");
 q=copy();q.rawIdentity.values[1][2]=3;ok(fn(q).sourceStateMismatch===1,"not elementary");
 q=copy();q.identity.values[1][7]="Y";ok(fn(q).matchedButInactive===1,"matched inactive");
 q=copy();q.state.values[2][0]="MATCHED";ok(fn(q).matchedWithoutRaw===1,"status mismatch");
 q=copy();q.identity.values[2][0]=u;ok(fn(q).duplicateConflict===1&&fn(q).comparable===0,"duplicate");
 q=copy();q.staff.values[0][0]="다른 항목";throws(()=>fn(q),"schema");
 q=copy();q.staff.modified="changed";throws(()=>fn(q),"modified");
 q=copy();q.state.values.pop();throws(()=>fn(q),"truncation mismatch");
 q=copy();q.staff.lastRow++;throws(()=>fn(q),"range mismatch");
 return n;
}
console.log("PASS",runTests(auditSchoolStaff));
