import {simulateSupportPoolAllocation,buildSupportAllocationProtocol,assertSupportAllocationPresentation} from "../scripts/build-institution-reports.mjs";
function checks(){
 let n=0;const ck=(v,msg)=>{if(!v)throw Error("FAIL "+msg);n++};
 const keys={programmeId:"fixture",eligibilityRevision:"v1",period:"fixture-week",poolId:"pool",rosterRevision:"r1"};
 const scope={...keys,schoolIds:["AAAAAAA","BBBBBBB","CCCCCCC"],rosterVerified:true,independentlyReviewed:true};
 const pool={...keys,grossMinutes:100,travelMinutes:10,fixedMinutes:10,protectedMinutes:20,capacityVerified:true,nonoverlapVerified:true,reserveVerified:true,evidenceRevision:"fixture"};
 const row=(schoolCode,needMinutes,existingMinutes,choice="request")=>({...keys,schoolCode,needMinutes,existingMinutes,choice,eligibility:"eligible",independentlyReviewed:true,withdrawn:false,evidenceRevision:"fixture"});
 const rows=[row("AAAAAAA",60,20),row("BBBBBBB",100,20),row("CCCCCCC",100,0,"decline")];
 const run=(r=rows,p=pool,s=scope)=>simulateSupportPoolAllocation(s,r,p);
 const a=run();ck(a.status==="simulation-only"&&a.totalGapMinutes===120&&a.netCapacityMinutes===60&&a.allocation.map(x=>x.proposalMinutes).join()==="20,40","need proportion and reserve");
 ck(a.allocation.length===2,"decline excluded from requested demand");
 ck(JSON.stringify(run([...rows].reverse()))===JSON.stringify(a),"order invariant");
 ck(run(rows,{...pool,grossMinutes:200}).allocation.map(x=>x.proposalMinutes).join()==="40,80","never exceed need");
 ck(run(rows,{...pool,grossMinutes:41}).remainingMinutes===1,"fractional remainder not automatically assigned");
 ck(run(rows,{...pool,grossMinutes:39}).reason==="capacity-conflict","reserve exceeds capacity");
 ck(run(rows,{...pool,nonoverlapVerified:false}).reason==="capacity-unverified","overlapping resource");
 ck(run(rows.slice(0,2)).reason==="cohort-incomplete","missing school");
 ck(run([rows[0],rows[0],rows[2]]).reason==="cohort-unverified","duplicate school");
 ck(run([{...rows[0],withdrawn:true},...rows.slice(1)]).status==="withheld","withdrawal");
 ck(run([{...rows[0],needMinutes:null},...rows.slice(1)]).status==="withheld","missing need not zero");
 ck(run([{...rows[0],choice:"not-needed"},...rows.slice(1)]).reason==="need-conflict","contradictory need");
 ck(run([{...rows[0],period:"other"},...rows.slice(1)]).status==="withheld","mixed periods");
 ck(run(rows,pool,{...scope,rosterVerified:false}).status==="withheld","unverified roster");
 ck(run(rows,{...pool,evidenceRevision:""}).status==="withheld","capacity provenance required");
 ck(run(rows.map(r=>({...r,choice:"decline"}))).totalGapMinutes===0,"no requests not no need");
 ck(run(rows.map(r=>({...r,needMinutes:Number.MAX_SAFE_INTEGER,existingMinutes:0}))).reason==="sum-overflow","unsafe sum");
 for(const level of ["school","office","province","ministry","national"]){const p=buildSupportAllocationProtocol(level,"경북");ck(p.observedDemandMinutes===null&&p.observedCapacityMinutes===null&&p.observedAllocationMinutes===null&&p.sourceRefs.includes("DD11"),"unmeasured "+level)}
 const p=buildSupportAllocationProtocol("school","재외한국학교");ck(p.entries[0].includes("국내 배분 기준을 적용하지 않습니다"),"overseas boundary");
 const r={level:"school",region:"재외한국학교",improvementPlan:{supportResourcePlan:{allocationProtocol:p}},sections:[{heading:"공정한 지원 인력 배분과 재검토",body:[...p.entries],provenance:p.entries.map(()=>({kind:"proposal",sourceRefs:p.sourceRefs}))}]};
 assertSupportAllocationPresentation(r);ck(true,"structured presentation");
 r.sections[0].body[0]="wrong";let failed=false;try{assertSupportAllocationPresentation(r)}catch{failed=true}ck(failed,"mismatch rejected");
 return n;
}
console.log("support allocation: "+checks()+" cases passed");
