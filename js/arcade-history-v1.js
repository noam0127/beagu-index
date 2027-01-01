/* v20270101 · 명예의 전당 정리 — 학교별 TOP 10 상시 펼침 + ?game= 으로 들어오면 그 게임 분야 자동 선택.
 *  - 게임 탭·난이도 필터 카드·하단 기기 기록 카드·페이지 넘김·장문 안내는 없앴다. 게임은 ?game= 으로 정한다.
 *  - ?game= 으로 들어오면 그 게임의 TOP 10 분야를 자동 선택한다.
 *      선생님배구 → 배구 최고포인트 · 험난한 교직생활 → 교직생활 최고포인트 · 볼리 토스 → 볼리 토스 최고기록
 *    (?rank= 가 있으면 그 분야를 먼저 따른다 — 명예의 전당 훈장 링크.)
 *  - 선생님배구·험난한 교직생활은 검증된 경기 기록 목록(첫 30건)을 그대로 보여 준다. 볼리 토스는 목록 없이 TOP 10 만.
 *  - 공식 학교 순위는 승인된 서버 스냅샷만 읽는다(옛 점수 추정 없음).
 */
(function(){
 "use strict";
 const API="https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/arcade-leaderboard";
 const GAMES={volleyball_25:"🏐 선생님배구 역대 기록",teacher_run_retirement:"🎒 험난한 교직생활 기록",bolly_toss:"🐱 볼리 토스 최고 기록"};
 const DIFFICULTIES={easy:"EASY",normal:"NORMAL",hard:"HARD",very_hard:"VERY HARD",extreme:"EXTREME"};
 const GAME_RANK={volleyball_25:"volleyScore",teacher_run_retirement:"runScore",bolly_toss:"bollyToss"};
 const OFFICIAL_RANKS=["total","volleyFastest","volleyScore","runScore"];
 const params=new URLSearchParams(window.location.search);
 const game=Object.prototype.hasOwnProperty.call(GAMES,params.get("game"))?params.get("game"):"volleyball_25";
 const difficulty=Object.prototype.hasOwnProperty.call(DIFFICULTIES,params.get("difficulty"))?params.get("difficulty"):"";
 const $=id=>document.getElementById(id);
 const list=$("recordList");
 document.title=GAMES[game]+" | 배구지수";
 const number=n=>Number.isFinite(Number(n))?Math.max(0,Math.floor(Number(n))).toLocaleString("ko-KR"):"—";
 const time=t=>{
  const v=Math.max(0,Math.floor(Number(t)||0));
  return Math.floor(v/600)+":"+String(Math.floor(v%600/10)).padStart(2,"0")+"."+(v%10);
 };
 const date=value=>{
  const stamp=new Date(value);
  return Number.isNaN(stamp.getTime())?"날짜 미확인":
   new Intl.DateTimeFormat("ko-KR",{year:"numeric",month:"2-digit",day:"2-digit",
     hour:"2-digit",minute:"2-digit",timeZone:"Asia/Seoul"}).format(stamp);
 };
 function el(tag,cls,content){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(content!==undefined)node.textContent=String(content);
  return node;
 }
 function statistic(root,label,value){
  if(value===null||value===undefined||value==="")return;
  const item=el("div","history-stat");
  item.append(el("span","",label),el("strong","",value));
  root.append(item);
 }
 function titleFor(row){
  const result=row.details||{};
  if(game==="volleyball_25"){
   if(result.outcome==="victory")return [result.matchRule==="deuce_v1"&&result.cpuPoints>=24?"듀스 승리":"경기 승리","win"];
   if(result.outcome==="defeat")return ["경기 패배","loss"];
   if(result.outcome==="stopped")return ["중도 종료","neutral"];
  }else{
   if(result.outcome==="retired")return ["62세 정년 달성","win"];
   if(result.outcome==="retired_early")return ["정년 도전 종료","loss"];
  }
  return ["결과 미확인","neutral"];
 }
 function schoolHeading(row){
  const title=el("h2","history-school");
  const id=row.schoolId;
  const name=row.schoolName||"학교 미등록";
  if(typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id)){
   const link=el("a","history-school-link",name);
   link.href="school-link.html?school_id="+encodeURIComponent(id);
   if(params.get("embed")==="1"&&window.parent!==window)link.target="_top";
   link.setAttribute("aria-label",name+" 학교 상세조회");
   title.append(link);
  }else title.textContent=name;
  return title;
 }
 function renderRecord(row,rank){
  const result=row.details&&typeof row.details==="object"?row.details:{};
  const card=el("article","history-record");
  const head=el("div","history-record-head"),about=el("div"),score=el("div","history-score",number(row.score)+"점");
  about.append(el("span","history-status","공개 점수 기록 "+rank+"위"),schoolHeading(row),
    el("div","history-meta",date(row.createdAt)+" · "+(DIFFICULTIES[row.difficulty]||"난이도 미확인")));
  const [label,kind]=titleFor(row);
  const visibleScore=game==="volleyball_25"&&["victory","defeat","stopped"].includes(result.outcome)&&Number.isSafeInteger(result.playerPoints)&&result.playerPoints>=0&&Number.isSafeInteger(result.cpuPoints)&&result.cpuPoints>=0?" "+result.playerPoints+":"+result.cpuPoints:"";
  about.append(el("span","history-status "+kind,label+visibleScore));
  head.append(about,score);card.append(head);
  const details=el("details"),summary=el("summary","","경기 상세 보기"),stats=el("div","history-details");
  if(game==="volleyball_25"){
   statistic(stats,"나 : 컴퓨터",result.playerPoints===undefined?null:result.playerPoints+" : "+result.cpuPoints);
   statistic(stats,"기본 득점",result.baseScore===undefined?null:number(result.baseScore)+"점");
   statistic(stats,"플레이 보너스",result.playBonus===undefined?null:"+"+number(result.playBonus)+"점");
   statistic(stats,"승리 배수",result.winMultiplier===undefined?null:"×"+number(result.winMultiplier));
   if(result.bonusRule==="fire_court_v1"&&Number.isSafeInteger(result.matchBonus)&&result.matchBonus>0)statistic(stats,"명경기 보너스","+"+number(result.matchBonus)+"점");
   statistic(stats,"플레이 시간",result.playedTenths===undefined?null:time(result.playedTenths));
   statistic(stats,"경기 승리 시간",row.winTimeTenths===null||row.winTimeTenths===undefined?null:time(row.winTimeTenths));
  }else{
   statistic(stats,"종료 나이",result.endAge===undefined?null:number(result.endAge)+"세");
   statistic(stats,"버틴 시간",result.playedSeconds===undefined?null:number(result.playedSeconds)+"초");
   statistic(stats,"기본 점수",result.baseScore===undefined?null:number(result.baseScore)+"점");
   statistic(stats,"정년 달성 보너스",result.retirementBonus===undefined?null:"+"+number(result.retirementBonus)+"점");
   statistic(stats,"아슬아슬 회피",result.nearMisses===undefined?null:number(result.nearMisses)+"회");
   statistic(stats,"장애물 피격",result.hits===undefined?null:number(result.hits)+"회");
   statistic(stats,"남은 목숨",result.livesLeft===undefined?null:number(result.livesLeft)+"개");
   statistic(stats,"잔여 체력",result.healthPercent===undefined?null:number(result.healthPercent)+"%");
  }
  details.append(summary);
  if(stats.childElementCount)details.append(stats);
  else details.append(el("p","history-note","세부 항목이 저장되지 않은 기록입니다."));
  card.append(details);
  return card;
 }
 async function load(){
  if(!list)return;
  if(game==="bolly_toss"){list.hidden=true;list.replaceChildren();return;}
  list.hidden=false;
  list.replaceChildren(el("div","history-empty","상위 기록을 불러오는 중…"));
  try{
   const query=new URLSearchParams({game,history:"1",page:"1"});
   if(difficulty)query.set("difficulty",difficulty);
   const response=await fetch(API+"?"+query.toString(),{cache:"no-store",headers:{"Accept":"application/json"}});
   if(!response.ok)throw new Error("HTTP "+response.status);
   const data=await response.json();
   if(!Array.isArray(data.records))throw new Error("invalid_history");
   const archive=data.archive===true;
   list.replaceChildren();
   if(!data.records.length)list.append(el("div","history-empty",
    archive?"아직 보존된 경기 기록이 없습니다.":"아직 상위 100위 기록이 없습니다."));
   else for(const [i,row] of data.records.entries())list.append(renderRecord(row,i+1));
  }catch(err){
   list.replaceChildren(el("div","history-empty","기록을 불러오지 못했습니다. 네트워크를 확인하고 새로고침해 주세요."));
  }
 }
 // 공식 학교 순위 스냅샷은 한 번만 읽어(패널 공식 분야 + 볼리 토스 분야가 함께 쓴다).
 let rawSnapshot=null,snapshotPromise=null;
 function readSnapshot(){
  if(!snapshotPromise){
   if(typeof window.BeaguOfficialSchoolRankReader!=="function")return Promise.reject(new Error("OFFICIAL_RANK_NOT_ENABLED"));
   snapshotPromise=Promise.resolve().then(()=>window.BeaguOfficialSchoolRankReader())
    .then(data=>{rawSnapshot=data;return data;})
    .catch(err=>{snapshotPromise=null;throw err;});
  }
  return snapshotPromise;
 }
 function mountRankPanel(){
  const host=$("schoolRankList"),scope=$("schoolRankScope"),panel=$("schoolRankPanel");
  if(!host||!scope||!panel||!window.BeaguGameRankPanel)return;
  const extra=game==="bolly_toss"&&window.BeaguBollyTossHistory&&typeof window.BeaguBollyTossHistory.extraCategory==="function"
   ?window.BeaguBollyTossHistory.extraCategory(readSnapshot):null;
  const validKeys=OFFICIAL_RANKS.concat(extra?[extra.key]:[]);
  const requested=params.get("rank");
  const preferred=GAME_RANK[game];
  const initial=requested&&validKeys.includes(requested)?requested:(preferred&&validKeys.includes(preferred)?preferred:"total");
  window.BeaguGameRankPanel.mount({
   host,scope,initial,extra,
   read:readSnapshot,
   onChange:key=>{const u=new URL(location.href);u.searchParams.set("rank",key);history.replaceState(null,"",u);}
  });
  // ?game=·?rank= 로 들어오면 그 게임의 TOP 10 이 선택된 채로 보이고, 잠깐 강조한다.
  panel.classList.add("is-auto-focus");
  try{ if(typeof panel.scrollIntoView==="function")panel.scrollIntoView({block:"start"}); }catch(_){}
  window.setTimeout(()=>panel.classList.remove("is-auto-focus"),2400);
 }
 mountRankPanel();
 load();
})();
