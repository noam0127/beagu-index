/* v1.26.04 R3: isolated full-universe honor calculation; no client transport or activation. Requires trusted complete input; never recompute compact TOP10. */
(function(root){'use strict';root.BeaguGrowthHonor=(function makeHonorGrowth(core,badges,projection){
"use strict";
const labels=Object.freeze({game:"게임 누적점수",honor:"학교 명예점수",trophy:"게임 트로피 가산점",explanation:"게임 누적점수 자체는 학교 명예점수에 더하지 않습니다. 게임 순위에 따른 트로피 가산점만 반영합니다."});
function build(payload,aggregate){
 if(!core||!badges||!projection||payload?.scope!=="verified_complete_school_universe"||payload.policy?.level!==2||!Array.isArray(payload.schools)||!payload.schools.length)return null;
 const snapshot=projection.project(aggregate);if(!snapshot)return null;
 const publicIds=new Set(aggregate.directory.rows.filter(r=>r.visibility==="public").map(r=>r.schoolId));
 const schoolIds=new Set(payload.schools.map(r=>r?.schoolId));
 if(schoolIds.size!==payload.schools.length||schoolIds.size!==publicIds.size||[...schoolIds].some(id=>!publicIds.has(id)))return null;
 const games=core.gameIndex(payload.gameSnapshot);if(!games||[...games.keys()].some(id=>!publicIds.has(id)))return null;
 const growth=badges.index(snapshot);if(!growth||[...growth.keys()].some(id=>!publicIds.has(id)))return null;
 const rows=[];
 for(const record of payload.schools){
  const base=core.schoolResult(record,payload.policy,games),extra=badges.forSchool(growth,record.schoolId);
  if(!base||!extra||base.score===null||!Number.isSafeInteger(base.score*4)||!Number.isSafeInteger(extra.quarters)||extra.quarters<0||extra.quarters>47)return null;
  rows.push({...base,baseHonorScore:base.score,growthPoints:extra.points,growthBadges:{view:extra.view,like:extra.like,nationalLike:extra.nationalLike},score:(base.score*4+extra.quarters)/4,rank:null});
 }
 const sorted=rows.filter(r=>r.score>0).sort((a,b)=>b.score-a.score||(a.schoolId<b.schoolId?-1:a.schoolId>b.schoolId?1:0));
 let rank=0;for(let i=0;i<sorted.length;i++){if(!i||sorted[i-1].score!==sorted[i].score)rank=i+1;sorted[i].rank=rank;}
 const byId=new Map(rows.map(r=>[r.schoolId,r]));
 return {scope:"verified_complete_growth_honor_v2",policy:badges.policy,activation:"approved",snapshotId:snapshot.snapshotId,directoryRevision:snapshot.directoryRevision,ranking:sorted,forSchool:id=>byId.get(id)||null};
}
function compactProducer(projection,id=null){
 if(projection?.scope!=="verified_complete_growth_honor_v2"||projection.policy!=="growth-r5-approved-1175"||projection.activation!=="approved"||!Array.isArray(projection.ranking)||typeof projection.forSchool!=="function"||!projection.snapshotId||!projection.directoryRevision)return null;
 const row=r=>({schoolId:r.schoolId,name:r.name,years:r.participation.years,participation:{complete:true,points:r.participation.points},awards:r.games.map(({key,rank})=>({key,rank})),gamePoints:r.gamePoints,baseHonorScore:r.baseHonorScore,growthPoints:r.growthPoints,growthBadges:r.growthBadges,score:r.score,rank:r.rank});
 const all=projection.ranking.filter(r=>r.rank<=10);
 const chosen=id===null?null:projection.forSchool(id);
 return {scope:"verified_growth_honor_compact_v1",policy:projection.policy,activation:projection.activation,snapshotId:projection.snapshotId,directoryRevision:projection.directoryRevision,top:all.slice(0,100).map(row),omittedTies:Math.max(0,all.length-100),selected:chosen?row(chosen):null};
}
return Object.freeze({labels,build,compact:compactProducer});
})(root.BeaguHonorCore,root.BeaguGrowthBadges,root.BeaguGrowthProjection);})(globalThis);
