/* Independent UI adapter; call only with authorized data. No fetch, storage or background work. */
(function(root,doc){
"use strict";
const core=root.BeaguHonorCore;
if(!core)return;
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function medal(p,id){
 if(!p?.count||!core.idOK(id))return null;
 const a=el("a","beagu-honor-medal "+(p.full?"honor-gold":p.count>=3?"honor-silver":p.count===2?"honor-bronze":"honor-green"));
 a.href=core.href(id);a.setAttribute("aria-label",p.label+" · 명예의 전당");a.title=p.label+" · 명예의 전당";
 const ns="http://www.w3.org/2000/svg",s=doc.createElementNS(ns,"svg");s.setAttribute("viewBox","0 0 32 38");s.setAttribute("aria-hidden","true");
 function shape(tag,attrs){const n=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);s.append(n);return n;}
 shape("path",{d:"M5 1h9l8 16-9 3z M19 1h8l-8 19-9-3z",fill:"currentColor"});
 shape("circle",{cx:16,cy:24,r:12,fill:"currentColor"});
 shape("circle",{cx:16,cy:24,r:9,fill:"white","fill-opacity":".85"});
 shape("text",{x:16,y:28,"text-anchor":"middle","font-size":11,"font-weight":800,fill:"currentColor"}).textContent=p.count;
 a.append(s,el("span","beagu-honor-medal-label",p.label));return a;
}
function mountParticipation(host,record,policy){
 if(!host)return 0;
 host.querySelectorAll(":scope > [data-beagu-participation]").forEach(n=>n.remove());
 const p=core.participation(record,policy),a=medal(p,record?.schoolId);
 if(!a)return 0;
 a.dataset.beaguParticipation="1";if(p.complete&&policy.level===2)a.dataset.beaguHonorProtected="1";host.prepend(a);return 1;
}
function card(card,record,policy){
 if(!card)return 0;
 const host=card.querySelector(".glory-header-meta.school-count-pair");
 if(card.dataset.schoolId!==record?.schoolId||Number(card.dataset.accessLevel)!==policy?.level)return mountParticipation(host,null,null);
 return mountParticipation(card.querySelector(".glory-header-meta.school-count-pair"),record,policy);
}
function detail(hero,record,policy,context){
 if(!hero)return 0;
 if(context?.schoolId!==record?.schoolId||context?.level!==policy?.level)return mountParticipation(hero.querySelector(".school-count-pair"),null,null);
 return mountParticipation(hero.querySelector(".school-count-pair"),record,policy);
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
  const p=medal(selected.participation,id);if(p)section.append(p);
  else section.append(el("p","","확인된 공개 참여 훈장 없음"));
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
  const awards=el("div","honor-rank-awards"),m=medal(row.participation,row.schoolId);if(m)awards.append(m);
  const g=el("span","beagu-game-medals");awards.append(g);wireTrophies(g,row.schoolId,payload.gameSnapshot,payload.policy.level);line.append(awards);section.append(line);
 }
 host.append(section);return !!ranks;
}

