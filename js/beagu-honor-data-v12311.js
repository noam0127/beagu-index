/* Isolated data contract. No network, no storage, no raw responses. Server adapters must prove authorization and completeness. */
(function(root){
"use strict";
const core=root.BeaguHonorCore;
if(!core)return;
const years=[2023,2024,2025,2026],idOK=core.idOK;
const policy=level=>({level,completedOrActiveYears:[...years],visibleYears:level===2?[...years]:years.slice(0,3)});
function historical(index){
 if(!index||!years.slice(0,3).every(y=>(Array.isArray(index[y])||index[y] instanceof Set)&&[...index[y]].every(idOK)))return null;
 return new Map(years.slice(0,3).map(y=>[y,new Set(index[y])]));
}
function verified2026(envelope,requested){
 const batch=envelope?.scope==="approved_registered_edition_membership_v1"&&envelope.basis==="current_approved_visible_edition"&&envelope.status==="complete_batch"&&requested instanceof Set&&requested.size>=1&&requested.size<=20;
 const certified=envelope?.scope==="verified_valid_participation_2026"&&envelope.status==="complete"&&typeof envelope.editionId==="string"&&!!envelope.editionId.trim();
 if((!batch&&!certified)||envelope.level!==2||envelope.year!==2026||!Array.isArray(envelope.schools))return null;
 const out=new Map();
 for(const row of envelope.schools){
  if(!idOK(row?.schoolId)||typeof row.participated!=="boolean"||out.has(row.schoolId))return null;
  out.set(row.schoolId,row.participated);
 }
 if(requested&&(out.size!==requested.size||[...requested].some(id=>!out.has(id))))return null;
 return out;
}
function project({level,schoolIds,history,edition}={}){
 if(![0,1,2].includes(level)||!Array.isArray(schoolIds)||schoolIds.some(id=>!idOK(id))||new Set(schoolIds).size!==schoolIds.length)return null;
 const prior=historical(history);if(!prior)return null;
 const flags=level===2?verified2026(edition,new Set(schoolIds)):null;
 const visible=flags?policy(2):{...policy(level),visibleYears:years.slice(0,3)};
 const records=schoolIds.map(id=>({schoolId:id,level,scope:"verified_complete_visible_years",years:visible.visibleYears.filter(y=>y===2026?flags.get(id):prior.get(y).has(id))}));
 return {policy:visible,records};
}
function aggregate({level,universe,history,edition,gameSnapshot}={}){
 if(edition?.scope!=="verified_valid_participation_2026"||level!==2||universe?.scope!=="verified_complete_school_universe"||!Number.isSafeInteger(universe.count)||universe.count<1||!Array.isArray(universe.schools)||universe.schools.length!==universe.count)return null;
 const ids=new Set(),names=new Map();
 for(const row of universe.schools){
  if(!idOK(row?.schoolId)||ids.has(row.schoolId)||typeof row.name!=="string"||!row.name.trim()||row.name.length>100)return null;
  ids.add(row.schoolId);names.set(row.schoolId,row.name.trim());
 }
 const projected=project({level,schoolIds:[...ids],history,edition});
 if(!projected||projected.policy.visibleYears.length!==4||!core.gameIndex(gameSnapshot))return null;
 const payload={scope:"verified_complete_school_universe",policy:projected.policy,schools:projected.records.map(r=>({...r,name:names.get(r.schoolId)})),gameSnapshot};
 const ranked=core.ranking(payload);if(!ranked)return null;
 return {payload,top10:ranked.filter(r=>r.rank<=10),rankedCount:ranked.length,universeCount:ids.size,editionId:edition.editionId};
}
root.BeaguHonorData=Object.freeze({project,aggregate,verified2026});
})(globalThis);
