/* v1.23.10/11 isolated honor core: consumes authorized snapshots only. */
(function(root){'use strict';root.BeaguHonorCore=(function makeHonorCore(){
 const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
 function participation(record,policy){
  if(!record||!idOK(record.schoolId)||record.scope!=="verified_complete_visible_years"||record.level!==policy?.level||![0,1,2].includes(policy.level))return null;
  const all=policy.completedOrActiveYears,visible=policy.visibleYears;
  if(!Array.isArray(all)||!all.length||!Array.isArray(visible)||new Set(all).size!==all.length||new Set(visible).size!==visible.length||all.some(y=>!Number.isInteger(y)||y<2023)||visible.some(y=>!all.includes(y))||!Array.isArray(record.years)||record.years.some(y=>!visible.includes(y)))return null;
  if(policy.level<2&&visible.some(y=>y>=2026))return null;
  const years=[...new Set(record.years)].sort((a,b)=>a-b),n=years.length,complete=all.length===visible.length&&all.every(y=>visible.includes(y));
  const full=complete&&n===all.length;
  const points=complete?(full?100:n===0?0:n===1?10:n===2?30:n===3?60:Math.min(90,60+(n-3)*10)):null;
  return {years,count:n,full,complete,points,label:n?(full?"전회 참여":complete?n+"회 참여":"공개 기록 "+n+"회"):""};
 }
 return Object.freeze({idOK,participation});
})();})(globalThis);
