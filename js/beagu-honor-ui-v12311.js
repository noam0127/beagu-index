/* Independent UI adapter; call only with authorized data. No fetch, storage or background work. */
(function(root,doc){
"use strict";
const core=root.BeaguHonorCore;
if(!core)return;
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
// Keep one live set of controls. Reads may finish in any order.
function placeHonors(host,slots,anchor=null){
 if(!host)return;
 const entries=Object.entries(slots).filter(([,node])=>node).map(([family,node])=>({family,node}));
 for(const {family,node} of core.ordered(entries)){
  node.dataset.honorFamily=family;
  if(anchor){
   if(anchor.nextElementSibling!==node)anchor.after(node);
  }else if(node.parentNode!==host||node!==host.lastElementChild)host.append(node);
  anchor=node;
 }
}
function alignHeading(heading){
 const name=heading?.querySelector(':scope > .school-name-text,:scope > #schoolName');
 if(name)placeHonors(heading,{
  first:heading.querySelector(':scope > .beagu-first-participation-badge'),
  participation:heading.querySelector(':scope > :is(.beagu-honor-card-slot,.beagu-honor-detail-slot)'),
  game:heading.querySelector(':scope > :is(.beagu-honor-trophy-slot,.beagu-feed-trophies)')
 },name);
}
// Reuse cached public readers. The optional index never starts for a cold feed.
let lastIndex;
async function recommendationIndex(directory,includeGames=true){
 const loader=includeGames&&root.BeaguGameRankUI?.loader;
 const [history,snapshot]=await Promise.all([readPublicHistory(false).catch(()=>null),loader?loader.load().catch(()=>null):null]);
 const first=root.BeaguFirstParticipation?.schools||[];
 if(lastIndex&&lastIndex.directory===directory&&lastIndex.history===history&&lastIndex.snapshot===snapshot&&lastIndex.first===first)return lastIndex.value;
 const value=core.honorIndex(directory,publicParticipation,first,snapshot);
 lastIndex={directory,history,snapshot,first,value};return value;
}
// A sprout is a navigation marker only, never an earned medal or points.
function sproutLink(id,preview=false){
 if(!preview&&!core.idOK(id))return null;
 const a=el(preview?"span":"a","beagu-honor-medal honor-sprout");
 const icon=el("span","honor-sprout-icon","🌱");icon.setAttribute("aria-hidden","true");a.append(icon);
 const label="새싹 · 우리 학교의 이야기 시작하기";
 if(!preview)a.href=core.href(id);
 a.setAttribute("aria-label",label+(preview?"":" · 명예의 전당"));a.title=label;
 return a;
}
function medal(p,id,preview=false){
 if(!Number.isInteger(p?.count)||p.count<1||p.count>4||(!preview&&!core.idOK(id)))return null;
 const {key:kind,label:grade}=core.levels[p.count];
 const a=el(preview?"span":"a","beagu-honor-medal honor-"+kind);
 const label=grade+" · "+p.count+"개년 참여"+(p.complete===false?" · 2026 미확인":"");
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
 alignHeading(heading);
 if(node.dataset.schoolId!==record?.schoolId||!core.idOK(node.dataset.schoolId))return showPublicParticipation(host,"");
 return showPublicParticipation(host,node.dataset.schoolId);
}
function detail(hero,record,policy,context){
 if(!hero)return 0;
 const host=publicSlot(hero.querySelector(".beagu-report-name-row"),"beagu-honor-detail-slot");
 alignHeading(host?.parentNode);
 if(context?.schoolId!==record?.schoolId||!core.idOK(context?.schoolId))return showPublicParticipation(host,"");
 return showPublicParticipation(host,context.schoolId);
}
function wireTrophies(host,schoolId,snapshot,level){
 if(!host)return 0;
 const api=root.BeaguGameMedals;
 const medals=[0,1,2].includes(level)&&core.gameIndex(snapshot)&&core.idOK(schoolId)&&api?api.select(snapshot,schoolId):[];
 // Rebuild only this dedicated trophy host. The original card, points and play link are untouched.
 host.replaceChildren();host.hidden=!medals.length;host.dataset.beaguHonorProtected="1";host.classList.add("beagu-game-medals");
 if(!medals.length)return 0;
 const temp=el("span");api.mount(temp,schoolId,snapshot);
 const buttons=[...temp.querySelectorAll(".beagu-game-medal")];
 if(buttons.length!==medals.length){host.hidden=true;return 0;}
 medals.forEach((m,i)=>{
  const old=buttons[i],a=el("a",old.className);a.href=core.href(schoolId,m.key);
  a.setAttribute("aria-label",core.gameTitle(m)+" · 명예의 전당");
  a.title=core.gameTitle(m);a.dataset.honorRank=String(m.rank);
  a.append(...old.childNodes);if(host.classList.contains("honor-selected-trophies"))host.append(hallTrophy(a,m));else host.append(a);
 });return medals.length;
}
// Public school name only; one cacheable static directory read on the hall page.
let hallDirectory,directoryNames;
function readHallDirectory(){
 if(!hallDirectory)hallDirectory=fetch("data/public-compare-school-directory-v1.json",{cache:"default"}).then(r=>{if(!r.ok)throw Error("DIRECTORY_UNAVAILABLE");return r.json();}).then(data=>{
  if(!Array.isArray(data?.rows))throw Error("INVALID_DIRECTORY");
  return new Map(data.rows.filter(r=>Array.isArray(r)&&core.idOK(r[0])&&typeof r[1]==="string"&&r[1].trim()).map(r=>[r[0],r[1].trim()]));
 }).catch(()=>null).then(names=>(directoryNames=names));
 return hallDirectory;
}
function schoolHallHeading(section,id,name){
 const known=typeof name==="string"&&name.trim()&&name!=="선택 학교";
 const title=el("h2","honor-school-heading",(known?name.trim():"학교명 확인 중"));
 section.append(title);
 if(known||!core.idOK(id))return;
 void readHallDirectory().then(names=>{
  const schoolName=names?.get(id);
  if(title.isConnected&&new URLSearchParams(root.location.search).get("school_id")===id)title.textContent=schoolName||"학교명 확인 불가";
 });
}
const hallTrophyReads=new WeakMap();
function hallShareActions(section,id){
 if(core.idOK(id))section.dataset.schoolId=id;
 // Keep the public distinction inside the same cabinet as the participation
 // medal and trophies. It carries no score, award rank or extra photo action.
 const first=root.BeaguFirstParticipation?.get(id);
 const glyph=first&&root.BeaguFirstParticipation.icon?.(first.kind);
 const participation=section.querySelector(".honor-selected-awards > .beagu-honor-public-hall-slot");
 if(glyph&&participation){
  const award=el("div","honor-award-item honor-first-award"),art=el("div","honor-award-art");
  award.dataset.firstKind=first.kind;
  award.tabIndex=0;root.BeaguFirstParticipation.explain?.(award,award,first);
  award.title=core.families.first.label+" · "+first.title+" · "+first.description;
  award.setAttribute("role","img");award.setAttribute("aria-label",first.label+" · "+award.title);
  art.append(glyph);award.append(art,el("strong","honor-award-name",core.families.first.label+" · "+first.label));
  const cabinet=participation.parentNode;
  placeHonors(cabinet,{first:award,participation,game:cabinet.querySelector(".honor-selected-trophies")});
 }
 const actions=el("div","honor-share-actions");
 const photo=el("button","honor-share-action honor-photo-action");photo.type="button";
 photo.append(el("span","honor-share-icon","📷"),el("strong","","인증샷"),el("small","","학교명 자동 모자이크"));
 // The public panel mounts before either network response. Wait until
 // both readers settle so a quick tap cannot save just the static glyph.
 photo.disabled=true;
 Promise.resolve().then(()=>Promise.allSettled([publicHistoryPending,hallTrophyReads.get(section)]))
  .then(()=>{photo.disabled=false;});
 const boast=el("a","honor-share-action honor-boast-action");
 boast.href="https://indischool.com/tweets/channels/lounge";boast.target="_blank";boast.rel="noopener noreferrer";
 boast.append(el("span","honor-share-icon","🏆"),el("strong","","자랑하기"),el("small","","인디스쿨 라운지 ↗"));
 actions.append(photo,boast);section.append(actions);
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
  const section=el("section","honor-panel");section.classList.add("honor-school-panel");schoolHallHeading(section,id,selected.name);
  const awards=el("div","honor-selected-awards");section.append(awards);
  const badgeHost=el("span","beagu-honor-public-hall-slot");awards.append(badgeHost);showPublicParticipation(badgeHost,id);
  const trophies=el("div","beagu-game-medals honor-selected-trophies");awards.append(trophies);wireTrophies(trophies,id,payload.gameSnapshot,payload.policy.level);
  const note=el("p","honor-status honor-selected-status");section.append(note);
  if(selected.score!==null)section.append(el("p","honor-score","종합 명예포인트 "+selected.score+" P"));
  hallShareActions(section,id);const link=el("a","honor-action","학교 상세정보 보기");link.href="school-report.html?school_id="+id;section.append(link);host.append(section);
  mountPublicHallTrophies(awards,note,id,accessEpoch);
 }
 return !!selected;
}

// A historical record is separate from score availability. Never infer a 2026 participation flag.
const historicalYears=[2023,2024,2025];
const participationYears=[...historicalYears,2026];
let historicalIndex=null,historicalSource=null,public2026=null,publicHistoryPending=null,publicHistorySettled=false;
let historicalData=null,historicalPending=null,manual2026Data=null,manual2026Pending=null,publicHistoryComplete=null,publicHistoryLast=null;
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
async function fetchManualParticipation2026(){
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
function readManualParticipation2026(){
 if(manual2026Data)return Promise.resolve(manual2026Data);
 if(!manual2026Pending){
  const task=fetchManualParticipation2026().then(data=>{if(data)manual2026Data=data;return data;}).finally(()=>{if(manual2026Pending===task)manual2026Pending=null;});
  manual2026Pending=task;
 }
 return manual2026Pending;
}
function readHistoricalData(){
 if(historicalData)return Promise.resolve(historicalData);
 if(!historicalPending){
  const task=fetch("data/public-2023-2025-school-records-v2.json?v=20261120-historyfull2",{cache:"default"}).then(r=>{if(!r.ok)throw Error("HISTORY_UNAVAILABLE");return r.json();}).then(data=>{
   const history=Object.fromEntries(historicalYears.map(y=>[y,data?.schoolIdsByYear?.[y]]));
   if(!historicalYears.every(y=>validIds(history[y])))throw Error("INVALID_PUBLIC_HISTORY");
   return historicalData={...data,schoolIdsByYear:history};
  }).finally(()=>{if(historicalPending===task)historicalPending=null;});
  historicalPending=task;
 }
 return historicalPending;
}
function readPublicHistory(retry=true){
 // Explicit reads retry only failed public sources; successful sources stay cached.
 if(publicHistoryComplete)return publicHistoryComplete;
 if(!retry&&publicHistoryLast)return publicHistoryLast;
 if(!publicHistoryPending){
  // Keep the shared attempt pending until both sources settle, even if history fails first.
  const task=Promise.allSettled([readHistoricalData(),readManualParticipation2026()]).then(([history,result])=>{
   if(history.status!=="fulfilled")throw history.reason;
   const data=history.value,manual=result.status==="fulfilled"?result.value:null;
   const combined={schoolIdsByYear:{...data.schoolIdsByYear,...(manual?{2026:manual.ids}:{})},publicParticipation2026:manual?.certificate??null};
   if(!installPublicHistory(combined))throw Error("INVALID_PUBLIC_HISTORY");
   if(manual)publicHistoryComplete=task;
   // Keep the original history consumers separate from the badge-only projection.
   return data;
  }).finally(()=>{publicHistorySettled=true;if(publicHistoryPending===task)publicHistoryPending=null;});
  publicHistoryLast=publicHistoryPending=task;
 }
 return publicHistoryPending;
}
function loadHistorical(retry=true){return readPublicHistory(retry).then(()=>true,()=>false);}
function publicParticipation(id){
 if(!core.idOK(id)||!historicalIndex)return null;
 const years=participationYears.filter(y=>y===2026?public2026?.has(id):historicalIndex[y].has(id));
 const count=years.length,complete=public2026!==null,full=complete&&count===4;
 return {years,count,complete,full,label:count?count+"개년 참여"+(complete?"":" (공개 기록 2023~2025 · 2026 미확인)"):""};
}
const participationPaint=new WeakMap();
// Each additional verified participation year raises an award by exactly one stage.
const nextMedalGoals=core.levels.slice(1).map(g=>({key:g.key,label:g.icon+' '+g.label+' 받으러 가기'}));
function syncNextMedalCTA(host,id,participation){
 if(!host?.classList.contains("beagu-honor-public-hall-slot"))return;
 const awards=host.parentNode,panel=awards?.parentNode;
 if(!awards?.classList.contains("honor-selected-awards")||!panel?.classList.contains("honor-school-panel"))return;
 let container=panel.querySelector(":scope > .honor-next-medal");
 const isSprout=participation?.count===0&&participation.complete===true&&directoryNames?.has(id);
 const stage=core.idOK(id)&&participation?.complete===true&&!participation.years.includes(2026)&&(participation.count>0||isSprout)
  ?nextMedalGoals[participation.count]:null;
 if(!stage){container?.remove();return;}
 if(!container){container=el("div","honor-next-medal");awards.after(container);}
 const link=el("a","honor-next-medal-cta honor-next-medal-"+stage.key,stage.label);
 link.href="/go/survey/";link.target="_blank";link.rel="noopener noreferrer";
 link.setAttribute("aria-label",stage.label+" · 2026년 배구지수 조사 참여 (새 탭)");
 container.replaceChildren(
  el("p","honor-next-medal-status","2026년 공개 참여 기록이 아직 확인되지 않았습니다."),
  link,
  el("small","honor-next-medal-hint","조사 참여가 공개 기록에 반영된 뒤 역대참여율훈장 상태가 갱신됩니다.")
 );
 if(isSprout){
  const game=el("a","honor-sprout-game-cta","🏆 게임하러 가기");
  game.href="teacher-volleyball.html?school_id="+encodeURIComponent(id);
  game.setAttribute("aria-label","선택한 학교로 선생님배구 게임하러 가기");
  container.append(game);
 }
}
function showPublicParticipation(host,id,observe=true){
 if(!host)return 0;
 host.dataset.publicParticipationSchool=core.idOK(id)?id:"";
 // Hydration and automatic carousels may join a read, but cannot restart a failed one.
 if(observe&&core.idOK(id)&&(!publicHistorySettled||publicHistoryPending))void loadHistorical(false).then(ok=>{if(ok&&host.isConnected&&host.dataset.publicParticipationSchool===id)showPublicParticipation(host,id,false);});
 const p=publicParticipation(id),zero=p?.count===0&&p.complete===true;
 // Only a confirmed registered school with all years known can receive the marker.
 // One shared cached directory read; late replies cannot repaint a reused card.
 if(zero&&directoryNames===undefined)void readHallDirectory().then(()=>{
  if(host.isConnected&&host.dataset.publicParticipationSchool===id)showPublicParticipation(host,id,false);
 });
 const sprout=zero&&directoryNames?.has(id)===true;
 const stamp=JSON.stringify([id,p?.years||[],p?.complete??null,sprout]);
 const prior=participationPaint.get(host);
 if(prior?.stamp===stamp&&publicHistorySettled&&(!prior.count||host.querySelector(":scope > [data-beagu-participation]"))){syncNextMedalCTA(host,id,p);return prior.count;}
 host.querySelectorAll(":scope > [data-beagu-participation]").forEach(n=>n.remove());
 const a=sprout?sproutLink(id):medal(p,id);
 if(a){a.dataset.beaguParticipation="1";
 if(!sprout&&host.classList.contains("beagu-honor-public-hall-slot")){
  const art=el("span","honor-award-art");art.append(a.firstElementChild);
  a.append(art,el("strong","honor-award-name",core.levels[p.count].label),el("span","honor-award-condition",p.count+"개년 조사 참여"),el("span","honor-award-condition honor-award-years",p.years.join(" · ")));
  if(!p.complete)a.append(el("span","honor-award-condition","2026년 공개 기록 미확인"));
 }
 host.append(a);}
 // Public badge is deliberately never marked as protected or sourced from a session.
 host.hidden=!a;
 syncNextMedalCTA(host,id,p);
 participationPaint.set(host,{stamp,count:a?1:0});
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
 if(!item||![0,1,2].includes(level)||typeof currentLevel!=="function"||!root.BeaguGameRankUI?.loader)return;
 const epoch=accessEpoch;
 const host=el("span","beagu-honor-list-slot beagu-game-medals");host.hidden=true;host.dataset.beaguHonorProtected="1";item.append(host);
 root.BeaguGameRankUI.loader.load().then(snapshot=>{
  if(epoch!==accessEpoch||!item.isConnected||host.parentNode!==item||currentLevel()!==level){host.remove();return;}
  if(!wireTrophies(host,id,snapshot,level))host.remove();
 }).catch(()=>host.remove());
}
// Home TOP10 trophies derive only from the existing anonymous official game snapshot.
function publicListTrophies(item,id){
 if(!item||!core.idOK(id)||!root.BeaguGameRankUI?.loader)return;
 const api=root.BeaguGameMedals;
 if(!api?.select||!api?.linkAward)return;
 const host=el("span","beagu-honor-list-slot beagu-game-medals");host.hidden=true;item.append(host);
 void root.BeaguGameRankUI.loader.load().then(snapshot=>{
  if(!item.isConnected||host.parentNode!==item||!core.gameIndex(snapshot)){host.remove();return;}
  for(const award of api.select(snapshot,id)){
   const link=api.linkAward(id,award,core.href(id,award.key));
   if(link)host.append(link);
  }
  if(host.childNodes.length)host.hidden=false;else host.remove();
 }).catch(()=>host.remove());
}
let compactDisplayed=false,hallManaged=false;
function hallTrophy(link,award,isPublic=false){
 const item=el("div","honor-award-item");if(!isPublic)item.dataset.beaguHonorProtected="1";
 const art=el("div","honor-award-art");art.append(link);
 item.append(art,el("strong","honor-award-name",core.families.game.label+" · "+(core.labels[award.key]||award.label)),el("span","honor-award-condition","전국 TOP10"),el("span","honor-award-condition honor-award-rank",award.rank+"위"));
 return item;
}
// An empty verified public TOP10 is an invitation to play, not an error state.
function showEmptyTrophyCTA(note,id){
 if(!core.idOK(id))return;
 note.replaceChildren();note.hidden=false;
 note.append(el("span","honor-empty-trophy-message","획득한 게임기록훈장 없음"));
 const link=el("a","honor-empty-trophy-cta","🏆 게임기록훈장 받으러 가기");
 link.href="teacher-volleyball.html?school_id="+encodeURIComponent(id);
 link.setAttribute("aria-label","선택한 학교로 선생님배구 게임에 참여해 게임기록훈장 받으러 가기");
 note.append(link);
}
// The official game TOP10 snapshot is already public; no honor_hall session or survey data is used.
let publicHallRankLoader=null;
function mountPublicHallTrophies(awards,note,id,ticket){
 if(!core.idOK(id))return;
 const api=root.BeaguGameRankSnapshot,reader=root.BeaguOfficialSchoolRankReader,medals=root.BeaguGameMedals;
 const current=()=>ticket===accessEpoch&&awards.isConnected&&new URLSearchParams(root.location.search).get("school_id")===id;
 if(!api?.createLoader||typeof reader!=="function"||!medals?.select||!medals?.linkAward){note.textContent="공개 게임 순위 자료 확인 불가";return;}
 if(!publicHallRankLoader)publicHallRankLoader=api.createLoader(reader);
 note.textContent="학교별 게임기록훈장 확인 중";
 const read=publicHallRankLoader.load().then(snapshot=>{
  if(!current())return;
  const found=medals.select(snapshot,id),g=el("span","beagu-game-medals honor-selected-trophies");
  for(const award of found){
   const link=medals.linkAward(id,award,core.href(id,award.key));
   if(link){link.href="arcade-history.html?rank="+encodeURIComponent(award.key);g.append(hallTrophy(link,award,true));}
  }
  awards.querySelectorAll(":scope > .honor-selected-trophies").forEach(n=>n.remove());
  if(g.childNodes.length)awards.append(g);
  if(g.childNodes.length){note.replaceChildren();note.hidden=true;}
  else showEmptyTrophyCTA(note,id);
 }).catch(()=>{if(current()){note.hidden=false;note.textContent="공개 게임 순위 자료 확인 불가";}});
 hallTrophyReads.set(awards.parentNode,read);
}
function setHallStatus(state,refresh=true){
 const host=doc.getElementById("honor-live");if(!host)return;
 hallManaged=true;compactDisplayed=false;const ticket=++accessEpoch;host.replaceChildren();
 const id=new URLSearchParams(root.location.search).get("school_id");
 if(!core.idOK(id))return;
 const school=el("section","honor-panel honor-school-panel");schoolHallHeading(school,id);
 const awards=el("div","honor-selected-awards"),badge=el("span","beagu-honor-public-hall-slot");awards.append(badge);school.append(awards);
 const messages={checking:"공개 참여 기록 확인 중",loading:"학교별 게임기록훈장 확인 중",locked:"공개 게임기록훈장을 확인하고 있습니다.",error:"학교별 게임기록훈장 확인 불가",limited:"학교별 게임기록훈장 조회 제한",invalid:"학교별 게임기록훈장 자료 미확인"};
 const note=el("p","honor-status honor-selected-status",messages[state]||"현재 확인된 학교별 종합 집계가 없습니다.");school.append(note);
 hallShareActions(school,id);const link=el("a","honor-action","학교 상세정보 보기");link.href="school-report.html?school_id="+id;school.append(link);host.append(school);
 showPublicParticipation(badge,id);
 mountPublicHallTrophies(awards,note,id,ticket);
 if(state==='locked'||state==='error'){
  const records=el('div','honor-game-records');school.append(records);
  appendPublicTotal(records,id,()=>ticket===accessEpoch&&records.isConnected);
 }
 if(refresh)void loadHistorical().then(ok=>{if(ok&&ticket===accessEpoch&&badge.isConnected)showPublicParticipation(badge,id,false);});
}
function bootHall(){
 if(hallManaged||!doc.getElementById("honor-live"))return;
 const epoch=accessEpoch,id=new URLSearchParams(location.search).get("school_id");
 if(!core.idOK(id))return;
 void loadHistorical().then(ok=>{
  if(epoch!==accessEpoch||compactDisplayed||hallManaged)return;
  if(!ok){setHallStatus("unavailable",false);return;}
  const record=historicalRecord(id,0);
  mountHall({policy:historicalPolicy(0),schools:record?[{...record,name:"선택 학교"}]:[]});
 });
}
function clearSensitive(){
 lastIndex=null;compactDisplayed=false;accessEpoch++;hallRankLoader?.clear();
 doc.querySelectorAll("[data-beagu-honor-protected]").forEach(n=>{n.remove();});
 const hall=doc.getElementById("honor-live");if(hall){hall.replaceChildren();if(core.idOK(new URLSearchParams(root.location.search).get("school_id")))hall.append(el("p","honor-status","열람 권한을 다시 확인해 주세요."));}
}
root.addEventListener("beagu:participation-logged-out",clearSensitive);
root.addEventListener("beagu:level-state-change",clearSensitive);
root.addEventListener("pagehide",clearSensitive);
root.addEventListener("pageshow",e=>{if(e.persisted)bootHall();});
// Compact records are server-authorized. Do not derive cumulative game scores
// from honor points or from the limited TOP10 board.
let hallRankLoader=null;
function appendPublicTotal(records,schoolId,current){
 const total=el("strong","honor-record-value","조회 중");
 const totalLine=el("div","honor-record-line");totalLine.append(el("span","","게임포인트"),total);records.append(totalLine);
 const totalAPI=root.BeaguSchoolGamePoints;
 if(totalAPI?.readTotals){
  void totalAPI.readTotals([schoolId]).then(totals=>{
   if(!current())return;const value=totals.get(schoolId);
   total.textContent=Number.isSafeInteger(value)&&value>=0?value.toLocaleString("ko-KR")+" P":"미집계";
  }).catch(()=>{if(current())total.textContent="조회 실패";});
 }else total.textContent="조회 불가";
}
function selectedGameRecords(section,row,ticket){
 const current=()=>ticket===accessEpoch&&compactDisplayed&&section.isConnected;
 const records=el("div","honor-game-records");
 appendPublicTotal(records,row.schoolId,current);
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
 const note=el("p","honor-status","최고기록은 공식 학교별 TOP10에서 확인된 기록만 표시합니다. 게임포인트와 명예포인트는 별도입니다.");
 const link=el("a","honor-action","학교별 게임 기록 보기");link.href="arcade-history.html?rank=total";
 section.append(el("h3","","학교별 게임 기록"),records,note,link);
}
function mountCompact(data){
 const host=doc.getElementById("honor-live");if(!host||!data)return false;
 compactDisplayed=true;hallManaged=true;const ticket=++accessEpoch;host.replaceChildren();
 const drawAwards=(row,container)=>{
  const badgeHost=el("span","beagu-honor-public-hall-slot");container.append(badgeHost);showPublicParticipation(badgeHost,row.schoolId);
  const g=el("span","beagu-game-medals honor-selected-trophies");
  for(const a of core.ordered(row.awards)){
   const link=root.BeaguGameMedals?.linkAward(row.schoolId,a,core.href(row.schoolId,a.key));
   if(link){link.href="arcade-history.html?rank="+encodeURIComponent(a.key);link.title=core.gameTitle(a);link.setAttribute("aria-label",link.title+" · 게임 기록 보기");g.append(hallTrophy(link,a));}
  }
  if(g.childNodes.length)container.append(g);
 };
 if(data.selected){
  const row=data.selected,section=el("section","honor-panel honor-school-panel");
  schoolHallHeading(section,row.schoolId,row.name);
  const awards=el("div","honor-selected-awards");section.append(awards);drawAwards(row,awards);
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
  hallShareActions(section,row.schoolId);const link=el("a","honor-action","학교 상세정보 보기");link.href="school-report.html?school_id="+row.schoolId;section.append(link);host.append(section);
  if(!row.awards.length){const note=el("p","honor-status honor-selected-status");awards.after(note);mountPublicHallTrophies(awards,note,row.schoolId,ticket);}
  selectedGameRecords(section,row,ticket);
 }else if(core.idOK(new URLSearchParams(root.location.search).get("school_id"))){
  setHallStatus("unavailable",false);return true;
 }
 return true;
}
root.BeaguHonorUI=Object.freeze({placeHonors,alignHeading,recommendationIndex,medal,mountParticipation,card,detail,wireTrophies,mountHall,installHistorical,installPublicHistory,readPublicHistory,publicParticipation,loadHistorical,historicalCard,historicalDetail,historicalList,listTrophies,publicListTrophies,authorizedCards,authorizedDetail,clearSensitive,mountCompact,bootHall,setHallStatus,previewMedal:count=>medal({count},null,true),previewSprout:()=>sproutLink(null,true)});
bootHall();
})(window,document);