// A historical record is separate from score availability. Never infer a 2026 participation flag.
const historicalYears=[2023,2024,2025];
let historicalIndex=null,historicalSource=null,historicalPending=null;
function installHistorical(index){
 if(index&&index===historicalSource&&historicalIndex)return true;
 historicalSource=null;
 if(!index||!historicalYears.every(y=>index[y] instanceof Set? [...index[y]].every(core.idOK):Array.isArray(index[y])&&index[y].every(core.idOK))){historicalIndex=null;return false;}
 historicalIndex=Object.fromEntries(historicalYears.map(y=>[y,new Set(index[y])]));historicalSource=index;return true;
}
function loadHistorical(){
 if(historicalIndex)return Promise.resolve(true);
 if(historicalPending)return historicalPending;
 // One existing public static file per page, no per-school request or DB call.
 historicalPending=fetch("data/public-2023-2025-school-records-v2.json?v=20261120-historyfull2",{cache:"default"}).then(r=>{if(!r.ok)throw Error("HISTORY_UNAVAILABLE");return r.json();}).then(data=>installHistorical(data?.schoolIdsByYear)).catch(()=>false).finally(()=>{historicalPending=null;});
 return historicalPending;
}
function historicalRecord(id,level){
 if(!historicalIndex||!core.idOK(id)||![0,1,2].includes(level))return null;
 return {schoolId:id,level,scope:"verified_complete_visible_years",years:historicalYears.filter(y=>historicalIndex[y].has(id))};
}
function historicalPolicy(level){return {level,completedOrActiveYears:[2023,2024,2025,2026],visibleYears:historicalYears};}
function historicalCard(node,index){
 if(index!==undefined)installHistorical(index);
 const level=Number(node?.dataset.accessLevel);return card(node,historicalRecord(node?.dataset.schoolId,level),historicalPolicy(level));
}
function authorizedCards(nodes,level,history,edition){
 const cards=[...nodes].filter(n=>core.idOK(n.dataset.schoolId)&&Number(n.dataset.accessLevel)===level);
 const ids=[...new Set(cards.map(n=>n.dataset.schoolId))];
 const projection=root.BeaguHonorData?.project({level,schoolIds:ids,history,edition});
 if(!projection){for(const n of cards)historicalCard(n,history);return 0;}
 const records=new Map(projection.records.map(r=>[r.schoolId,r]));
 let count=0;for(const n of cards)count+=card(n,records.get(n.dataset.schoolId),projection.policy);return count;
}
function authorizedDetail(hero,id,level,history,edition){
 const projection=root.BeaguHonorData?.project({level,schoolIds:[id],history,edition});
 if(!projection)return historicalDetail(hero,id,level,history);
 return detail(hero,projection.records[0],projection.policy,{schoolId:id,level});
}
function historicalDetail(hero,id,level,index){
 if(index!==undefined)installHistorical(index);
 return detail(hero,historicalRecord(id,level),historicalPolicy(level),{schoolId:id,level});
}
function historicalList(item,id,level){
 if(!item)return 0;
 let host=item.querySelector(":scope > .beagu-honor-history-list-slot");
 if(!host){host=el("span","beagu-honor-list-slot beagu-honor-history-list-slot");item.append(host);}
 const record=historicalRecord(id,level);
 const n=mountParticipation(host,record,historicalPolicy(level));host.hidden=!n;
 if(!historicalIndex)void loadHistorical().then(ok=>{if(ok&&item.isConnected&&host.parentNode===item){const n=mountParticipation(host,historicalRecord(id,0),historicalPolicy(0));host.hidden=!n;}});
 return n;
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
let compactDisplayed=false;
function bootHall(){
 if(!doc.getElementById("honor-live"))return;
 const epoch=accessEpoch,id=new URLSearchParams(location.search).get("school_id");
 void loadHistorical().then(ok=>{
  if(epoch!==accessEpoch||!ok||compactDisplayed)return;
  const record=historicalRecord(id,0);
  mountHall({policy:historicalPolicy(0),schools:record?[{...record,name:"선택 학교"}]:[]});
 });
}
function clearSensitive(){
 compactDisplayed=false;accessEpoch++;
 doc.querySelectorAll("[data-beagu-honor-protected]").forEach(n=>{n.remove();});
 const hall=doc.getElementById("honor-live");if(hall)hall.replaceChildren(el("p","honor-status","열람 권한을 다시 확인해 주세요."));
}
root.addEventListener("beagu:participation-logged-out",clearSensitive);
root.addEventListener("beagu:level-state-change",clearSensitive);
root.addEventListener("pagehide",clearSensitive);
root.addEventListener("pageshow",e=>{if(e.persisted)bootHall();});
function mountCompact(data){
 const host=doc.getElementById("honor-live");if(!host||!data)return false;
 compactDisplayed=true;host.replaceChildren();
 const drawAwards=(row,container)=>{
  const p=core.participation({schoolId:row.schoolId,level:2,scope:"verified_complete_visible_years",years:row.years},{level:2,completedOrActiveYears:[2023,2024,2025,2026],visibleYears:[2023,2024,2025,2026]});
  const m=medal(p,row.schoolId);if(m)container.append(m);
  const g=el("span","beagu-game-medals");for(const a of row.awards){const link=root.BeaguGameMedals?.linkAward(row.schoolId,a,core.href(row.schoolId,a.key));if(link)g.append(link);}if(g.childNodes.length)container.append(g);
 };
 if(data.selected){
  const row=data.selected,section=el("section","honor-panel");
  section.append(el("h2","",row.name+"의 훈장"));const awards=el("div","honor-rank-awards");drawAwards(row,awards);section.append(awards,el("p","honor-score","종합 명예포인트 "+row.score+" P"),el("p","honor-status","조사 "+row.participationPoints+" P · 게임 "+row.gamePoints+" P"+(row.rank===null?"":" · 공동순위 포함 "+row.rank+"위")));
  const link=el("a","honor-action","학교 상세정보 보기");link.href="school-report.html?school_id="+row.schoolId;section.append(link);host.append(section);
 }
 const section=el("section","honor-panel");section.append(el("h2","","명예의 전당 TOP10"));
 if(!data.top.length)section.append(el("p","honor-status","확인된 명예포인트가 없습니다."));
 for(const row of data.top){const line=el("div","honor-rank"),name=el("a","",row.name);name.href="school-report.html?school_id="+row.schoolId;line.append(el("strong","",row.rank+"위"),name,el("span","honor-score",row.score+" P"));const awards=el("div","honor-rank-awards");drawAwards(row,awards);line.append(awards);section.append(line);}
 if(data.omittedTies)section.append(el("p","honor-status","공동순위 학교 "+data.omittedTies+"개교 추가 · 화면 표시 한도 100개교"));
 host.append(section);return true;
}
root.BeaguHonorUI=Object.freeze({medal,mountParticipation,card,detail,wireTrophies,mountHall,installHistorical,loadHistorical,historicalCard,historicalDetail,historicalList,listTrophies,authorizedCards,authorizedDetail,clearSensitive,mountCompact,bootHall});
bootHall();
})(window,document);
