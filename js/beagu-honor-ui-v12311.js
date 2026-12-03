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
 a.dataset.beaguParticipation="1";host.prepend(a);return 1;
}
function card(card,record,policy){
 if(!card||card.dataset.schoolId!==record?.schoolId||Number(card.dataset.accessLevel)!==policy?.level)return 0;
 return mountParticipation(card.querySelector(".glory-header-meta.school-count-pair"),record,policy);
}
function detail(hero,record,policy,context){
 if(!hero||context?.schoolId!==record?.schoolId||context?.level!==policy?.level)return 0;
 return mountParticipation(hero.querySelector(".school-count-pair"),record,policy);
}
function wireTrophies(host,schoolId,snapshot,level){
 if(!host)return 0;
 const api=root.BeaguGameMedals;
 const medals=[1,2].includes(level)&&core.gameIndex(snapshot)&&core.idOK(schoolId)&&api?api.select(snapshot,schoolId):[];
 // Rebuild only this dedicated trophy host. The original card, points and play link are untouched.
 host.replaceChildren();host.hidden=!medals.length;host.classList.add("beagu-game-medals");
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
root.BeaguHonorUI=Object.freeze({medal,mountParticipation,card,detail,wireTrophies,mountHall});
})(window,document);
