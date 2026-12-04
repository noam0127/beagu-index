/* R4 isolated card UI. No network or automatic data activation. Mount only from an authenticated, current complete projection; never download a protected full school universe to a browser. */
(function(root,doc){root.BeaguGrowthCardUI=(function makeCardUI(root,doc){
"use strict";
const badges=root.BeaguGrowthBadges, idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
const point=n=>typeof n==='number'&&Number.isSafeInteger(n*4)&&n>=0;
function model(projection,ctx){
 if(!badges||ctx?.level!==2||ctx.verified!==true||ctx.demo||!idOK(ctx.schoolId)||!ctx.directoryRevision||!ctx.snapshotId||projection?.scope!=="verified_complete_growth_honor_v2"||projection.policy!==badges.policy||projection.activation!=="approved"||projection.directoryRevision!==ctx.directoryRevision||projection.snapshotId!==ctx.snapshotId||typeof projection.forSchool!=="function")return null;
 const r=projection.forSchool(ctx.schoolId);
 if(!r||r.schoolId!==ctx.schoolId||!r.participation?.complete||![0,10,30,60,100].includes(r.participation.points)||!point(r.gamePoints)||r.gamePoints>9||!point(r.score)||!point(r.growthPoints)||!point(r.baseHonorScore)||!r.growthBadges)return null;
 const entries=[];
 for(const kind of ["view","like","nationalLike"]){
  const a=r.growthBadges[kind];if(a===null)continue;if(!a)return null;
  const canonical=kind==="view"?badges.selectView(a.rank):kind==="nationalLike"?badges.selectNationalLike(a.rank):badges.selectLike(a.region,a.rank);
  if(!canonical||a.key!==canonical.key||a.points!==canonical.points)return null;
  const range=kind==="view"?"전국 조회수 "+canonical.min+"~"+canonical.max+"위":(kind==="nationalLike"?"전국":a.region)+" 좋아요 "+a.rank+"위";
  entries.push({kind,key:canonical.key,glyph:canonical.glyph,label:canonical.label,description:range+" · 실제 "+a.rank+"위",rank:a.rank,points:canonical.points});
 }
 const best=entries.filter(x=>x.kind!=="view").sort((a,b)=>b.points-a.points)[0];
 for(const e of entries)e.description+=" · "+(e.kind==="view"||e===best?"학교 명예점수 +"+e.points+"점":"전국·지역 중 높은 배점만 반영 (중복 합산 없음)");
 const growth=(entries.find(x=>x.kind==="view")?.points||0)+(best?.points||0);
 if(growth!==r.growthPoints||r.baseHonorScore!==r.participation.points+r.gamePoints||r.score!==r.baseHonorScore+growth)return null;
 return {score:r.score,entries,description:"조사 참여 "+r.participation.points+"점 · 게임 트로피 가산점 "+r.gamePoints+"점 · 신규 배지 "+growth+"점"};
}
function clear(host){if(!host)return;host.replaceChildren();host.hidden=true;}
function el(tag,cls,value){const n=doc.createElement(tag);n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function badgeIcon(b){
 const ns="http://www.w3.org/2000/svg",svg=doc.createElementNS(ns,"svg");
 const add=(tag,attrs)=>{const e=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));svg.append(e);return e;};
 svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");svg.setAttribute("width","30");svg.setAttribute("height","34");svg.setAttribute("viewBox","0 0 40 44");
 if(b.key==="seed"){
  add("path",{d:"M20 8 C17 14 10 22 13 30 C16 38 26 36 28 29 C30 22 23 14 20 8 Z",fill:"#292a2d"});
  add("path",{d:"M19 17 Q15 24 17 28",fill:"none",stroke:"#767676","stroke-width":"1.3","stroke-linecap":"round"});
  return svg;
 }
 const national=b.kind==="nationalLike",ink=national?"#7e2452":"#c23b61",rim=["#c69b37","#a3aab4","#b58360"][b.rank-1];
 add("path",{d:"M10 27 L7 43 L20 37 L33 43 L30 27 Z",fill:ink});
 add("circle",{cx:20,cy:18,r:17,fill:rim});
 add("circle",{cx:20,cy:18,r:14,fill:national?"#fff2db":"#ffeaf0",stroke:"#fff","stroke-width":1});
 const count=4-b.rank;
 for(let i=0;i<count;i++)add("path",{d:"M0 1 C-4 -4 -8 2 0 8 C8 2 4 -4 0 1 Z",fill:ink,transform:"translate("+(20+(i-(count-1)/2)*8)+",10) scale("+ (count===1?1.2:0.8)+")"});
 add("rect",{x:4,y:22,width:32,height:11,rx:3,fill:ink});
 const label=add("text",{x:20,y:30,"font-size":7,"font-weight":700,"text-anchor":"middle",fill:"#fff"});
 label.textContent=(national?"전국":"지역")+b.rank+"위";
 return svg;
}
function mount(host,projection,ctx){
 if(!host)return false;clear(host);
 const m=model(projection,ctx);if(!m||doc.hidden)return false;
 const heading=el("div","growth-honor-heading");heading.append(el("span","growth-honor-label","🎖️ 학교 명예점수"),el("strong","growth-honor-value",m.score.toLocaleString("ko-KR")+"점"));
 const detail=el("p","growth-honor-description",m.description);
 const group=el("div","growth-honor-badges");
 for(const b of m.entries){
  const item=el("details","growth-badge growth-"+b.kind);const summary=el("summary","growth-badge-summary");if(b.key==="seed"||b.kind!=="view")summary.append(badgeIcon(b));else summary.append(el("span","growth-badge-glyph",b.glyph));summary.append(el("span","growth-badge-name",b.label));summary.setAttribute("aria-label",b.label+" 배지 설명");item.append(summary,el("p","growth-badge-description",b.description));group.append(item);
 }
 host.append(heading,detail);if(m.entries.length)host.append(group);
 host.hidden=false;return true;
}
function clearAll(){doc.querySelectorAll("[data-growth-honor-slot]").forEach(clear);}
for(const name of ["beagu:participation-logged-out","beagu:level-state-change","pagehide","pageshow"])root.addEventListener(name,clearAll);
doc.addEventListener("visibilitychange",()=>{if(doc.hidden)clearAll();});
return Object.freeze({model,mount,clear,clearAll,badgeIcon});
})(root,doc);})(window,document);
