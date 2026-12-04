/* v1.23.10/11 isolated honor core: consumes authorized snapshots only. */
(function(root){'use strict';root.BeaguHonorCore=(function makeHonorCore(){
 const categories=["total","volleyFastest","volleyScore","runScore"];
 const labels={total:"누적포인트 TOP10",volleyFastest:"배구 최단시간",volleyScore:"배구 최고포인트",runScore:"교직생활 최고포인트"};
 const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
 const rankOK=n=>Number.isSafeInteger(n)&&n>=1&&n<=10;
 const weight=n=>n===1?9:n===2?8:n===3?7:rankOK(n)?3:0;
 function gameIndex(snapshot){
  if(snapshot?.scope!=="verified_complete"||!snapshot.categories)return null;
  const idx=new Map();
  for(const key of categories){
   const rows=snapshot.categories[key];
   if(!Array.isArray(rows)||rows.length>10||rows.some(x=>!idOK(x?.schoolId)||!rankOK(x?.rank))||new Set(rows.map(x=>x.schoolId)).size!==rows.length||new Set(rows.map(x=>x.rank)).size!==rows.length)return null;
   for(const row of rows){if(!idx.has(row.schoolId))idx.set(row.schoolId,[]);idx.get(row.schoolId).push({key,label:labels[key],rank:row.rank});}
  }
  return idx;
 }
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
 function schoolResult(record,policy,idx){
  const p=participation(record,policy);if(!p)return null;
  const games=policy.level>=1&&idx instanceof Map?(idx.get(record.schoolId)||[]):null;
  const quarters=games===null?null:games.reduce((sum,g)=>sum+weight(g.rank),0);
  const score=p.points===null||quarters===null?null:p.points+quarters/4;
  return {schoolId:record.schoolId,name:typeof record.name==="string"?record.name:record.schoolId,participation:p,games,gamePoints:quarters===null?null:quarters/4,score};
 }
 function ranking(payload){
  if(payload?.scope!=="verified_complete_school_universe"||payload.policy?.level!==2||!Array.isArray(payload.schools)||!payload.schools.length)return null;
  const idx=gameIndex(payload.gameSnapshot);if(!idx)return null;
  const ids=new Set(payload.schools.map(s=>s?.schoolId));
  if(ids.size!==payload.schools.length||[...idx.keys()].some(id=>!ids.has(id)))return null;
  const rows=payload.schools.map(s=>schoolResult(s,payload.policy,idx));
  if(rows.some(r=>!r||r.score===null))return null;
  const sorted=rows.filter(r=>r.score>0).sort((a,b)=>b.score-a.score||a.schoolId.localeCompare(b.schoolId));
  let rank=0;return sorted.map((r,i)=>{if(!i||sorted[i-1].score!==r.score)rank=i+1;return {...r,rank};});
 }
 function href(id,kind="participation"){
  return "honor-hall.html?"+(idOK(id)?"school_id="+id+"&":"")+"kind="+(categories.includes(kind)?kind:"participation");
 }
 return Object.freeze({categories,labels,idOK,gameIndex,participation,schoolResult,ranking,href,weight});
})();})(globalThis);
