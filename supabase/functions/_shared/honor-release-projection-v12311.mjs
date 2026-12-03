// Isolated pure release adapter; not an Edge endpoint, migration or runtime registration.
// All inputs must come from trusted server-side reads, never request body.
const ID=/^[A-Z0-9]{7}$/, digest=/^[a-f0-9]{64}$/;
const kinds=["total","volleyFastest","volleyScore","runScore"];
const goodId=x=>typeof x==="string"&&ID.test(x);
const weight=r=>r===1?9:r===2?8:r===3?7:3;
const fail=()=>null;
// Source evidence must refer to the CURRENT approved registered edition, not private staged data.
// Valid participation is separately certified; matched_response_count or VI13 alone is not proof.
export function prepareHonorSnapshot({release,certificate,universe,history,game}={}){
 if(!release||release.active!==true||release.publicationApproved!==true||!digest.test(release.editionId||"")||!Number.isSafeInteger(release.revision)||release.revision<0)return fail();
 if(!certificate||certificate.scope!=="verified_valid_participation_2026"||certificate.year!==2026||certificate.editionId!==release.editionId||certificate.revision!==release.revision||certificate.complete!==true||certificate.validityReviewed!==true||!Array.isArray(certificate.schoolIds))return fail();
 if(!universe||universe.scope!=="verified_complete_school_universe"||!Number.isSafeInteger(universe.count)||universe.count<1||universe.count>10000||!Array.isArray(universe.schools)||universe.schools.length!==universe.count)return fail();
 const names=new Map();for(const row of universe.schools){if(!goodId(row?.schoolId)||names.has(row.schoolId)||typeof row.name!=="string"||!row.name.trim()||row.name.length>100)return fail();names.set(row.schoolId,row.name.trim());}
 const approved=release.registeredSchoolIds;
 if(!Array.isArray(approved)||!Number.isSafeInteger(release.schoolCount)||approved.length!==release.schoolCount||approved.some(id=>!names.has(id))||new Set(approved).size!==approved.length)return fail();
 const approvedSet=new Set(approved);
 const ids=certificate.schoolIds;
 if(ids.some(id=>!approvedSet.has(id))||new Set(ids).size!==ids.length||certificate.schoolCount!==ids.length)return fail();
 const prior=[];for(const y of [2023,2024,2025]){const list=history?.[y];if(!Array.isArray(list)||list.some(id=>!goodId(id))||new Set(list).size!==list.length)return fail();prior.push(new Set(list));}
 if(game?.scope!=="verified_complete"||game.basis!=="retained_official_records"||typeof game.revision!=="string"||!game.revision||game.revision.length>100)return fail();
 const trophies=new Map();for(const key of kinds){const rows=game.categories?.[key];if(!Array.isArray(rows)||rows.length>10)return fail();const seen=new Set();for(let i=0;i<rows.length;i++){const row=rows[i];if(!names.has(row?.schoolId)||seen.has(row.schoolId)||row.rank!==i+1||!Number.isSafeInteger(row.value)||row.value<(key==="volleyFastest"?1:0))return fail();if(i&&(key==="volleyFastest"?row.value<rows[i-1].value:row.value>rows[i-1].value))return fail();seen.add(row.schoolId);if(!trophies.has(row.schoolId))trophies.set(row.schoolId,[]);trophies.get(row.schoolId).push({key,rank:row.rank});}}
 const valid=new Set(ids),rows=new Map();
 for(const [schoolId,name] of names){const years=[2023,2024,2025].filter((_,i)=>prior[i].has(schoolId));if(valid.has(schoolId))years.push(2026);const awards=trophies.get(schoolId)||[],participationPoints=[0,10,30,60,100][years.length],gamePoints=awards.reduce((s,a)=>s+weight(a.rank),0)/4;rows.set(schoolId,{schoolId,name,years,awards,participationPoints,gamePoints,score:participationPoints+gamePoints,rank:null});}
 const sorted=[...rows.values()].filter(r=>r.score>0).sort((a,b)=>b.score-a.score||a.schoolId.localeCompare(b.schoolId));
 let rank=0;for(let i=0;i<sorted.length;i++){if(!i||sorted[i].score!==sorted[i-1].score)rank=i+1;sorted[i].rank=rank;}
 const allTop=sorted.filter(r=>r.rank<=10);
 const editionId=release.editionId,revision=release.revision,gameRevision=game.revision;
 // bounded projection, retain shared ranks and report omitted tied schools explicitly.
 const top=allTop.slice(0,100);
 const clone=r=>r?{...r,years:[...r.years],awards:r.awards.map(a=>({...a}))}:null;
 function read({verifiedLevel,currentRelease,currentGameRevision,schoolId=null}={}){
  if(verifiedLevel!==2||currentRelease?.active!==true||currentRelease.publicationApproved!==true||currentRelease.editionId!==editionId||currentRelease.revision!==revision||currentGameRevision!==gameRevision||(schoolId!==null&&!goodId(schoolId)))return fail();
  return {scope:"verified_honor_compact_v1",level:2,editionId,top:top.map(clone),omittedTies:allTop.length-top.length,selected:schoolId?clone(rows.get(schoolId)):null};
 }
 function participation({verifiedLevel,currentRelease,schoolIds}={}){
  if(verifiedLevel!==2||currentRelease?.active!==true||currentRelease.publicationApproved!==true||currentRelease.editionId!==editionId||currentRelease.revision!==revision||!Array.isArray(schoolIds)||schoolIds.length<1||schoolIds.length>20||new Set(schoolIds).size!==schoolIds.length||schoolIds.some(id=>!names.has(id)))return fail();
  return {scope:"verified_valid_participation_2026",level:2,year:2026,status:"complete",editionId,schools:schoolIds.map(schoolId=>({schoolId,participated:valid.has(schoolId)}))};
 }
 return Object.freeze({read,participation});
}
