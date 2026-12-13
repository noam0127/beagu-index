import {auditProfiles2025} from "../lib/school-worldcup-profile-2025-v1.mjs";
import {buildSchoolIdentityIndex} from "../lib/school-worldcup-school-identity-v1.mjs";
let n=0;const eq=(a,b,l)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("ASSERT "+l+": "+JSON.stringify(a)+" != "+JSON.stringify(b));n++};
const regions=["경기","서울","강원","경남","광주","경북","대전","대구","부산","울산","인천","전남","전북","제주","충남","충북"];
const h=["소속 지역을 체크해주세요.",...regions.map(x=>"("+x+")  소속 지원청을 선택해 주세요"),"소속 학교를 입력해주세요."];
const row=(p,o,name,j=1)=>{const a=Array(18).fill("");a[0]=p;if(j>=0)a[j+1]=o;a[17]=name;return a};
const roster=(c,name,p,o)=>[c,name,p,o,"","","N","N","N"];
const index=buildSchoolIdentityIndex([roster("X000000001","가상초등학교","서울","북부"),roster("X000000002","다른초등학교","서울","북부"),roster("X000000003","세종가상초등학교","세종","세종")],[["0000001","X000000001","EXACT"],["0000002","X000000002","EXACT"],["0000003","X000000003","EXACT"]]);
const rows=[row("서울","북부","가상초"),row("서울","북부","가상초등학교"),row("서울","북부","다른초"),row("서울","북부","보류초"),row("세종","","세종가상초",-1),row("서울","북부","가상초",0),[]];
const copyRows=rows.map(a=>[...a]);copyRows[3]=row("서울","북부","다른초");
const identity={header:h,rows},copy={header:h,rows:copyRows};
const matching={header:["원본행","school_id","시도","지원청","학교명","매칭상태","동일ID행수","공개상태"],rows:[[2,"0000001","서울","북부","가상초","MATCHED"],[3,"0000002","서울","북부","다른초","MATCHED"],[999,"0000001","서울","북부","가상초","MATCHED"],[7,"0000001","서울","북부","가상초","MATCHED"],["2.0","0000001","서울","북부","가상초","MATCHED"],[4,"0000002","서울","북부","다른초","PENDING"]]};
const columns={
 oral:{header:"1. [조퇴 구두보고 강제여부] 조퇴 시 관리자에게 구두보고를 하는가?",rows:[["④ 안 하면 누가 하라고 시킨다(강요)"],["③ 모두 하는 편이다(자율)"],["⑤ 구두보고 없이 조퇴할 수 없다(강요)"],[],["② 나는 하지 않는데 가끔 누가 한다(자율)"]]},
 unfair:{header:"11. [비합리적 업무분장] 원칙없이 신규·저연차 교사가 고강도 업무를 맡는가?",rows:[["⑤ 힘없는 신규·저연차가 기피 업무를 당연히 맡는다"],["⑤ 힘없는 신규·저연차가 기피 업무를 당연히 맡는다"],[],[],["PRIVATE"]]},
 rest:{header:"20. [교사 휴식여건] 교내에 교사가 쉴 수 있는 곳이 있는가?",rows:[["① 학년연구실 외 다양한 공간이 있다"],["④ 연구실이 있으나 창고 수준이다"],["② 모든 학년에 연구실이 있다"]]},
 satisfaction:{header:"17. [학교 만족도] 학교 만족도는 어느 정도인가?",rows:[["① ★★★★★ (매우 만족)"],["③ ★★★☆☆"],["② ★★★★☆"],[],["⑤ ★☆☆☆☆(매우 불만족)"]]}
};
const x=auditProfiles2025({index,identity,copy,matching,columns});
eq(x.counts.rowsRead,7,"raw rows");eq(x.counts.sameIdentityRows,6,"copy agreement");eq(x.counts.sourceConflicts,1,"changed copy withheld");
eq(x.counts.candidateRows,4,"candidate rows");eq(x.counts.candidateSchools,3,"distinct schools");eq(x.counts.status.invalid_office_branch,1,"branch mismatch");eq(x.counts.status.blank,1,"blank identity");
eq(x.support,{one:2,two:1,threeToFour:0,fiveToNine:0,tenPlus:0},"support strata");
eq(x.rowReference.matchedRows,5,"verified references only");eq(x.rowReference.withinReturnedRaw,3,"range references");eq(x.rowReference.beyondReturnedRaw,1,"beyond");eq(x.rowReference.invalidReference,1,"invalid reference");eq(x.rowReference.tupleAgreement,1,"matching identity");eq(x.rowReference.tupleMismatch,1,"conflicting row reference");eq(x.rowReference.tupleUnresolved,1,"unresolved");eq(x.rowReference.usedForJoin,false,"never row join");
eq(x.fields.oral.validRows,4,"valid");eq(x.fields.oral.discordantSchools,1,"within school disagreement");eq(x.fields.oral.selectedRowShare,.5,"row weighted");eq(x.fields.oral.selectedSchoolEqualShare,.5,"equal school");
eq(x.fields.unfair.unanimousSchools,1,"exact agreement");eq(x.fields.unfair.other,1,"free text withheld");eq(x.fields.unfair.missing,1,"blank");
eq(x.fields.rest.unreturned,1,"unreturned separate");eq(x.featureCoverage,[0,0,1,1,1],"per-school coverage");
eq(x.approvedMembership,null,"no type assigned");eq(x.crossYearScore,null,"no assumed equivalence");eq(x.uniqueRespondentsVerified,false,"rows not people");
eq(JSON.stringify(x).includes("PRIVATE")||JSON.stringify(x).includes("가상초"),false,"no private output");
let rejected=false;try{auditProfiles2025({index,identity:{...identity,header:["bad"]},copy,matching,columns})}catch(e){rejected=e.message==="UNVERIFIED_IDENTITY_SOURCE"}eq(rejected,true,"header validation");
console.log("School World Cup 2025 profile audit: "+n+" assertions passed (synthetic fixtures)");
