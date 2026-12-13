// Review-only progress calculator. Never connected to browser events or production writes.
const HEX=/^[a-f0-9]{64}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIERS=['easy','normal','hard','very_hard','extreme'];
const FIELDS=['subject','receiptId','game','mode','proof','outcome','difficulty','completedDay','score','bossCount'];
const exact=(o,fields)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function dateOk(d){
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<'2023-01-01')return false;
 const ms=Date.parse(d+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===d;
}
function todayKst(now){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));
 const v=k=>p.find(x=>x.type===k).value;return v('year')+'-'+v('month')+'-'+v('day');
}
const season=d=>Number(d.slice(0,4))-(d.slice(5)<'10-01'?1:0);
const family=g=>g==='volleyball_25'?'volley':'run';
function allowed(r){
 if(r.game==='volleyball_25')return ((r.mode==='cpu'&&r.proof==='server-result')||(r.mode==='pvp'&&r.proof==='server-duel'))&&['win','loss'].includes(r.outcome)&&r.bossCount===null;
 if(r.game==='teacher_run_retirement')return r.mode==='solo'&&r.proof==='server-result'&&['retired','retired_early'].includes(r.outcome)&&r.bossCount===null;
 if(r.game==='teacher_run_retirement_v4')return r.mode==='solo'&&r.proof==='replay-verified'&&['retired','retired_early'].includes(r.outcome)&&integer(r.bossCount,5);
 return false;
}
const project=(r,subject,today)=>exact(r,FIELDS)&&r.subject===subject&&typeof r.receiptId==='string'&&UUID.test(r.receiptId)&&TIERS.includes(r.difficulty)&&dateOk(r.completedDay)&&r.completedDay<=today&&integer(r.score,1000000000)&&allowed(r)?Object.fromEntries(FIELDS.map(k=>[k,r[k]])):null;
const rules=[];
const series=(prefix,metric,names,thresholds)=>names.forEach((name,i)=>rules.push(Object.freeze({id:prefix+'-'+thresholds[i],name,metric,threshold:thresholds[i]})));
series('game-complete','completed',['코트에 첫발을','오락실 단골','게임 러버','코트의 베테랑','배구지수 게임왕','코트의 전설'],[1,10,50,100,500,1000]);
series('game-days','playDays',['일주일의 추억','게임이 일상인 사람','코트 라이프','사계절의 플레이어'],[7,30,100,365]);
series('game-diversity','families',['만능 플레이어'],[2]);
series('volley-complete','volley.completed',['첫 서브','배구 매니아','코트의 터줏대감'],[1,25,100]);
series('volley-win','volley.wins',['첫 승리의 기쁨','코트의 에이스','배구에 진심인 사람','코트의 지배자','배구의 전설'],[1,10,50,100,500]);
series('volley-cpu','volley.cpuWins',['컴퓨터를 이긴 사람','컴퓨터 킬러'],[1,25]);
series('volley-pvp','volley.pvpWins',['실전 승부사','대인전의 강자','전설의 스파이커','코트의 챔피언'],[1,10,50,100]);
series('volley-extreme','volley.extremeWins',['불가능을 넘은 선수','극한의 배구왕'],[1,10]);
series('volley-tiers','volley.wonTiers',['다섯 코트의 정복자'],[5]);
series('run-complete','run.completed',['신규교사','교직 적응 완료','교직의 베테랑','교직의 전설'],[1,10,50,100]);
series('run-retired','run.retirements',['정년의 기쁨','교직의 생존왕','정년 마스터','백 번의 정년'],[1,10,50,100]);
series('run-extreme','run.extremeRetirements',['최후의 생존자','극한의 교직생활'],[1,10]);
series('run-tiers','run.retiredTiers',['모든 난이도의 정년'],[5]);
series('run4-boss','run4.allBosses',['보스 사냥꾼','보스의 악몽'],[1,10]);
series('run4-legend','run4.extremeRetiredAllBosses',['전설의 교사'],[1]);
export const GAME_TITLE_CATALOG=Object.freeze(rules.slice());
function summarize(rows){
 const m={completed:rows.length,playDays:new Set(rows.map(r=>r.completedDay)).size,families:new Set(rows.map(r=>family(r.game))).size,volley:{completed:0,wins:0,cpuWins:0,pvpWins:0,extremeWins:0,wonTiers:0},run:{completed:0,retirements:0,extremeRetirements:0,retiredTiers:0},run4:{allBosses:0,extremeRetiredAllBosses:0},personalBests:[]};
 const vt=new Set(),rt=new Set(),best=new Map();
 for(const r of rows){
  const k=r.game+'|'+r.mode+'|'+r.difficulty,prior=best.get(k);if(prior===undefined||r.score>prior)best.set(k,r.score);
  if(family(r.game)==='volley'){m.volley.completed++;if(r.outcome==='win'){m.volley.wins++;if(r.mode==='cpu')m.volley.cpuWins++;else m.volley.pvpWins++;if(r.difficulty==='extreme')m.volley.extremeWins++;vt.add(r.difficulty);}}
  else{m.run.completed++;if(r.outcome==='retired'){m.run.retirements++;if(r.difficulty==='extreme')m.run.extremeRetirements++;rt.add(r.difficulty);}if(r.game==='teacher_run_retirement_v4'&&r.bossCount===5){m.run4.allBosses++;if(r.outcome==='retired'&&r.difficulty==='extreme')m.run4.extremeRetiredAllBosses++;}}
 }
 m.volley.wonTiers=vt.size;m.run.retiredTiers=rt.size;
 m.personalBests=[...best.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,score])=>{const [game,mode,difficulty]=k.split('|');return {game,mode,difficulty,score};});
 return m;
}
function progress(metrics){return GAME_TITLE_CATALOG.map(r=>{const value=r.metric.split('.').reduce((x,k)=>x[k],metrics);return {...r,count:value,reached:value>=r.threshold};});}
export function calculateGameTitleProgress({subject,snapshot,now=Date.now()}={}){
 if(typeof subject!=='string'||!HEX.test(subject)||!exact(snapshot,['complete','receipts'])||snapshot.complete!==true||!Array.isArray(snapshot.receipts)||snapshot.receipts.length>50000||!Number.isFinite(now))return null;
 let today;try{today=todayKst(now);}catch{return null;}
 if(!dateOk(today))return null;
 const seen=new Map();
 for(const event of snapshot.receipts){
  const r=project(event,subject,today);if(!r)return null;
  const old=seen.get(r.receiptId);
  if(old&&JSON.stringify(old)!==JSON.stringify(r))return null;
  if(!old)seen.set(r.receiptId,r);
 }
 const rows=[...seen.values()],y=season(today),lifetime=summarize(rows),current=summarize(rows.filter(r=>season(r.completedDay)===y));
 return {season:y,lifetime,current,lifetimeProgress:progress(lifetime),seasonProgress:progress(current)};
}
export function createGameTitleReader({enabled=false,verifyIdentity,readVerifiedSnapshot,clock=Date.now}={}){
 const valid=x=>x?.privacyBoundaryVerified===true&&x.consentActive===true&&typeof x.subject==='string'&&HEX.test(x.subject)&&typeof x.consentEpoch==='string'&&UUID.test(x.consentEpoch);
 return async session=>{
  if(enabled!==true)return {ok:false,error:'GAME_TITLES_DISABLED'};
  if(typeof session!=='string'||!HEX.test(session)||typeof verifyIdentity!=='function'||typeof readVerifiedSnapshot!=='function')return {ok:false,error:'IDENTITY_REQUIRED'};
  try{
   const identity=await verifyIdentity(session);
   if(!valid(identity))return {ok:false,error:'IDENTITY_REQUIRED'};
   const subject=identity.subject,epoch=identity.consentEpoch;
   const snapshot=await readVerifiedSnapshot(subject,epoch);
   const fresh=await verifyIdentity(session);
   if(!valid(fresh)||fresh.subject!==subject||fresh.consentEpoch!==epoch)return {ok:false,error:'STALE_CONSENT'};
   const value=calculateGameTitleProgress({subject,snapshot,now:clock()});
   return value?{ok:true,value}:{ok:false,error:'RECORDS_UNAVAILABLE'};
  }catch{return {ok:false,error:'RECORDS_UNAVAILABLE'};}
 };
}
