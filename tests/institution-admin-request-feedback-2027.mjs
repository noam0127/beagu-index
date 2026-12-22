import {screenDuplicateAdminRequest,buildAdminRequestFeedback,buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from "../scripts/build-institution-reports.mjs";
function checks(){
 let n=0;const check=(v,label)=>{if(!v)throw Error(label);n++};
 const a={requestId:"R1",schoolCode:"AAAAAAA",issuerCode:"I1",purposeCode:"P1",datasetCode:"D1",definitionVersion:"V1",populationScope:"S1",periodKey:"T1",granularity:"G1",sourceRef:"F1",sourceVersion:"V1",approval:"public-approved",withdrawn:false,publicationSafe:true,independentReview:true,required:"optional",safety:"ordinary",authorityVerified:true,reusePermitted:true,dataFreshnessVerified:true,serviceContinuityVerified:true};
 const b={...a,requestId:"R2"},run=(delta={})=>screenDuplicateAdminRequest(a,{...b,...delta});
 check(run().status==="duplicate-review-candidate","candidate");
 check(run().actualDuplicate===null&&run().actualDecision===null&&run().actualSavedTime===null,"no actual decision");
 for(const [k,v] of Object.entries({withdrawn:true,approval:"pending",publicationSafe:false,independentReview:false,sourceVersion:"",schoolCode:"bad",reusePermitted:false,dataFreshnessVerified:false,serviceContinuityVerified:false,authorityVerified:false,required:"unknown",safety:"unknown",requestId:"R1"}))check(run({[k]:v}).status==="withheld",k);
 for(const k of ["purposeCode","datasetCode","definitionVersion","populationScope","periodKey","granularity","schoolCode"])check(run({[k]:k==="schoolCode"?"BBBBBBB":"different"}).status==="separate-scope",k);
 check(run({issuerCode:"I2"}).status==="coordination-review","issuer");
 check(run({required:"mandatory"}).status==="preserve-duty-review-process","mandatory");
 check(run({safety:"protected"}).status==="preserve-duty-review-process","safety");
 const p=buildAdminRequestFeedback({id:"AAAAAAA",region:"재외한국학교"});
 check(p.actualReview.status==="withheld"&&p.actualResponse===null&&p.actualResolved===null,"unmeasured");
 check(p.rule.includes("현지 운영주체")&&p.rule.includes("전송하지"),"overseas privacy");
 check(p.metrics.every(m=>m.observedNumerator===null&&m.observedDenominator===null&&m.observedValue===null),"null metrics");
 const school=adminSchoolEntries(buildAdminWorkPlan({id:"AAAAAAA",region:"경기"}));
 check(school.filter(x=>x.sourceRefs.includes("AWM7")&&x.kind==="proposal").length>=3,"school entries");
 check(!school[0].sourceRefs.includes("AWM7"),"not local official claim");
 return n;
}
console.log("admin request feedback: "+checks()+" cases passed");
