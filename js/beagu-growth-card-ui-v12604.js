/* R4 isolated card UI. No network or automatic data activation. Mount only from an authenticated, current complete projection; never download a protected full school universe to a browser. */
(function(root,doc){root.BeaguGrowthCardUI=(function makeCardUI(root,doc){
"use strict";
const badges=root.BeaguGrowthBadges, idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
const point=n=>typeof n==='number'&&Number.isSafeInteger(n*4)&&n>=0;
function model(projection,ctx){
 if(!badges||ctx?.level!==2||ctx.verified!==true||ctx.demo||!idOK(ctx.schoolId)||!ctx.directoryRevision||!ctx.snapshotId||projection?.scope!=="verified_complete_growth_honor_v1"||projection.directoryRevision!==ctx.directoryRevision||projection.snapshotId!==ctx.snapshotId||typeof projection.forSchool!=="function")return null;
 const r=projection.forSchool(ctx.schoolId);
 if(!r||r.schoolId!==ctx.schoolId||!r.participation?.complete||![0,10,30,60,100].includes(r.participation.points)||!point(r.gamePoints)||r.gamePoints>9||!point(r.score)||!point(r.growthPoints)||!point(r.baseHonorScore)||!r.growthBadges)return null;
 const entries=[];
 for(const kind of ["view","like"]){
  const a=r.growthBadges[kind];if(a===null)continue;if(!a)return null;
  const canonical=kind==="view"?badges.selectView(a.rank):badges.selectLike(a.region,a.rank);
  if(!canonical||a.key!==canonical.key||a.points!==canonical.points)return null;
  const range=kind==="view"?"전국 조회수 "+canonical.min+"~"+canonical.max+"위":a.region+" 좋아요 "+a.rank+"위";
  entries.push({kind,key:canonical.key,glyph:canonical.glyph,label:canonical.label,description:range+" · 실제 "+a.rank+"위 · 학교 명예점수 +"+canonical.points+"점",points:canonical.points});
 }
 const growth=entries.reduce((n,x)=>n+x.points,0);
 if(growth!==r.growthPoints||r.baseHonorScore!==r.participation.points+r.gamePoints||r.score!==r.baseHonorScore+growth)return null;
 return {score:r.score,entries,description:"조사 참여 "+r.participation.points+"점 · 게임 트로피 가산점 "+r.gamePoints+"점 · 신규 배지 "+growth+"점"};
}
function clear(host){if(!host)return;host.replaceChildren();host.hidden=true;}
function el(tag,cls,value){const n=doc.createElement(tag);n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function mount(host,projection,ctx){
 if(!host)return false;clear(host);
 const m=model(projection,ctx);if(!m||doc.hidden)return false;
 const heading=el("div","growth-honor-heading");heading.append(el("span","growth-honor-label","🎖️ 학교 명예점수"),el("strong","growth-honor-value",m.score.toLocaleString("ko-KR")+"점"));
 const detail=el("p","growth-honor-description",m.description);
 const group=el("div","growth-honor-badges");
 for(const b of m.entries){
  const item=el("details","growth-badge growth-"+b.kind);const summary=el("summary","growth-badge-summary",b.glyph+" "+b.label);summary.setAttribute("aria-label",b.label+" 배지 설명");item.append(summary,el("p","growth-badge-description",b.description));group.append(item);
 }
 host.append(heading,detail);if(m.entries.length)host.append(group);
 host.hidden=false;return true;
}
function clearAll(){doc.querySelectorAll("[data-growth-honor-slot]").forEach(clear);}
for(const name of ["beagu:participation-logged-out","beagu:level-state-change","pagehide","pageshow"])root.addEventListener(name,clearAll);
doc.addEventListener("visibilitychange",()=>{if(doc.hidden)clearAll();});
return Object.freeze({model,mount,clear,clearAll});
})(root,doc);})(window,document);
