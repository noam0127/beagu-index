/* v1.26.04 R1: isolated growth badge catalog and pure verified snapshot projection. No network, storage, DOM or server changes. Candidate weights, not active. */
(function(root){'use strict';root.BeaguGrowthBadges=(function makeGrowthBadges(){
  "use strict";
  const regions=Object.freeze(["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"]);
  const award=(key,label,glyph,quarters,min,max)=>Object.freeze({key,label,glyph,quarters,points:quarters/4,min,max});
  const views=Object.freeze([award("fruit","열매","🍎",19,1,10),award("flower","꽃","🌸",17,11,25),award("tree","나무","🌳",16,26,50),award("sprout","새싹","🌱",12,51,100),award("seed","씨앗","",10,101,200)]);
  const likes=Object.freeze([award("heart-3","하트 3개","♥♥♥",19,1,1),award("heart-2","하트 2개","♥♥",16,2,2),award("heart-1","하트 1개","♥",12,3,3)]);
  const nationalLikes=Object.freeze([award("national-heart-3","전국 하트왕","♥♥♥",28,1,1),award("national-heart-2","전국 하트스타","♥♥",24,2,2),award("national-heart-1","전국 하트리더","♥",20,3,3)]);
  const policy="growth-r5-approved-1175";
  const selectNationalLike=rank=>rankOK(rank,3)?nationalLikes[rank-1]:null;
  const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
  const rankOK=(rank,max)=>Number.isSafeInteger(rank)&&rank>=1&&rank<=max;
  function selectView(rank){return rankOK(rank,200)?views.find(x=>rank>=x.min&&rank<=x.max)||null:null;}
  function selectLike(region,rank){return regions.includes(region)&&rankOK(rank,3)?likes[rank-1]:null;}
  // Input is an authorized, complete, precomputed rank projection. Never fetch or derive global ranks from visible cards.
  // No badges for zero counts; tie resolution must already be deterministic in the verified projection.
  function index(snapshot){
    if(snapshot?.scope!=="verified_complete_growth_ranks_v2"||!Array.isArray(snapshot.views)||snapshot.views.length>200||!Array.isArray(snapshot.likes)||snapshot.likes.length>51||!Array.isArray(snapshot.nationalLikes)||snapshot.nationalLikes.length>3)return null;
    const result=new Map(),viewRanks=new Set(),likeRanks=new Set(),viewIds=new Set(),likeIds=new Set();
    const entry=id=>{if(!result.has(id))result.set(id,{view:null,like:null,nationalLike:null,quarters:0});return result.get(id);};
    for(const row of snapshot.views){
      const badge=selectView(row?.rank);
      if(!badge||!idOK(row.schoolId)||!Number.isSafeInteger(row.count)||row.count<=0||viewRanks.has(row.rank)||viewIds.has(row.schoolId))return null;
      viewRanks.add(row.rank);viewIds.add(row.schoolId);
      const e=entry(row.schoolId);e.view=Object.freeze({...badge,rank:row.rank});e.quarters+=badge.quarters;
    }
    for(const row of snapshot.likes){
      const badge=selectLike(row?.region,row?.rank);
      if(!badge||!idOK(row.schoolId)||!Number.isSafeInteger(row.count)||row.count<=0||likeRanks.has(row.region+":"+row.rank)||likeIds.has(row.schoolId))return null;
      likeRanks.add(row.region+":"+row.rank);likeIds.add(row.schoolId);
      const e=entry(row.schoolId);e.like=Object.freeze({...badge,rank:row.rank,region:row.region});
    }
    const nationalIds=new Set(),nationalRanks=new Set();
    for(const row of snapshot.nationalLikes){
      const badge=selectNationalLike(row?.rank);
      const regional=result.get(row?.schoolId)?.like;
      const regionalRow=snapshot.likes.find(r=>r.schoolId===row.schoolId);
      if(!badge||!idOK(row.schoolId)||!Number.isSafeInteger(row.count)||row.count<=0||nationalIds.has(row.schoolId)||nationalRanks.has(row.rank)||!regional||regional.region!==row.region||regional.rank>row.rank||regionalRow?.count!==row.count)return null;
      nationalIds.add(row.schoolId);nationalRanks.add(row.rank);
      entry(row.schoolId).nationalLike=Object.freeze({...badge,rank:row.rank,region:row.region});
    }
    // Every national top-three member must be among its regional top three.
    const expectedNational=[...snapshot.likes].sort((a,b)=>b.count-a.count||(a.schoolId<b.schoolId?-1:a.schoolId>b.schoolId?1:0)).slice(0,3);
    if(snapshot.nationalLikes.length!==expectedNational.length||expectedNational.some((r,i)=>!snapshot.nationalLikes.some(x=>x.rank===i+1&&x.schoolId===r.schoolId&&x.count===r.count&&x.region===r.region)))return null;
    for(const [id,e] of result){
      e.quarters=(e.view?.quarters||0)+Math.max(e.like?.quarters||0,e.nationalLike?.quarters||0);
      result.set(id,Object.freeze({...e,points:e.quarters/4}));
    }
    return result;
  }
  function forSchool(idx,id){if(!(idx instanceof Map)||!idOK(id))return null;return idx.get(id)||Object.freeze({view:null,like:null,nationalLike:null,quarters:0,points:0});}
  return Object.freeze({regions,views,likes,nationalLikes,policy,selectView,selectLike,selectNationalLike,index,forSchool});
})();})(globalThis);
