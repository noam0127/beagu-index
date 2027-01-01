/* v1.23.10/11 isolated honor core: consumes authorized snapshots only. */
(function(root){'use strict';root.BeaguHonorCore=(function makeHonorCore(){
 const categories=["total","volleyFastest","volleyScore","runScore"];
 const labels={total:"게임포인트 TOP10",volleyFastest:"선생님배구 최단시간",volleyScore:"선생님배구 최고포인트",runScore:"험난한 교직생활 최고포인트"};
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
  return {years,count:n,full,complete,points,label:n?(n+"개년 참여"+(complete?"":" (확인된 공개 기록)")):""};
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
 // Public school honors. The persisted keys and the official points above stay unchanged.
 const families=Object.freeze({
  first:Object.freeze({label:'첫참여훈장',order:0}),
  participation:Object.freeze({label:'역대참여율훈장',order:1}),
  game:Object.freeze({label:'게임기록훈장',order:2})
 });
 const levels=Object.freeze([
  ['sprout','새싹','🌱'],['certificate','상장','📜'],['bronze','동메달','🥉'],
  ['silver','은메달','🥈'],['gold','금메달','🥇']
 ].map(([key,art,icon],grade)=>Object.freeze({key,art,icon,grade,
  label:grade?families.participation.label+' · '+art:'새싹'})));
 const firstGrades=Object.freeze({'first-ever':2,'first-year':1});
 function compareHonors(a,b){
  const family=x=>x.family||(categories.includes(x.key)?'game':firstGrades[x.kind]?'first':'participation');
  const grade=x=>family(x)==='game'?11-(x.rank||11):family(x)==='first'?firstGrades[x.kind]||0:x.grade||x.count||0;
  return families[family(a)].order-families[family(b)].order||grade(b)-grade(a)||categories.indexOf(a.key)-categories.indexOf(b.key);
 }
 const ordered=rows=>Array.from(rows).sort(compareHonors);
 const gameTitle=g=>families.game.label+' · '+(labels[g.key]||g.label)+' '+g.rank+'위';

 // Only verified public projections enter this index. Missing data is never a grade.
 function honorIndex(directory,participated,firsts,snapshot){
  const byId=new Map(),freq=new Map(),games=gameIndex(snapshot);
  const firstById=new Map(firsts.map(f=>[f.schoolId,f]));
  for(const id of directory.keys()){
   const first=firstById.get(id),p=participated(id),awards=games?.get(id)||[];
   const years=p?.complete&&p.count>0&&levels[p.count]?p.years:[];
   // A verified sprout (complete record, zero participation years) stays in the
   // index so discovery can find it; missing/incomplete data never qualifies.
   const sprout=p?.count===0&&p?.complete===true;
   if(!first&&!years.length&&!awards.length&&!sprout)continue;
   const keys=[];
   if(first)keys.push('first','first:'+first.kind);
   if(years.length)keys.push('participation','grade:'+years.length,...years.map(y=>'year:'+y));
   if(awards.length){
    keys.push('game');
    for(const g of awards)keys.push('game:'+g.key,'rank:'+g.rank);
   }
   const traits=new Set(keys);
   for(const key of traits)freq.set(key,(freq.get(key)||0)+1);
   byId.set(id,{traits,first,years,games:awards,count:Number.isInteger(p?.count)?p.count:null,complete:p?.complete===true,groups:Number(!!first)+Number(!!years.length)+Number(!!awards.length)});
  }
  const weights=new Map();
  for(const [key,n] of freq)weights.set(key,1+Math.log(directory.size/n));
  function similarity(left,right){
   const a=byId.get(left),b=byId.get(right);
   if(!a||!b||left===right)return 0;
   let common=0,matches=0;
   for(const key of a.traits)if(b.traits.has(key)){common+=weights.get(key);matches++;}
   // Weighted overlap plus a composition match. This never enters a survey score.
   const union=a.traits.size+b.traits.size-matches;return common/10+(union?matches/union:0);
  }
  return {byId,similarity};
 }
 const minimumTopic=3;
 function honorTopics(rows,index,rotation=0){
  if(!index)return [];
  const definitions=[
   ['history','배구지수와 오랫동안 함께한 학교들','세 해 이상 조사에 참여한 학교예요.',p=>p.years.length>=3],
   ['gold','네 번의 조사에 모두 참여한 학교들','금메달 형태의 역대참여율훈장을 받은 학교예요.',p=>levels[p.years.length].key==='gold'],
   ['game','게임에서 활약한 학교들','공식 학교별 순위에서 게임기록훈장을 받은 학교예요.',p=>p.games.length>0],
   ['variety','다양한 훈장을 보유한 학교들','두 종류 이상의 훈장을 받은 학교예요.',p=>p.groups>=2]
  ];
  const plans=[],used=new Set();
  // Reserve a full opening group per topic, even after excluding viewed schools.
  for(let i=0;i<definitions.length;++i){
   const [key,title,description,test]=definitions[(rotation+i)%definitions.length];
   const entries=rows.filter(r=>!used.has(r.id)&&index.byId.has(r.id)&&test(index.byId.get(r.id)));
   if(entries.length<minimumTopic)continue;
   plans.push({id:'honor-'+key,title,description,entries,order:45+plans.length*20});
   entries.slice(0,4).forEach(r=>used.add(r.id));
   if(plans.length===3)break;
  }
  return plans;
 }
 return Object.freeze({families,levels,firstGrades,compareHonors,ordered,gameTitle,honorIndex,honorTopics,minimumTopic,categories,labels,idOK,gameIndex,participation,schoolResult,ranking,href,weight});
})();})(globalThis);
