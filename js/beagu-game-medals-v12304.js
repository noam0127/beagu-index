/* Isolated UI component. No requests, no storage, no ranking computation.
 * Call mount(host, schoolId, verifiedSnapshot) from the school card adapter
 * only after the official server response contract is integrated. */
(function(){
"use strict";
const kinds=[
 {key:"total",label:"누적포인트 TOP10",description:"학교별 게임 누적포인트 상위 10개교에 주어지는 훈장입니다.",color:"navy",path:"M5 6l3 3 4-5 4 5 3-3-2 9H7z M8 19h8"},
 {key:"volleyFastest",label:"배구 최단시간",description:"선생님배구 승리 최단시간 순위입니다.",color:"slate",path:"M9 3h6 M12 3v3 M12 10v4l3 2 M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"},
 {key:"volleyScore",label:"배구 최고포인트",description:"선생님배구 최고포인트 순위입니다.",color:"gold",path:"M8 4h8v6a4 4 0 0 1-8 0z M8 6H4v2a4 4 0 0 0 4 4 M16 6h4v2a4 4 0 0 1-4 4 M12 14v5 M8 20h8"},
 {key:"runScore",label:"교직생활 최고포인트",description:"험난한 교직생활 최고포인트 순위입니다.",color:"green",path:"M9 6V4a3 3 0 0 1 6 0v2 M7 6h10a3 3 0 0 1 3 3v11H4V9a3 3 0 0 1 3-3z M8 14h8v3H8z"}
];
const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
const rankOK=rank=>Number.isSafeInteger(rank)&&rank>=1&&rank<=10;
function node(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e;}
function pictogram(path){
 const ns="http://www.w3.org/2000/svg",s=document.createElementNS(ns,"svg"),p=document.createElementNS(ns,"path");
 s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");
 p.setAttribute("d",path);p.setAttribute("fill","none");p.setAttribute("stroke","currentColor");p.setAttribute("stroke-width","1.8");p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");s.append(p);return s;
}
function select(snapshot,schoolId){
 if(!idOK(schoolId)||!snapshot||snapshot.scope!=="verified_complete"||!snapshot.categories)return [];
 return kinds.flatMap(k=>{
  const rows=snapshot.categories[k.key];
  if(!Array.isArray(rows)||rows.length>10||rows.some(r=>!r||!idOK(r.schoolId)||!rankOK(r.rank))||new Set(rows.map(r=>r.schoolId)).size!==rows.length||new Set(rows.map(r=>r.rank)).size!==rows.length)return [];
  const match=rows.find(r=>r.schoolId===schoolId);
  return match?[{...k,rank:match.rank}]:[];
 });
}
let dialog,previousFocus;
function close(){if(dialog?.open)dialog.close();}
function open(k,button){
 if(dialog?.open)close();
 if(!dialog){
  dialog=node("dialog","beagu-medal-dialog");
  dialog.setAttribute("aria-label","게임 훈장 안내");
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
  b.setAttribute("aria-label",k.label+" "+(k.key==="total"?"상위 10개교":k.rank+"위"));
  b.append(pictogram(k.path),node("span","",k.key==="total"?"TOP10":String(k.rank)));
  b.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();open(k,b);});
  host.append(b);
 }
}
window.BeaguGameMedals=Object.freeze({mount,select});
})();