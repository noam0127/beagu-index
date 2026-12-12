import {reconcileStaffRows} from '../scripts/audit-regional-staff-links.mjs';
function test(){
 const ok={publicApproved:true,withdrawn:false,independentReview:true};
 const roster=[["7000001","가상초","서울","가상지원청","공립"],["7000002","다른초","경기","가상지원청","공립"]];
 const bridge={...ok,schoolCode:"7000001",officialCode:"S010000001",region:"서울",identityVerified:true,sourceRef:"C",sourceVersion:"v1",validFrom:"2026-01-01",validTo:"2026-12-31"};
 const a={...ok,officialCode:bridge.officialCode,region:"서울",level:"elementary",indicator:"6-가",excluded:false,latestEditionVerified:true,definitionVerified:true,scopeVerified:true,publicationSafe:true,origin:"schoolinfo",sourceRef:"A",sourceVersion:"v1",originEdition:"O1",definitionId:"D1",denominatorDefinition:"해당 공시 범위 전체",unit:"명",referenceDate:"2026-04-01",year:2026,value:20};
 const b={...a,sourceRef:"B"};let n=0;const check=(x,m)=>{if(!x)throw Error(m);n++};const run=(rows=[a,b],bridges=[bridge],r=roster)=>reconcileStaffRows(r,bridges,rows);
 check(run().value===20&&run().independentSources===1,"mirror count");
 check(run([{...a,value:0}]).value===0,"actual zero");
 for(const [patch,reason] of [[{value:21},"conflict"],[{value:null},"null"],[{excluded:true},"excluded"],[{withdrawn:true},"withdrawn"],[{latestEditionVerified:false},"stale"],[{publicationSafe:false},"privacy"],[{definitionId:"D2"},"definition"],[{originEdition:"O2"},"edition"],[{referenceDate:"2026-02-30"},"date"],[{region:"경기"},"region"],[{indicator:"6-나-1"},"wrong metric"],[{origin:"unknown"},"origin"],[{denominatorDefinition:"다른 범위"},"scope"]])check(run([a,{...b,...patch}]).status==="withheld",reason);
 check(run([a,a]).status==="withheld","duplicate");
 check(run([a],[]).status==="withheld","missing bridge");
 check(run([a],[{...bridge,identityVerified:false}]).status==="withheld","unverified bridge");
 check(run([a],[bridge,{...bridge,schoolCode:"7000002",region:"경기"}]).status==="withheld","ambiguous bridge");
 check(run([a],[{...bridge,validTo:"2026-03-31"}]).status==="withheld","expired bridge");
 check(run([a],[bridge],[roster[0],roster[0]]).status==="withheld","duplicate roster");
 return n;
}
console.log('regional staff links: '+test()+' cases passed');
