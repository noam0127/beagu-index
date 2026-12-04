/* Independent UI adapter; call only with authorized data. No fetch, storage or background work. */
(function(root,doc){
"use strict";
const core=root.BeaguHonorCore;
if(!core)return;
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function medal(p,id,preview=false){
 if(!Number.isInteger(p?.count)||p.count<1||p.count>4||(!preview&&!core.idOK(id)))return null;
 const kind=["","certificate","bronze","silver","gold"][p.count];
 const names=["","상장","동메달","은메달","금메달"];
 const a=el(preview?"span":"a","beagu-honor-medal honor-"+kind);
 const label=names[p.count]+" · "+p.count+"개년 참여"+(p.complete===false?" · 2026 미확인":"");
 if(!preview)a.href=core.href(id);a.setAttribute("aria-label",label+(preview?"":" · 명예의 전당"));a.title=label+(preview?"":" · 명예의 전당");
 const ns="http://www.w3.org/2000/svg",s=doc.createElementNS(ns,"svg");s.setAttribute("viewBox","0 0 32 38");s.setAttribute("aria-hidden","true");
 function shape(tag,attrs){const n=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);s.append(n);return n;}
 if(kind==="certificate"){
  shape("rect",{x:4,y:3,width:24,height:29,rx:2,fill:"#fffaf0",stroke:"#64748b","stroke-width":1.6});
  shape("path",{d:"M9 10h14M9 15h14M9 20h9",stroke:"#64748b","stroke-width":1.5,"stroke-linecap":"round",fill:"none"});
  shape("path",{d:"M19 27l-1 9 4-3 4 3-1-9",fill:"#a27a32"});
  shape("circle",{cx:22,cy:26,r:5,fill:"#b89246",stroke:"#fffaf0","stroke-width":1});
 }else{
  shape("path",{d:"M5 1h9l8 16-9 3z M19 1h8l-8 19-9-3z",fill:"currentColor"});
  shape("circle",{cx:16,cy:24,r:12,fill:"currentColor"});
  shape("circle",{cx:16,cy:24,r:9,fill:"white","fill-opacity":".24",stroke:"white","stroke-opacity":".72","stroke-width":1});
  shape("path",{d:"M16 18l1.8 4 4.4.4-3.3 2.9 1 4.3-3.9-2.3-3.9 2.3 1-4.3-3.3-2.9 4.4-.4z",fill:"white","fill-opacity":".9"});
 }
 a.append(s);return a;
}
function mountParticipation(host,record,policy){
 if(!host)return 0;
 host.querySelectorAll(":scope > [data-beagu-participation]").forEach(n=>n.remove());
 const p=core.participation(record,policy),a=medal(p,record?.schoolId);
 if(!a)return 0;
 a.dataset.beaguParticipation="1";if(p.complete&&policy.level===2)a.dataset.beaguHonorProtected="1";host.prepend(a);return 1;
}
// The badge is a public school-year indicator, not an access or ranking credential.
function publicSlot(parent,cls){
 if(!parent)return null;
 let host=parent.querySelector(":scope > ."+cls);
 if(!host){host=el("span",cls);host.hidden=true;parent.append(host);}
 return host;
}
function card(node,record,policy){
 if(!node)return 0;
 const heading=node.querySelector(".school-name");
 const host=publicSlot(heading,"beagu-honor-card-slot");
 const name=heading?.querySelector(":scope > .school-name-text");
 if(host&&name&&name.nextElementSibling!==host)name.after(host);
 if(node.dataset.schoolId!==record?.schoolId||!core.idOK(node.dataset.schoolId))return showPublicParticipation(host,"");
 return showPublicParticipation(host,node.dataset.schoolId);
}
function detail(hero,record,policy,context){
 if(!hero)return 0;
 const host=publicSlot(hero.querySelector(".beagu-report-name-row"),"beagu-honor-detail-slot");
 if(context?.schoolId!==record?.schoolId||!core.idOK(context?.schoolId))return showPublicParticipation(host,"");
 return showPublicParticipation(host,context.schoolId);
}
function wireTrophies(host,schoolId,snapshot,level){
 if(!host)return 0;
 const api=root.BeaguGameMedals;
 const medals=[1,2].includes(level)&&core.gameIndex(snapshot)&&core.idOK(schoolId)&&api?api.select(snapshot,schoolId):[];
 // Rebuild only this dedicated trophy host. The original card, points and play link are untouched.
 host.replaceChildren();host.hidden=!medals.length;host.dataset.beaguHonorProtected="1";host.classList.add("beagu-game-medals");
 if(!medals.length)return 0;
 const temp=el("span");api.mount(temp,schoolId,snapshot);
 const buttons=[...temp.querySelectorAll(".beagu-game-medal")];
 if(buttons.length!==medals.length){host.hidden=true;return 0;}
 medals.forEach((m,i)=>{
  const old=buttons[i],a=el("a",old.className);a.href=core.href(schoolId,m.key);
  a.setAttribute("aria-label",m.label+" "+m.rank+"위 · 명예의 전당");
  a.title=m.label+" "+m.rank+"위 · 명예의 전당";
  a.append(...old.childNodes);host.append(a);
 });return medals.length;
}
function mountHall(payload){
 const host=doc.getElementById("honor-live");if(!host)return false;
 host.replaceChildren();const params=new URLSearchParams(location.search),id=params.get("school_id");
 if(!payload?.policy||![0,1,2].includes(payload.policy.level)){host.append(el("p","honor-status","현재 확인 가능한 학교별 훈장 자료가 없습니다."));return false;}
 const idx=payload.policy.level>=1?core.gameIndex(payload.gameSnapshot):null;
 const rows=Array.isArray(payload.schools)?payload.schools:[];
 const record=core.idOK(id)?rows.find(r=>r?.schoolId===id):null;
 const selected=record?core.schoolResult(record,payload.policy,idx):null;
 if(selected){
  const section=el("section","honor-panel");section.append(el("h2","",selected.name+"의 훈장"));
  const badgeHost=el("span","beagu-honor-public-hall-slot");section.append(badgeHost);showPublicParticipation(badgeHost,id);
  const trophies=el("div","beagu-game-medals");section.append(trophies);wireTrophies(trophies,id,payload.gameSnapshot,payload.policy.level);
  if(selected.score!==null)section.append(el("p","honor-score","종합 명예포인트 "+selected.score+" P"));
  const link=el("a","honor-action","학교 상세정보 보기");link.href="school-report.html?school_id="+id;section.append(link);host.append(section);
 }
 const ranks=core.ranking(payload);
 const section=el("section","honor-panel");section.append(el("h2","","명예의 전당 TOP10"));
 if(!ranks)section.append(el("p","honor-status",payload.policy.level<2?"전체 조사기록에 기반한 종합 순위는 Lv.2에서 열람할 수 있습니다.":"검증된 전체 집계가 확인되면 표시됩니다."));
 else if(!ranks.length)section.append(el("p","honor-status","확인된 명예포인트가 없습니다."));
 else for(const row of ranks.filter(r=>r.rank<=10)){
  const line=el("div","honor-rank"),a=el("a","",row.name);a.href="school-report.html?school_id="+row.schoolId;
  line.append(el("strong","",row.rank+"위"),a,el("span","honor-score",row.score+" P"));
  const awards=el("div","honor-rank-awards"),badgeHost=el("span","beagu-honor-public-hall-slot");awards.append(badgeHost);showPublicParticipation(badgeHost,row.schoolId);
  const g=el("span","beagu-game-medals");awards.append(g);wireTrophies(g,row.schoolId,payload.gameSnapshot,payload.policy.level);line.append(awards);section.append(line);
 }
 host.append(section);return !!ranks;
}

// A historical record is separate from score availability. Never infer a 2026 participation flag.
const historicalYears=[2023,2024,2025];
const participationYears=[...historicalYears,2026];
let historicalIndex=null,historicalSource=null,public2026=null,publicHistoryPending=null,publicHistorySettled=false;
const validIds=ids=>(Array.isArray(ids)||ids instanceof Set)&&[...ids].every(core.idOK);
function installHistorical(index){
 if(index&&index===historicalSource&&historicalIndex)return true;
 if(!index||!historicalYears.every(y=>validIds(index[y])))return false;
 historicalIndex=Object.fromEntries(historicalYears.map(y=>[y,new Set(index[y])]));historicalSource=index;return true;
}
function installPublicHistory(data){
 if(!installHistorical(data?.schoolIdsByYear))return false;
 // Only an explicitly complete, authorized PUBLIC school-presence snapshot can add 2026.
 // Never copy a protected edition, school responses, or a percentile into this indicator.
 const certificate=data.publicParticipation2026;
 const validated=certificate&&validateManualParticipation2026({...certificate,schoolIds:data.schoolIdsByYear[2026]});
 public2026=validated?new Set(validated.ids):null;
 return true;
}
// The public projection is updated only by a successful manual registration.
// Anonymous read; never use the participation token or a protected membership response.
function validateManualParticipation2026(p){
 if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).sort().join(",")!=="revision,schoolIds,scope,status,year"||p.scope!=="public_valid_school_participation_v1"||p.year!==2026||p.status!=="complete"||typeof p.revision!=="string"||!/^[a-f0-9]{32}$/.test(p.revision)||!Array.isArray(p.schoolIds)||p.schoolIds.length<1||p.schoolIds.length>7000||p.schoolIds.some(id=>!core.idOK(id))||new Set(p.schoolIds).size!==p.schoolIds.length)return null;
 return {certificate:{scope:p.scope,year:2026,status:p.status,revision:p.revision},ids:[...p.schoolIds]};
}
async function readManualParticipation2026(){
 if(typeof SUPABASE_URL!=="string"||typeof SUPABASE_PUBLISHABLE_KEY!=="string")return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500);
 try{
  const url=new URL(SUPABASE_URL+"/rest/v1/beagu_home_cumulative_stats");
  url.searchParams.set("select","participation2026:survey_detail_v1->participation2026");
  url.searchParams.set("id","eq.1");
  const response=await fetch(url.toString(),{credentials:"omit",cache:"no-store",headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Accept:"application/json"},signal:controller.signal});
  if(!response.ok)return null;
  const rows=await response.json();
  return Array.isArray(rows)&&rows.length===1?validateManualParticipation2026(rows[0]?.participation2026):null;
 }catch{return null;}finally{clearTimeout(timer);}
}
function readPublicHistory(){
 // One shared historical fetch and one bounded anonymous public aggregate read per document.
 if(!publicHistoryPending)publicHistoryPending=Promise.all([
  fetch("data/public-2023-2025-school-records-v2.json?v=20261120-historyfull2",{cache:"default"}).then(r=>{if(!r.ok)throw Error("HISTORY_UNAVAILABLE");return r.json();}),
  readManualParticipation2026()
 ]).then(([data,manual])=>{
  // Keep the original history consumers separate from the new badge-only projection.
  const history=Object.fromEntries(historicalYears.map(y=>[y,data?.schoolIdsByYear?.[y]]));
  const combined={schoolIdsByYear:{...history,...(manual?{2026:manual.ids}:{})},publicParticipation2026:manual?.certificate??null};
  if(!installPublicHistory(combined))throw Error("INVALID_PUBLIC_HISTORY");
  return {...data,schoolIdsByYear:history};
 }).finally(()=>{publicHistorySettled=true;});
 return publicHistoryPending;
}
function loadHistorical(){return readPublicHistory().then(()=>true,()=>false);}
function publicParticipation(id){
 if(!core.idOK(id)||!historicalIndex)return null;
 const years=participationYears.filter(y=>y===2026?public2026?.has(id):historicalIndex[y].has(id));
 const count=years.length,complete=public2026!==null,full=complete&&count===4;
 return {years,count,complete,full,label:count?count+"개년 참여"+(complete?"":" (공개 기록 2023~2025 · 2026 미확인)"):""};
}
const participationPaint=new WeakMap();
function showPublicParticipation(host,id){
 if(!host)return 0;
 host.dataset.publicParticipationSchool=core.idOK(id)?id:"";
 const p=publicParticipation(id),stamp=JSON.stringify([id,p?.years||[],p?.complete??null]);
 const prior=participationPaint.get(host);
 if(prior?.stamp===stamp&&publicHistorySettled&&(!prior.count||host.querySelector(":scope > [data-beagu-participation]")))return prior.count;
 host.querySelectorAll(":scope > [data-beagu-participation]").forEach(n=>n.remove());
 const a=medal(p,id);
 if(a){a.dataset.beaguParticipation="1";host.append(a);}
 // Public badge is deliberately never marked as protected or sourced from a session.
 host.hidden=!a;
 participationPaint.set(host,{stamp,count:a?1:0});
 if(!publicHistorySettled&&core.idOK(id))void loadHistorical().then(ok=>{if(ok&&host.isConnected&&host.dataset.publicParticipationSchool===id)showPublicParticipation(host,id);});
 return a?1:0;
}
function historicalRecord(id,level){
 if(!historicalIndex||!core.idOK(id)||![0,1,2].includes(level))return null;
 return {schoolId:id,level,scope:"verified_complete_visible_years",years:historicalYears.filter(y=>historicalIndex[y].has(id))};
}
function historicalPolicy(level){return {level,completedOrActiveYears:[2023,2024,2025,2026],visibleYears:historicalYears};}
function historicalCard(node,index){
 if(index!==undefined)installHistorical(index);
 const level=Number(node?.dataset.accessLevel);
 return card(node,{schoolId:node?.dataset.schoolId},historicalPolicy(level));
}
function authorizedCards(nodes,level,history,edition){
 // Deliberately ignore protected edition membership for badges; access checks remain in their callers.
 if(![0,1,2].includes(level))return 0;
 if(history!==undefined)installHistorical(history);
 let count=0;for(const n of nodes)if(core.idOK(n.dataset.schoolId)&&Number(n.dataset.accessLevel)===level)count+=historicalCard(n);
 return count;
}
function authorizedDetail(hero,id,level,history,edition){return historicalDetail(hero,id,level,history);}
function historicalDetail(hero,id,level,index){
 if(index!==undefined)installHistorical(index);
 return detail(hero,{schoolId:id},historicalPolicy(level),{schoolId:id,level});
}
function historicalList(item,id,level){
 if(!item)return 0;
 let host=item.querySelector(":scope > .beagu-honor-history-list-slot");
 if(!host){host=el("span","beagu-honor-list-slot beagu-honor-history-list-slot");host.hidden=true;item.append(host);}
 return showPublicParticipation(host,id);
}
let accessEpoch=0;
function listTrophies(item,id,level,currentLevel){
 if(!item||![1,2].includes(level)||typeof currentLevel!=="function"||!root.BeaguGameRankUI?.loader)return;
 const epoch=accessEpoch;
 const host=el("span","beagu-honor-list-slot beagu-game-medals");host.hidden=true;host.dataset.beaguHonorProtected="1";item.append(host);
 root.BeaguGameRankUI.loader.load().then(snapshot=>{
  if(epoch!==accessEpoch||!item.isConnected||host.parentNode!==item||currentLevel()!==level){host.remove();return;}
  if(!wireTrophies(host,id,snapshot,level))host.remove();
 }).catch(()=>host.remove());
}
let compactDisplayed=false,hallManaged=false;
function setHallStatus(state){
 const host=doc.getElementById('honor-live');if(!host)return;
 hallManaged=true;compactDisplayed=false;const ticket=++accessEpoch;
 const messages={checking:'개인 참여코드 인증을 확인하고 있습니다.',loading:'인증 확인 완료 · 명예의 전당 자료를 불러오는 중입니다.',locked:'개인 Lv.2 참여코드 인증 후 종합 순위를 열람할 수 있습니다.',error:'서버 연결 또는 집계 자료를 확인할 수 없습니다. 다시 시도해 주세요.',limited:'조회 요청이 많습니다. 잠시 후 다시 시도해 주세요.',invalid:'집계 자료의 형식을 확인할 수 없습니다. 다시 시도해 주세요.'};
 host.replaceChildren();const section=el('section','honor-panel');section.append(el('h2','','명예의 전당 TOP10'),el('p','honor-status',messages[state]||messages.error));host.append(section);
 if(['error','limited','invalid'].includes(state)){const retry=el('button','honor-action','다시 시도');retry.type='button';retry.addEventListener('click',()=>root.dispatchEvent(new Event('beagu:honor-retry')));section.append(retry);}
 const id=new URLSearchParams(root.location.search).get('school_id');
 if(core.idOK(id)){const school=el('section','honor-panel');school.append(el('h2','','선택 학교의 공개 훈장'));const badge=el('span','beagu-honor-public-hall-slot');school.append(badge);const link=el('a','honor-action','학교 상세정보 보기');link.href='school-report.html?school_id='+id;school.append(link);host.prepend(school);void loadHistorical().then(ok=>{if(ok&&ticket===accessEpoch&&badge.isConnected)showPublicParticipation(badge,id);});}
}
function bootHall(){
 if(hallManaged||!doc.getElementById("honor-live"))return;
 const epoch=accessEpoch,id=new URLSearchParams(location.search).get("school_id");
 void loadHistorical().then(ok=>{
  if(epoch!==accessEpoch||!ok||compactDisplayed||hallManaged)return;
  const record=historicalRecord(id,0);
  mountHall({policy:historicalPolicy(0),schools:record?[{...record,name:"선택 학교"}]:[]});
 });
}
function clearSensitive(){
 compactDisplayed=false;accessEpoch++;hallRankLoader?.clear();
 doc.querySelectorAll("[data-beagu-honor-protected]").forEach(n=>{n.remove();});
 const hall=doc.getElementById("honor-live");if(hall)hall.replaceChildren(el("p","honor-status","열람 권한을 다시 확인해 주세요."));
}
root.addEventListener("beagu:participation-logged-out",clearSensitive);
root.addEventListener("beagu:level-state-change",clearSensitive);
root.addEventListener("pagehide",clearSensitive);
root.addEventListener("pageshow",e=>{if(e.persisted)bootHall();});
// Compact records are server-authorized. Do not derive cumulative game scores
// from honor points or from the limited TOP10 board.
let hallRankLoader=null;
function selectedGameRecords(section,row,ticket){
 const current=()=>ticket===accessEpoch&&compactDisplayed&&section.isConnected;
 const records=el("div","honor-game-records");
 const total=el("strong","honor-record-value","조회 중");
 const totalLine=el("div","honor-record-line");totalLine.append(el("span","","게임 누적포인트"),total);records.append(totalLine);
 const totalAPI=root.BeaguSchoolGamePoints;
 if(totalAPI?.readTotals){
  void totalAPI.readTotals([row.schoolId]).then(totals=>{
   if(!current())return;const value=totals.get(row.schoolId);
   total.textContent=Number.isSafeInteger(value)&&value>=0?value.toLocaleString("ko-KR")+" P":"미집계";
  }).catch(()=>{if(current())total.textContent="조회 실패";});
 }else total.textContent="조회 불가";
 const api=root.BeaguGameRankSnapshot;
 const values=new Map();
 for(const key of ["volleyFastest","volleyScore","runScore"]){
  const line=el("div","honor-record-line"),value=el("strong","honor-record-value","확인된 TOP10 기록 없음");
  const award=row.awards.find(a=>a.key===key);
  if(award){value.textContent="조회 중";values.set(key,{award,value});}
  line.append(el("span","",core.labels[key]),value);records.append(line);
 }
 if(values.size){
  if(!hallRankLoader&&api?.createLoader&&typeof root.BeaguOfficialSchoolRankReader==="function")hallRankLoader=api.createLoader(root.BeaguOfficialSchoolRankReader);
  if(hallRankLoader)void hallRankLoader.load().then(snapshot=>{
   if(!current())return;
   for(const [key,{award,value}] of values){
    const match=snapshot.categories[key]?.find(r=>r.schoolId===row.schoolId&&r.rank===award.rank);
    value.textContent=match?api.format(key,match.value)+" · 전국 "+match.rank+"위":"순위 갱신 확인 필요";
   }
  }).catch(()=>{if(current())for(const {value} of values.values())value.textContent="조회 실패";});
  else for(const {value} of values.values())value.textContent="조회 불가";
 }
 const note=el("p","honor-status","최고기록은 공식 학교별 TOP10에서 확인된 기록만 표시합니다. 게임 누적포인트와 명예포인트는 별도입니다.");
 const link=el("a","honor-action","학교별 게임 기록 보기");link.href="arcade-history.html?rank=total";
 section.append(el("h3","","학교별 게임 기록"),records,note,link);
}
function mountCompact(data){
 const host=doc.getElementById("honor-live");if(!host||!data)return false;
 compactDisplayed=true;hallManaged=true;const ticket=++accessEpoch;host.replaceChildren();
 const drawAwards=(row,container)=>{
  const badgeHost=el("span","beagu-honor-public-hall-slot");container.append(badgeHost);showPublicParticipation(badgeHost,row.schoolId);
  const g=el("span","beagu-game-medals");
  for(const a of row.awards){
   const link=root.BeaguGameMedals?.linkAward(row.schoolId,a,core.href(row.schoolId,a.key));
   if(link){link.href="arcade-history.html?rank="+encodeURIComponent(a.key);link.title=core.labels[a.key]+" · 전국 "+a.rank+"위";link.setAttribute("aria-label",link.title+" · 게임 기록 보기");g.append(link);}
  }
  if(g.childNodes.length)container.append(g);
 };
 if(data.selected){
  const row=data.selected,section=el("section","honor-panel honor-school-panel");
  section.append(el("h2","honor-school-heading",row.name));
  const awards=el("div","honor-rank-awards");drawAwards(row,awards);section.append(awards);
  const stats=el("div","honor-guide-grid honor-school-stats");
  for(const [label,value] of [["참여 연도 수",row.years.length+"개년"],["종합 명예포인트",row.score+" P"],["조사 명예포인트",row.participationPoints+" P"],["게임 명예포인트",row.gamePoints+" P"]]){
   const box=el("div","honor-stat"+(label==="종합 명예포인트"?" honor-stat-total":""));box.append(el("strong","honor-score",value),el("span","honor-status",label));stats.append(box);
  }
  section.append(stats,el("p","honor-status",row.rank===null?"종합 순위 없음":"전국 종합 "+row.rank+"위 (동점 포함)"));
  section.append(el("h3","","역대 조사 참여 이력"));
  const years=el("div","honor-guide-grid honor-year-grid");
  for(const y of [2023,2024,2025,2026]){
   const entry=el("div","honor-year"+(row.years.includes(y)?" honor-year-present":""));entry.append(el("strong","",y),el("span","honor-status",row.years.includes(y)?"참여":"확인된 기록 없음"));years.append(entry);
  }
  section.append(years);
  const link=el("a","honor-action","학교 상세정보 보기");link.href="school-report.html?school_id="+row.schoolId;section.append(link);host.append(section);
  selectedGameRecords(section,row,ticket);
 }else if(core.idOK(new URLSearchParams(root.location.search).get("school_id"))){
  const section=el("section","honor-panel");section.append(el("h2","","선택 학교"),el("p","honor-status","현재 확인된 학교별 종합 집계가 없습니다."));host.append(section);
 }
 const section=el("section","honor-panel honor-top-panel");section.append(el("h2","","전국 명예의 전당 TOP10"),el("p","honor-status","조사 참여 연도 수에 따른 명예포인트와 게임 순위 가산점의 합계입니다."));
 if(!data.top.length)section.append(el("p","honor-status","확인된 명예포인트가 없습니다."));
 for(const row of data.top){
  const line=el("div","honor-rank"+(row.rank<=3?" honor-rank-leading":"")),name=el("a","honor-rank-name",row.name);name.href="school-report.html?school_id="+row.schoolId;
  line.append(el("strong","honor-rank-number",row.rank+"위"),name,el("span","honor-score",row.score+" P"));
  const awards=el("div","honor-rank-awards");drawAwards(row,awards);line.append(awards,el("p","honor-rank-breakdown",row.years.length+"개년 참여 · 조사 "+row.participationPoints+" P · 게임 "+row.gamePoints+" P"));section.append(line);
 }
 if(data.omittedTies)section.append(el("p","honor-status","공동순위 학교 "+data.omittedTies+"개교 추가 · 화면 표시 한도 100개교"));
 host.append(section);return true;
}
root.BeaguHonorUI=Object.freeze({medal,mountParticipation,card,detail,wireTrophies,mountHall,installHistorical,installPublicHistory,readPublicHistory,publicParticipation,loadHistorical,historicalCard,historicalDetail,historicalList,listTrophies,authorizedCards,authorizedDetail,clearSensitive,mountCompact,bootHall,setHallStatus,previewMedal:count=>medal({count},null,true)});
bootHall();
})(window,document);
