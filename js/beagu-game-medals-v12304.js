/* Isolated UI component. No requests, no storage, no ranking computation.
 * Call mount(host, schoolId, verifiedSnapshot) from the school card adapter
 * only after the official server response contract is integrated. */
(function(){
"use strict";
const kinds=[
 {key:"total",label:"게임포인트 TOP10",description:"학교별 게임포인트 상위 10개교에 주어지는 게임기록훈장입니다.",color:"navy",path:"M5 6l3 3 4-5 4 5 3-3-2 9H7z M8 19h8"},
 {key:"volleyFastest",label:"선생님배구 최단시간",description:"선생님배구 1.0 승리 최단시간 순위입니다.",color:"slate",path:"M9 3h6 M12 3v3 M12 10v4l3 2 M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"},
 {key:"volleyScore",label:"선생님배구 최고포인트",description:"선생님배구 1.0 최고포인트 순위입니다.",color:"gold",path:"M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z M12 3c-4 5-4 9 0 13 M4 8c5 0 9 3 12 9 M20 7c-4 0-8 2-11 6"},
 {key:"runScore",label:"험난한 교직생활 최고포인트",description:"험난한 교직생활 최고포인트 순위입니다.",color:"green",path:"M9 6V4a3 3 0 0 1 6 0v2 M7 6h10a3 3 0 0 1 3 3v11H4V9a3 3 0 0 1 3-3z M8 14h8v3H8z"}
];
const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
const rankOK=rank=>Number.isSafeInteger(rank)&&rank>=1&&rank<=10;
function node(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
function pictogram(path){
 const ns="http://www.w3.org/2000/svg",s=document.createElementNS(ns,"svg");
 s.setAttribute("viewBox","0 0 32 25");s.setAttribute("aria-hidden","true");
 function shape(d,fill="none",width="1.4",transform=""){
  const p=document.createElementNS(ns,"path");p.setAttribute("d",d);p.setAttribute("fill",fill);p.setAttribute("stroke","currentColor");p.setAttribute("stroke-width",width);p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");if(transform)p.setAttribute("transform",transform);s.append(p);
 }
 shape("M8 5H3v3c0 4 3 6 7 6M24 5h5v3c0 4-3 6-7 6");
 shape("M7 2h18v7c0 6-4 9-9 9S7 15 7 9Z","var(--medal-bg)");
 shape("M16 18v4M11 23h10","none","1.8");
 shape(path,"none","1.8","translate(10 4) scale(.5)");
 return s;
}
function select(snapshot,schoolId){
 if(!idOK(schoolId)||!snapshot||snapshot.scope!=="verified_complete"||!snapshot.categories)return [];
 const selected=kinds.flatMap(k=>{
  const rows=snapshot.categories[k.key];
  if(!Array.isArray(rows)||rows.length>10||rows.some(r=>!r||!idOK(r.schoolId)||!rankOK(r.rank))||new Set(rows.map(r=>r.schoolId)).size!==rows.length||new Set(rows.map(r=>r.rank)).size!==rows.length)return [];
  const match=rows.find(r=>r.schoolId===schoolId);
  return match?[{...k,rank:match.rank}]:[];
 });
 return window.BeaguHonorCore?.ordered(selected)||selected.sort((a,b)=>a.rank-b.rank);
}
let dialog,previousFocus;
function close(){if(dialog?.open)dialog.close();}
function open(k,button){
 if(dialog?.open)close();
 if(!dialog){
  dialog=node("dialog","beagu-medal-dialog");
  dialog.setAttribute("aria-label","게임기록훈장 안내");
  dialog.addEventListener("click",e=>{if(e.target===dialog)close();e.stopPropagation();});
  dialog.addEventListener("close",()=>{if(previousFocus?.isConnected)previousFocus.focus();});
  document.body.append(dialog);
 }
 previousFocus=button;
 const title=node("h2","",k.label),rank=node("strong","beagu-medal-rank",k.key==="total"?"전국 상위 10개교":"전국 "+k.rank+"위"),desc=node("p","",k.description);
 const link=node("a","beagu-medal-link","명예의 전당 보기");
 link.href="arcade-history.html?game="+(k.key==="runScore"?"teacher_run_retirement":"volleyball_25")+"&rank="+encodeURIComponent(k.key);
 const x=node("button","beagu-medal-close","닫기");x.type="button";x.addEventListener("click",close);
 dialog.replaceChildren(title,rank,desc,link,x);dialog.showModal();x.focus();
}
function mount(host,schoolId,verifiedSnapshot){
 const medals=select(verifiedSnapshot,schoolId);
 host.replaceChildren();host.hidden=!medals.length;host.classList.add("beagu-game-medals");
 for(const k of medals){
  const b=node("button","beagu-game-medal "+k.color);b.type="button";
  b.setAttribute("aria-label","게임기록훈장 · "+k.label+" "+k.rank+"위");
  b.append(pictogram(k.path),node("span","",k.key==="total"?"TOP10":String(k.rank)));
  b.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();open(k,b);});
  host.append(b);
 }
}
// Reuse the same trophy glyph on a compact server-authorized award row.
function linkAward(schoolId,award,href){
 const k=kinds.find(k=>k.key===award?.key);
 if(!k||!idOK(schoolId)||!rankOK(award.rank)||typeof href!=="string"||!href.startsWith("honor-hall.html?"))return null;
 const a=node("a","beagu-game-medal "+k.color);a.href=href;a.title=window.BeaguHonorCore?.gameTitle(award)||"게임기록훈장 · "+k.label+" "+award.rank+"위";a.setAttribute("aria-label",a.title+" · 명예의 전당");a.dataset.honorRank=String(award.rank);
 a.append(pictogram(k.path),node("span","",k.key==="total"?"TOP10":String(award.rank)));return a;
}
function guideItems(){return kinds.map(k=>{const icon=node("span","beagu-game-medal "+k.color);icon.append(pictogram(k.path));return {key:k.key,label:k.label,description:k.description,icon};});}
window.BeaguGameMedals=Object.freeze({mount,select,linkAward,guideItems});
})();