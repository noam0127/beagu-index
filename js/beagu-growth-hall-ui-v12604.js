/* R5: compact authenticated growth honor UI; no transport or activation. */
(function(root,doc){root.BeaguGrowthHallUI=(function makeHall(root,doc){
"use strict";
const core=root.BeaguHonorCore,ui=root.BeaguGrowthCardUI,badges=root.BeaguGrowthBadges;
function validate(data,ctx){
 if(!core||!ui||!badges||ctx?.level!==2||ctx.verified!==true||ctx.demo||!ctx.snapshotId||!ctx.directoryRevision||data?.scope!=="verified_growth_honor_compact_v1"||data.policy!==badges.policy||data.activation!=="approved"||data.snapshotId!==ctx.snapshotId||data.directoryRevision!==ctx.directoryRevision||!Array.isArray(data.top)||data.top.length>100||!Number.isSafeInteger(data.omittedTies)||data.omittedTies<0||data.omittedTies>10000||(data.omittedTies>0&&data.top.length!==100))return null;
 const row=r=>{
  if(!r||!core.idOK(r.schoolId)||typeof r.name!=="string"||!r.name.trim()||r.name.length>100||!Array.isArray(r.years)||new Set(r.years).size!==r.years.length||r.years.some(y=>![2023,2024,2025,2026].includes(y))||r.participation?.points!==[0,10,30,60,100][r.years.length]||!Array.isArray(r.awards)||r.awards.length>4||new Set(r.awards.map(a=>a?.key)).size!==r.awards.length||r.awards.some(a=>!core.categories.includes(a?.key)||!Number.isInteger(a.rank)||a.rank<1||a.rank>10)||r.gamePoints!==r.awards.reduce((n,a)=>n+core.weight(a.rank),0)/4)return null;
  if(r.score===0?r.rank!==null:!Number.isInteger(r.rank)||r.rank<1||r.rank>10000)return null;
  const projection={...data,scope:"verified_complete_growth_honor_v2",forSchool:id=>id===r.schoolId?r:null};
  const model=ui.model(projection,{...ctx,schoolId:r.schoolId});if(!model)return null;
  if(r.growthBadges.nationalLike&&(!r.growthBadges.like||r.growthBadges.like.region!==r.growthBadges.nationalLike.region||r.growthBadges.like.rank>r.growthBadges.nationalLike.rank))return null;
  return {schoolId:r.schoolId,name:r.name.trim(),rank:r.rank,years:r.years.slice().sort(),awards:r.awards.map(a=>({key:a.key,rank:a.rank})),model};
 };
 const top=data.top.map(row);if(top.some(r=>!r||r.rank>10||r.model.score<=0)||new Set(top.map(r=>r.schoolId)).size!==top.length)return null;
 const ranks=new Set();
 function awardKeys(r){return [...r.awards.map(a=>"game:"+a.key+":"+a.rank),...r.model.entries.map(a=>a.kind==="like"?"like:"+a.description.split(" 좋아요 ")[0]+":"+a.rank:a.kind+":"+a.rank)];}
 for(let i=0;i<top.length;i++){
  const r=top[i],p=top[i-1];
  if(r.rank!==(p&&p.model.score===r.model.score?p.rank:i+1)||(p&&(p.model.score<r.model.score||(p.model.score===r.model.score&&p.schoolId>=r.schoolId))))return null;
  for(const k of awardKeys(r)){if(ranks.has(k))return null;ranks.add(k);}
 }
 const selected=data.selected===null?null:row(data.selected);
 if(data.selected!==null&&(!selected||selected.schoolId!==ctx.schoolId))return null;
 if(selected){const listed=top.find(r=>r.schoolId===selected.schoolId);if(listed){if(JSON.stringify(listed)!==JSON.stringify(selected))return null;}else{if(selected.rank!==null&&selected.rank<=10&&!data.omittedTies)return null;if(awardKeys(selected).some(k=>ranks.has(k)))return null;}}
 return {top,selected,omittedTies:data.omittedTies};
}
function el(tag,cls,text){const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function clear(){const host=doc.getElementById("growthHonorLive"),guide=doc.getElementById("growthHonorGuide");if(host){host.replaceChildren();host.hidden=true;}if(guide)guide.hidden=true;const legacy=doc.getElementById("honor-live");if(legacy)legacy.hidden=false;}
function mount(data,ctx){
 clear();const host=doc.getElementById("growthHonorLive"),guide=doc.getElementById("growthHonorGuide");if(!host||!guide||doc.hidden)return false;
 const valid=validate(data,ctx);if(!valid)return false;
 function renderRow(r){const item=el("div","honor-rank"),link=el("a","",r.name);link.href="school-report.html?school_id="+r.schoolId;item.append(el("strong","",r.rank===null?"—":r.rank+"위"),link,el("span","honor-score",r.model.score+"점"));
 const awards=el("div","honor-rank-awards");
 if(r.years.length)awards.append(el("span","growth-honor-label", "🎖️ "+r.years.length+"개년 참여"));
 for(const a of r.awards){const trophy=root.BeaguGameMedals?.linkAward(r.schoolId,a,core.href(r.schoolId,a.key));if(trophy)awards.append(trophy);}
 for(const b of r.model.entries){const d=el("details","growth-badge"),s=el("summary","growth-badge-summary");if(b.kind!=="view"||b.key==="seed")s.append(ui.badgeIcon(b));else s.append(el("span","",b.glyph));s.append(el("span","",b.label));d.append(s,el("p","growth-badge-description",b.description));awards.append(d);}
 item.append(awards,el("p","growth-honor-description",r.model.description));return item;}
 if(valid.selected){const selected=el("section","honor-panel");selected.append(el("h2","","선택 학교"),renderRow(valid.selected));host.append(selected);}
 const section=el("section","honor-panel");section.append(el("h2","","학교 명예점수 전국 TOP10"));for(const r of valid.top)section.append(renderRow(r));if(!valid.top.length)section.append(el("p","honor-status","확인된 학교 명예점수가 없습니다."));if(valid.omittedTies)section.append(el("p","honor-status","공동순위 "+valid.omittedTies+"개교 추가 · 표시 한도 100개교"));host.append(section);
 host.hidden=false;guide.hidden=false;const legacy=doc.getElementById("honor-live");if(legacy)legacy.hidden=true;return true;
}
for(const event of ["beagu:participation-logged-out","beagu:level-state-change","pagehide","pageshow"])root.addEventListener(event,clear);
doc.addEventListener("visibilitychange",()=>{if(doc.hidden)clear();});
return Object.freeze({validate,mount,clear});
})(root,doc);})(window,document);
