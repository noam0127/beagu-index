/* DEV-0797: public-only honor explorer. No account data, private RPC or new backend. */
(function(root,doc){
"use strict";
function modelFactory(){
 const names=root.BeaguHonorCore.levels.map(g=>g.art),keys=root.BeaguHonorCore.categories;
 const valid=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[\s·・]/g,"");
 const short=s=>norm(s).replace(/특별자치시|특별자치도|특별시|광역시|교육지원청|교육청/g,"");
 const pair=(region,office)=>JSON.stringify([region,office]);
 function directory(d){
  if(d?.schema_version!==2||!Array.isArray(d.rows)||d.count!==d.rows.length||!d.rows.length)throw Error("INVALID_DIRECTORY");
  const schools=[],byId=new Map(),regions=new Set(),offices=new Map();
  for(const r of d.rows){
   if(!Array.isArray(r)||!valid(r[0])||byId.has(r[0])||r.slice(1,4).length!==3||r.slice(1,4).some(v=>typeof v!=="string"||!v.trim()))throw Error("INVALID_ROW");
   const s={id:r[0],name:r[1].trim(),region:r[2].trim(),office:["창원교육지원청(마산센터)","창원교육지원청(진해센터)"].includes(r[3].trim())?"창원교육지원청":r[3].trim()};
   schools.push(s);byId.set(s.id,s);regions.add(s.region);
   if(s.office.endsWith("교육지원청"))offices.set(pair(s.region,s.office),{region:s.region,office:s.office});
  }return {schools,byId,regions,offices};
 }
 function scope(d,p){
  const school=d.byId.get(p.get("school_id"))||null,type=p.get("hall_scope"),region=p.get("hall_region"),office=p.get("hall_office");
  if(type==="national")return {type,school};
  if(type==="province"&&d.regions.has(region))return {type,region,school};
  if(type==="office"&&d.offices.has(pair(region,office)))return {type,region,office,school};
  if(type)return {type:"invalid",school};
  if(school)return d.offices.has(pair(school.region,school.office))?{type:"office",region:school.region,office:school.office,school}:{type:"province",region:school.region,school};
  return {type:"national",school:null};
 }
 function href(s,kind){
  const p=new URLSearchParams();if(s.schoolId)p.set("school_id",s.schoolId);
  if(s.type){p.set("hall_scope",s.type);if(s.region)p.set("hall_region",s.region);if(s.office)p.set("hall_office",s.office);}
  if(kind)p.set("kind",kind);return "honor-hall.html"+(p.toString()?"?"+p.toString():"");
 }
 const domestic=new Set("서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주".split(" "));
 const fullProvinceNames={서울:"서울특별시",부산:"부산광역시",대구:"대구광역시",인천:"인천광역시",광주:"광주광역시",대전:"대전광역시",울산:"울산광역시",세종:"세종특별자치시",경기:"경기도",강원:"강원특별자치도",충북:"충청북도",충남:"충청남도",전북:"전북특별자치도",전남:"전라남도",경북:"경상북도",경남:"경상남도",제주:"제주특별자치도"};
 const provinceAliases=region=>[region,region+" 전체",region+"교육청",fullProvinceNames[region]||region,(fullProvinceNames[region]||region)+"교육청"];
 const inScope=(r,s)=>(s.type==="national"&&domestic.has(r.region))||(s.type==="province"&&r.region===s.region)||(s.type==="office"&&r.region===s.region&&r.office===s.office);
 function search(d,q,limit=20){
  const terms=String(q??"").trim().split(/\s+/).map(norm).filter(Boolean);if(!terms.length)return [];
  const exact=norm(q),out=[],matches=(...parts)=>terms.every(t=>parts.some(p=>norm(p).includes(t)||(short(t)!==""&&short(p).includes(short(t)))));
  const add=(v,parts)=>{if(matches(...parts))out.push({...v,priority:parts.some(p=>norm(p)===exact)?0:parts.some(p=>norm(p).startsWith(exact))?1:2});};
  add({type:"national",label:"대한민국",detail:"전국"},["대한민국","전국","전국평균","대한민국평균"]);
  for(const region of d.regions)if(domestic.has(region))add({type:"province",region,label:region,detail:"지역"},provinceAliases(region));
  for(const {region,office} of d.offices.values())if(domestic.has(region))add({type:"office",region,office,label:office,detail:region+" · 교육지원청"},[region,office,region+short(office),...provinceAliases(region)]);
  for(const s of d.schools){
   if(!terms.some(t=>norm(s.name).includes(t)||s.id===t.toUpperCase()))continue;
   add({schoolId:s.id,label:s.name,detail:s.region+" · "+s.office},[s.name,s.region,s.office,s.id,...provinceAliases(s.region)]);
  }
  return out.sort((a,b)=>a.priority-b.priority||Number(b.type==="province")-Number(a.type==="province")||Number(!!a.schoolId)-Number(!!b.schoolId)||a.label.localeCompare(b.label,"ko")).slice(0,limit);
 }
 function medals(rows,read){
  if(!rows.length)return null;
  const groups=Array.from({length:5},()=>[]);
  for(const s of rows){const p=read(s.id);if(p?.complete!==true||!Number.isInteger(p.count)||p.count<0||p.count>4)return null;groups[p.count].push(s);}
  return groups;
 }
 function sample(rows,limit=10,rng=Math.random){const a=rows.slice(),n=Math.min(limit,a.length);for(let i=0;i<n;i++){const j=i+Math.floor(rng()*(a.length-i));[a[i],a[j]]=[a[j],a[i]];}return a.slice(0,n);}
 function trophies(d,s,snapshot){
  if(snapshot?.scope!=="verified_complete"||!snapshot.categories)return null;
  const out={};for(const k of keys){
   const rows=snapshot.categories[k];if(!Array.isArray(rows)||rows.length>10||new Set(rows.map(r=>r?.schoolId)).size!==rows.length||rows.some((r,i)=>!valid(r?.schoolId)||r.rank!==i+1||typeof r.schoolName!=="string"||!r.schoolName.trim()))return null;
   const all=rows.map(r=>({id:r.schoolId,name:d.byId.get(r.schoolId)?.name||r.schoolName,region:d.byId.get(r.schoolId)?.region||"",office:d.byId.get(r.schoolId)?.office||"",rank:r.rank,value:r.value}));
   out[k]={rows:all.filter(r=>inScope(r,s)),unmatched:all.filter(r=>!d.byId.has(r.id)).length};
  }return out;
 }
 return {names,keys,pair,directory,scope,href,inScope,search,medals,sample,trophies};
}
function boot(root,doc,m){
 const host=doc.getElementById("honor-explorer");if(!host)return;
 const ui=root.BeaguHonorUI,rankAPI=root.BeaguGameRankSnapshot,core=root.BeaguHonorCore;
 if(!ui||!rankAPI||!core){host.append(doc.createTextNode("공개 기록을 확인할 수 없습니다."));return;}
 const el=(tag,cls,label)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=String(label);return n;};
 const button=(label,fn)=>{const b=el("button","hex-button",label);b.type="button";b.addEventListener("click",fn);return b;};
 const link=(label,s,kind)=>{const a=el("a","hex-button",label);a.href=m.href(s,kind);return a;};
 const fmt=n=>n.toLocaleString("ko-KR")+"개교",params=()=>new URLSearchParams(root.location.search);
 const mi=["🌱","📜","🥉","🥈","🥇"],ti=["👑","⏱️","🏐","🎮"];
 const searchPanel=doc.getElementById("honor-search-panel")||host;
 const form=el("form","hex-search"),input=el("input");input.type="search";input.placeholder="학교·지역·교육지원청 검색";input.maxLength=100;input.autocomplete="off";input.setAttribute("aria-label","학교·지역·교육지원청 검색");input.setAttribute("aria-controls","hex-results");
 const results=el("div","hex-results");results.id="hex-results";results.setAttribute("aria-live","polite");
 const hint=el("p","hex-search-hint","학교를 고르면 그 학교 훈장으로 바로 이동합니다.");
 const mineHost=el("div","hex-mine");mineHost.hidden=true;
 const nav=el("nav","hex-nav");nav.setAttribute("aria-label","학교 명예의 전당 범위");
 const heading=el("h3","","공개 학교 명부 확인 중"),status=el("p","honor-status","학교 명부 불러오는 중…");status.setAttribute("role","status");
 const mg=el("div","hex-grid"),md=el("div","hex-detail"),tg=el("div","hex-grid"),td=el("div","hex-detail");
 md.setAttribute("aria-live","polite");td.setAttribute("aria-live","polite");
 form.append(input,results);form.addEventListener("submit",e=>{e.preventDefault();results.querySelector("a")?.click();});
 searchPanel.append(form,hint,mineHost);
 const trophyIntro=el("p","honor-status","전국 공식 TOP10 획득 학교 중 선택 지역의 학교만 표시합니다. 지역 순위는 별도로 계산하지 않습니다."),TROPHY_INTRO=trophyIntro.textContent;
 host.append(nav,heading,status,el("h3","","역대참여율훈장"),mg,md,el("h3","","게임기록훈장"),trophyIntro,tg,td);
 const initialKind=(()=>{const k=params().get("kind")||"";return /^medal-[0-4]$/.test(k)?Number(k.slice(-1)):null;})();
 // v20270101 명예의 전당 정리: 기본 선택은 금메달. 새싹·아직 참여 전 학교는 카드를 눌렀을 때만 본다.
 let d=null,dirDate=null,s=null,rows=[],groups=null,trophies=null,snapshot=null,busy=false,ready=false,scrolled=false,loader,picked=[],all=false,page=0,medalOpen=false,trophyOpen=false;
 let mp=initialKind??4,mpChosen=initialKind!==null,tp=m.keys.includes(params().get("kind"))?params().get("kind"):"total";
 const mb=[],tb=[];
 function list(panel,arr,rank){
  const ul=el("ul","hex-list");for(const r of arr){
   const li=el("li"),a=el("a","hex-school");a.href=m.href({schoolId:r.id},rank?tp:null);
   a.append(el("strong","",rank?r.rank+"위 · "+r.name:r.name),el("small","",([r.region,r.office].filter(Boolean).join(" · ")||"소속 지역 미확인")+(rank?" · "+rankAPI.format(tp,r.value):"")));
   root.BeaguRegionHonor?.mountPreview(a,{schoolId:r.id},d.byId);
   if(!rank&&s?.school?.id===r.id)li.className="hex-school-mine";
   li.append(a);ul.append(li);
  }panel.append(ul);
 }
 // Ten-school lists start folded; the summary expands them in place and
 // the open state survives reshuffle/full-list re-renders.
 // v2.02.33d(석담님 지시 #128): 「…명단 펼쳐보기」 문장 대신, 상자 모양 토글(펼치기 ▾ / 접기 ▴)로 명단을 연다.
 function fold(label,open,onToggle){
  const details=el("details","hex-fold"),summary=el("summary","hex-fold-summary");
  const text=el("span","hex-fold-label",label),toggleBox=el("span","hex-fold-toggle"),toggleText=el("span","hex-fold-toggle-text","펼치기"),chev=el("span","hex-fold-chevron","▾");
  toggleBox.setAttribute("aria-hidden","true");toggleBox.append(toggleText,chev);
  const paint=()=>{details.dataset.open=details.open?"1":"0";toggleText.textContent=details.open?"접기":"펼치기";};
  details.open=open;details.addEventListener("toggle",()=>{onToggle(details.open);paint();});
  details.append(summary);summary.append(text,toggleBox);paint();return details;
 }
 function selectedMine(){
  if(!s?.school||!groups)return null;
  const p=ui.publicParticipation(s.school.id);
  return p&&p.complete===true&&Number.isInteger(p.count)&&p.count>=0&&p.count<=4?{id:s.school.id,count:p.count}:null;
 }
 function mineRow(){
  const mine=selectedMine();if(!mine)return null;
  const school=d.byId.get(mine.id);if(!school)return null;
  const a=el("a","hex-school hex-school-mine");a.href=m.href({schoolId:school.id});
  a.append(el("strong","",school.name+" · "+m.names[mine.count]),el("small","","선택한 학교 · "+mine.count+"개년 참여"));
  return a;
 }
 function medalRender(){
  const mine=selectedMine();
  mb.forEach((b,i)=>{
   b.setAttribute("aria-pressed",String(i===mp));b.querySelector("strong").textContent=groups?fmt(groups[i].length):"미확인";
   b.hidden=!!groups&&groups[i].length===0&&i!==mp;
   if(mine&&mine.count===i)b.dataset.mine="1";else b.removeAttribute("data-mine");
  });
  md.replaceChildren(el("h4","",mi[mp]+" "+m.names[mp]+" · "+(all?"전체 학교":"랜덤 대표학교 "+picked.length+"개교")));
  if(!groups){md.append(el("p","honor-status","2023~2026년 전체 공개 기록 미확인. 미확인을 0개년으로 계산하지 않습니다."),button("다시 확인",refresh));return;}
  if(mine&&mine.count===mp){const row=mineRow();if(row)md.append(row);}
  const g=groups[mp];if(!g.length){md.append(el("p","honor-status","해당 훈장의 학교가 없습니다 (0개교)."));return;}
  const body=fold(all?"전체 학교 명단":"랜덤 대표학교 "+picked.length+"개교 명단",medalOpen,v=>{medalOpen=v;});md.append(body);
  const controls=el("div","hex-nav");controls.append(button("다시 뽑기",()=>{all=false;page=0;picked=m.sample(g);medalRender();}),button(all?"랜덤 대표학교":"전체 학교 보기",()=>{all=!all;page=0;medalRender();}));body.append(controls);
  if(all){
   const sorted=g.slice().sort((a,b)=>a.name.localeCompare(b.name,"ko")||a.id.localeCompare(b.id)),pages=Math.ceil(g.length/30);
   list(body,sorted.slice(page*30,(page+1)*30),false);
   const p=el("div","hex-nav"),prev=button("이전",()=>{page--;medalRender();}),next=button("다음",()=>{page++;medalRender();});
   prev.disabled=page===0;next.disabled=page+1>=pages;p.append(prev,el("span","",(page+1)+" / "+pages),next);body.append(p);
  }else list(body,picked,false);
 }
 function trophyRender(){
  const trophyTotal=trophies?m.keys.reduce((sum,k)=>sum+trophies[k].rows.length,0):null;
  // v20270101: 이 범위에 게임기록훈장 획득 학교가 하나도 없으면 빈 카드 상자 대신 한 줄로 알린다.
  tg.hidden=!!trophies&&trophyTotal===0;td.hidden=!!trophies&&trophyTotal===0;
  if(trophies&&trophyTotal===0){tb.forEach(b=>{b.setAttribute("aria-pressed","false");b.querySelector("strong").textContent=fmt(0);b.hidden=true;});td.replaceChildren();trophyIntro.textContent="이 범위에는 게임기록훈장 획득 학교가 없습니다 (0개교).";return;}
  trophyIntro.textContent=TROPHY_INTRO;
  tb.forEach((b,i)=>{const k=m.keys[i];b.setAttribute("aria-pressed",String(k===tp));b.querySelector("strong").textContent=trophies?fmt(trophies[k].rows.length):"미확인";b.hidden=!!trophies&&trophies[k].rows.length===0&&k!==tp;});
  td.replaceChildren(el("h4","",core.labels[tp]));
  if(!trophies){td.append(el("p","honor-status","공식 게임기록훈장 자료 미확인"),button("다시 확인",refresh));return;}
  const g=trophies[tp];if(g.unmatched)td.append(el("p","honor-status","일부 전국 순위 학교의 소속 미확인 ("+fmt(g.unmatched)+"). 지역 집계에서 제외했습니다."));
  if(g.rows.length){const body=fold("게임기록훈장 "+g.rows.length+"개교 명단",trophyOpen,v=>{trophyOpen=v;});td.append(body);list(body,g.rows,true);}
  else td.append(el("p","honor-status",g.unmatched?"소속이 확인된 획득 학교 없음":"해당 범위의 게임기록훈장 획득 학교 없음 (0개교)."));
 }
 function card(grid,icon,label,sub,fn){
  const b=button("",fn);b.classList.add("hex-card");const art=el("span","hex-icon");art.setAttribute("aria-hidden","true");if(typeof icon==="string")art.textContent=icon;else if(icon)art.append(icon);b.append(art,el("span","",label),el("strong","","확인 중"),el("small","",sub));grid.append(b);return b;
 }
 core.ordered(core.levels).forEach(({grade:i,art:n})=>{mb[i]=card(mg,(i===0?ui.previewSprout?.():ui.previewMedal?.(i))||mi[i],n,i+"개년 참여",()=>{mp=i;mpChosen=true;all=false;page=0;medalOpen=false;picked=m.sample(groups?.[i]||[]);medalRender();});});
 const trophyArt=root.BeaguGameMedals?.guideItems?.()||[];
 m.keys.forEach((k,i)=>tb.push(card(tg,trophyArt.find(g=>g.key===k)?.icon||ti[i],core.labels[k],"전국 TOP10",()=>{tp=k;trophyOpen=false;trophyRender();})));
 // v20270101 명예의 전당 정리: 맨 위 한 줄 요약 — 숫자는 모두 실제 데이터에서 계산한다.
 function directoryDate(data){try{const t=Date.parse(data?.generated_at);return Number.isFinite(t)?new Date(t+9*3600000).toISOString().slice(0,10):null;}catch{return null;}}
 function renderSummary(){
  const box=doc.getElementById("honor-summary");if(!box||!d)return;
  const parts=[];
  const natGroups=m.medals(d.schools.filter(r=>m.inScope(r,{type:"national"})),ui.publicParticipation);
  if(natGroups){parts.push("4개년 금메달 "+fmt(natGroups[4].length),"3개년 은메달 "+fmt(natGroups[3].length));}
  const natTrophies=snapshot?m.trophies(d,{type:"national"},snapshot):null;
  if(natTrophies){const ids=new Set();for(const k of m.keys)for(const r of natTrophies[k].rows)ids.add(r.id);parts.push("게임 TOP10 "+fmt(ids.size));}
  if(dirDate)parts.push("명부 기준 "+dirDate);
  box.textContent=parts.length?parts.join(" · "):"공개 기록 확인 중…";
 }
 function suggestionHref(r){
  if(r.schoolId)return m.href(r);
  const R=root.BeaguRegionHonor;
  if(R?.hallHref){const id=r.type==="national"?"national":R.key(r.region,r.type==="office"?r.office:"");const h=R.hallHref(r.type,id);if(h)return h;}
  return m.href(r);
 }
 function renderSearch(){
  results.replaceChildren();if(!d||!input.value.trim())return;
  const found=m.search(d,input.value);if(!found.length){results.append(el("p","honor-status","검색 결과가 없습니다."));return;}
  for(const r of found){
   const a=el("a","hex-suggestion");a.href=suggestionHref(r);a.dataset.scope=r.schoolId?"school":r.type;if(r.schoolId)a.dataset.schoolId=r.schoolId;
   const label=el("span","unified-suggestion-name",r.label),kind=el("span","unified-suggestion-type",r.schoolId?"학교":r.type==="national"?"대한민국":r.type==="province"?"교육청":"교육지원청");
   if(r.schoolId)label.append(el("small","",r.detail));
   a.append(label);root.BeaguRegionHonor?.mountPreview(a,r,d.byId);a.append(kind);results.append(a);
  }
 }
 input.addEventListener("input",renderSearch);input.addEventListener("focus",renderSearch);
 input.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();results.replaceChildren();}else if(e.key==="ArrowDown"&&results.querySelector("a")){e.preventDefault();results.querySelector("a").focus();}});
 results.addEventListener("keydown",e=>{const links=[...results.querySelectorAll("a")],i=links.indexOf(doc.activeElement);if(!["ArrowDown","ArrowUp","Escape"].includes(e.key))return;e.preventDefault();if(e.key==="Escape"||e.key==="ArrowUp"&&i===0){input.focus();if(e.key==="Escape")results.replaceChildren();}else links[Math.max(0,Math.min(links.length-1,i+(e.key==="ArrowDown"?1:-1)))]?.focus();});
 doc.addEventListener("pointerdown",e=>{if(!form.contains(e.target))results.replaceChildren();});
 form.addEventListener("focusout",e=>{if(e.relatedTarget&&!form.contains(e.relatedTarget))results.replaceChildren();});
 // v20270101: 학교 검색 결과 클릭 → 페이지를 다시 싣지 않고 그 학교 훈장 패널로 바로 이동·강조.
 results.addEventListener("click",e=>{
  const a=e.target.closest?.("a.hex-suggestion");if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  if(a.dataset.scope!=="school"||!ready)return;
  e.preventDefault();jumpToSchool(a.getAttribute("href"));
 });
 function focusSchool(scroll){
  if(!params().get("school_id"))return;let tries=0;
  const run=()=>{
   const panel=doc.querySelector("#honor-live .honor-school-panel");
   if(!panel){if(tries++<40)root.setTimeout(run,100);return;}
   panel.classList.add("honor-focus");root.setTimeout(()=>panel.classList.remove("honor-focus"),2600);
   if(scroll){try{panel.scrollIntoView({block:"start",behavior:root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches?"auto":"smooth"});}catch{panel.scrollIntoView();}}
  };
  root.requestAnimationFrame(run);
 }
 function buildNav(){
  nav.replaceChildren();
  // v20270102(#73796): 학교 명예의 전당 첫 화면(범위=전국, 고른 학교 없음)에는 「대한민국」 칩 하나뿐이라
  // 범위 경로 줄을 숨긴다. 학교를 고르거나 지역·교육지원청 범위를 볼 때만 경로를 보여 준다.
  nav.hidden=s.type==="national"&&!s.school;if(nav.hidden)return;
  nav.append(link("대한민국",{type:"national"}));
  if(s.school){
   nav.append(link(s.school.region+" 전체",{type:"province",region:s.school.region,schoolId:s.school.id}));
   if(d.offices.has(m.pair(s.school.region,s.school.office)))nav.append(link(s.school.office,{type:"office",region:s.school.region,office:s.school.office,schoolId:s.school.id}));
  }else if(s.type==="office")nav.append(link(s.region+" 전체",{type:"province",region:s.region}));
 }
 function scopeName(){return s.type==="national"?"대한민국":s.type==="province"?s.region:s.office;}
 function paintScopeHeading(){
  // v20270102(#73796): 학교 명예의 전당 화면은 탭과 섹션 제목이 이미 「학교」라, 범위 이름 «대한민국» 소제목을 되풀이하지 않는다.
  const root=s.type==="national";heading.hidden=root;heading.textContent=root?"":scopeName();
 }
 function pickTrophy(){if(!trophies)return;if(trophies[tp]&&trophies[tp].rows.length)return;const next=m.keys.find(k=>trophies[k].rows.length);if(next)tp=next;}
 function pickDefault(){
  if(mpChosen)return;
  const mine=selectedMine();
  if(mine){mp=mine.count;return;}
  if(groups){for(let i=4;i>=0;i--)if(groups[i].length){mp=i;return;}}
  mp=initialKind??4;
 }
 function applyScopeData(){
  s=m.scope(d,params());
  if(s.type==="invalid"){heading.hidden=false;heading.textContent="검색 범위를 다시 선택해 주세요.";status.textContent="선택한 지역을 공개 명부에서 확인할 수 없습니다.";groups=null;trophies=null;return false;}
  rows=d.schools.filter(r=>m.inScope(r,s));
  // v2.02.33d(#128): 「N개교 (공개 명부 기준)」 긴 안내 문구 삭제 — 범위 이름만 적는다.
  paintScopeHeading();buildNav();
  groups=m.medals(rows,ui.publicParticipation);
  trophies=snapshot?m.trophies(d,s,snapshot):null;
  pickTrophy();pickDefault();picked=m.sample(groups?.[mp]||[]);page=0;
  return true;
 }
 function renderAll(){renderSummary();medalRender();trophyRender();renderMine();}
 function jumpToSchool(href){
  try{root.history.pushState({hexSchool:1},"",href);}catch{root.location.href=href;return;}
  results.replaceChildren();input.blur();
  root.BeaguHonorUI?.setHallStatus?.("checking");
  mpChosen=false;all=false;medalOpen=false;page=0;
  if(d&&applyScopeData())renderAll();
  focusSchool(true);
 }
 root.addEventListener("popstate",()=>{
  root.BeaguHonorUI?.setHallStatus?.("checking");
  mpChosen=false;if(ready&&d&&applyScopeData())renderAll();
  focusSchool(true);
 });
 // 「내 학교」: 로그인한 회원이면 상단에 먼저 띄운다. 기기에 저장된 학교(게임에서 고른 학교·최근 본 학교·좋아요)만 읽는다.
 function memberSignedIn(){try{const gate=root.BeaguMemberGate;if(typeof gate?.isMember==="function")return gate.isMember()===true;return /^[a-f0-9]{64}$/.test(root.localStorage.getItem("beagu-level-session-v1")||"")||/^[a-f0-9]{64}$/.test(root.localStorage.getItem("beagu-member-login-session-v2")||"");}catch{return false;}}
 function storedSchoolId(){
  try{
   const g=root.sessionStorage.getItem("beagu-arcade-school-id");if(/^[A-Z0-9]{7}$/.test(g||""))return g;
   const rv=JSON.parse(root.localStorage.getItem("beagu-recent-views-v1")||"null");
   if(rv&&Array.isArray(rv.rows)){const row=rv.rows.find(x=>x&&x.kind==="school"&&/^[A-Z0-9]{7}$/.test(x.id||""));if(row)return row.id;}
   const liked=JSON.parse(root.localStorage.getItem("beagu-liked-schools-v1")||"[]");
   if(Array.isArray(liked)){const ids=liked.filter(x=>typeof x==="string"&&/^[A-Z0-9]{7}$/.test(x));if(ids.length)return ids[ids.length-1];}
  }catch{}
  return null;
 }
 function renderMine(){
  if(!d||!groups||!memberSignedIn()){mineHost.hidden=true;mineHost.replaceChildren();return;}
  const id=storedSchoolId(),school=id?d.byId.get(id):null;
  if(!school){mineHost.hidden=false;mineHost.replaceChildren(el("span","hex-mine-label","내 학교"),el("span","hex-mine-empty","검색에서 내 학교를 찾아 훈장을 확인해 보세요."));return;}
  const p=ui.publicParticipation(id),medal=p&&p.complete===true&&Number.isInteger(p.count)?m.names[p.count]+" · "+p.count+"개년 참여":"훈장 확인 중";
  const a=el("a","hex-mine-link");a.href=m.href({schoolId:id});a.title="이 기기에 저장된 학교(게임에서 고른 학교·최근 본 학교) 기준";
  a.append(el("span","hex-mine-label","내 학교"),el("strong","",school.name),el("span","hex-mine-medal",medal));
  a.addEventListener("click",e=>{if(!ready||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();jumpToSchool(a.getAttribute("href"));});
  mineHost.replaceChildren(a);mineHost.hidden=false;
 }
 root.addEventListener("beagu:level-state-updated",renderMine);
 root.addEventListener("beagu:participation-logged-out",renderMine);
 async function refresh(){
  if(busy)return;busy=true;status.textContent="공개 기록 확인 중…";
  try{
   if(!d){
    const r=await fetch("data/public-compare-school-directory-v1.json",{cache:"default"});if(!r.ok)throw Error("DIRECTORY");
    const data=await r.json();d=m.directory(data);dirDate=directoryDate(data);renderSearch();
   }
   s=m.scope(d,params());
   if(s.type==="invalid"){heading.hidden=false;heading.textContent="검색 범위를 다시 선택해 주세요.";status.textContent="선택한 지역을 공개 명부에서 확인할 수 없습니다.";return;}
   rows=d.schools.filter(r=>m.inScope(r,s));
   // v2.02.33d(#128): 「N개교 (공개 명부 기준)」 긴 안내 문구 삭제 — 범위 이름만 적는다.
   paintScopeHeading();buildNav();
   const [a,b]=await Promise.allSettled([Promise.resolve().then(()=>ui.readPublicHistory(true)).then(()=>m.medals(rows,ui.publicParticipation)),Promise.resolve().then(()=>{if(root.BeaguRegionHonor?.loadTrophies)return root.BeaguRegionHonor.loadTrophies();loader??=rankAPI.createLoader(root.BeaguOfficialSchoolRankReader);return loader.load();}).then(v=>{snapshot=v;return m.trophies(d,s,v);})]);
   groups=a.status==="fulfilled"?a.value:null;trophies=b.status==="fulfilled"?b.value:null;
   pickTrophy();pickDefault();picked=m.sample(groups?.[mp]||[]);page=0;
   // v2.02.33d(#128): 「2023~2026년 공개 조사 참여 및 공식 게임 기록 확인 완료.」 문구 삭제 — 성공이면 상태 줄을 비운다.
   status.textContent=groups&&trophies?"":"일부 공개 기록 미확인. 확인된 항목만 표시합니다.";ready=true;renderAll();
   if(!scrolled&&(initialKind!==null||m.keys.includes(params().get("kind")))){scrolled=true;root.requestAnimationFrame(()=>(initialKind!==null?mg:tg).scrollIntoView({block:"nearest"}));}
   if(params().get("school_id"))focusSchool(true);
  }catch{status.textContent="공개 학교 명부를 불러오지 못했습니다.";status.append(" ",button("다시 확인",refresh));}
  finally{busy=false;}
 }
 void refresh();
}
const model=modelFactory();root.BeaguHonorExplorerModel=model;if(doc)boot(root,doc,model);
})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
