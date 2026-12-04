/* Independent UI adapter; call only with authorized data. No fetch, storage or background work. */
(function(root,doc){
"use strict";
const core=root.BeaguHonorCore;
if(!core)return;
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function medal(p,id){
 if(!p?.count||!core.idOK(id))return null;
 const a=el("span","beagu-honor-medal "+(p.full?"honor-gold":p.count>=3?"honor-silver":p.count===2?"honor-bronze":"honor-green"));
 a.setAttribute("role","img");a.setAttribute("aria-label",p.label);a.title=p.label;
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
function clearSensitive(){
 doc.querySelectorAll("[data-beagu-honor-protected]").forEach(n=>{n.remove();});
}
root.addEventListener("beagu:participation-logged-out",clearSensitive);
root.addEventListener("beagu:level-state-change",clearSensitive);
root.addEventListener("pagehide",clearSensitive);
root.BeaguHonorUI=Object.freeze({medal,mountParticipation,card,detail,installHistorical,loadHistorical,historicalCard,historicalDetail,historicalList,authorizedCards,authorizedDetail,clearSensitive});
})(window,document);
