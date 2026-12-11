/* DEV-0723: verified public award discovery; existing device-local recommendation history only. */
(function(root,doc){
"use strict";
const core=root.BeaguPersonalFeedCore,history=root.BeaguPersonalFeedHistory,ui=root.BeaguHonorUI,rankAPI=root.BeaguGameRankSnapshot;
if(!core||!history||!ui||!rankAPI||typeof root.BeaguOfficialSchoolRankReader!=="function")return;
let directoryPromise=null,active=null,serial=0;
const loader=rankAPI.createLoader(root.BeaguOfficialSchoolRankReader);
const el=(tag,cls,label)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=String(label);return n;};
function directory(){
 if(!directoryPromise)directoryPromise=fetch("data/public-compare-school-directory-v1.json?v=20261122-directory1",{cache:"default"}).then(r=>{if(!r.ok)throw Error("DIRECTORY");return r.json();}).then(core.directoryIndex).catch(e=>{directoryPromise=null;throw e;});
 return directoryPromise;
}
function selectSchools(dir,candidateIds,limit){
 const h=history.read(),seed=history.seed()+"|honor|"+String(++serial);
 const allowed=new Set(candidateIds),rows=core.rankSchools({directory:dir,history:h,level:0,seed}).filter(r=>allowed.has(r.id));
 const seen=new Set(rows.map(r=>r.id));
 // Recently visited matches may fill the tail when there are not enough new matches.
 const tail=[...allowed].filter(id=>dir.has(id)&&!seen.has(id)).sort((a,b)=>core.hash(seed+"|tail|"+a)-core.hash(seed+"|tail|"+b)).map(id=>dir.get(id));
 return [...rows,...tail].slice(0,limit);
}
function render(panel,rows,selection){
 panel.replaceChildren();
 if(!rows.length){panel.append(el("p","honor-status","해당하는 학교가 아직 없습니다."));return;}
 const list=el("ul","beagu-interest-list");list.setAttribute("aria-label","추천 학교");
 rows.forEach((s,i)=>{
  const item=el("li","beagu-interest-item beagu-rank-arrival");item.style.setProperty("--beagu-rank-delay",String(i*60)+"ms");
  const a=el("a","beagu-interest-link");a.href="school-report.html?school_id="+encodeURIComponent(s.id);a.setAttribute("aria-label",s.name+" 학교 상세조회");
  const mark=el("span","beagu-interest-rank","🏫");mark.setAttribute("aria-hidden","true");
  const info=el("span","beagu-interest-school");info.append(el("strong","",s.name),el("small","",[s.region,s.office].filter(Boolean).join(" ")));
  a.append(mark,info);item.append(a);list.append(item);
  a.addEventListener("click",()=>history.recordSchool(s.id));
 });
 panel.append(list);
}
function close(){
 if(!active)return;active.button.setAttribute("aria-expanded","false");active.panel.hidden=true;active.panel.replaceChildren();active=null;
}
function bind(button,panel,selection){
 button.addEventListener("click",async()=>{
  if(active?.button===button){close();return;}
  close();const entry={button,panel};active=entry;button.setAttribute("aria-expanded","true");panel.hidden=false;panel.replaceChildren(el("p","honor-status","추천 학교 확인 중…"));
  try{
   const dir=await directory();let ids=[];
   if(selection.kind==="participation"){
    if(!Number.isSafeInteger(selection.key)||selection.key<1||selection.key>4)throw Error("SELECTION");
    await ui.readPublicHistory(true);
    // The public 2026 certificate must be complete before exact award membership is inferred.
    if(ui.publicParticipation(dir.keys().next().value)?.complete!==true)throw Error("INCOMPLETE_HISTORY");
    ids=[...dir.keys()].filter(id=>{const p=ui.publicParticipation(id);return p?.complete===true&&p.count===selection.key;});
   }else if(selection.kind==="trophy"){
    if(!rankAPI.categories.some(k=>k.key===selection.key))throw Error("SELECTION");
    const snapshot=await loader.load();ids=snapshot.categories[selection.key].map(r=>r.schoolId);
   }else throw Error("SELECTION");
   if(active!==entry||!panel.isConnected||doc.hidden)return;
   render(panel,selectSchools(dir,ids,10),selection);
  }catch(e){
   if(active!==entry||!panel.isConnected||doc.hidden)return;
   panel.replaceChildren(el("p","honor-status","검증된 추천 학교를 불러오지 못했습니다. 다시 선택해 주세요."));
  }
 });
}
root.BeaguHonorDiscovery=Object.freeze({bind});
root.addEventListener("pagehide",close);
doc.addEventListener("visibilitychange",()=>{if(doc.hidden)close();});
root.addEventListener("beagu:level-state-change",close);
root.addEventListener("beagu:participation-logged-out",close);
})(window,document);
