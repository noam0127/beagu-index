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
 const fmt=n=>n.toLocaleString("ko-KR")+"개교",params=new URLSearchParams(root.location.search);
 const mi=["🌱","📜","🥉","🥈","🥇"],ti=["👑","⏱️","🏐","🎮"];
 const form=el("form","hex-search"),input=el("input");input.type="search";input.placeholder="학교·지역·교육지원청 검색";input.maxLength=100;input.autocomplete="off";input.setAttribute("aria-label","학교·지역·교육지원청 검색");input.setAttribute("aria-controls","hex-results");
 const results=el("div","hex-results");results.id="hex-results";results.setAttribute("aria-live","polite");
 const nav=el("nav","hex-nav");nav.setAttribute("aria-label","학교 명예의 전당 범위");
 // v2.02.28i #114: 가장 상단의 「대한민국 역대참여율훈장」 집단 요약 상자를 삭제했다.
 const heading=el("h3","","공개 학교 명부 확인 중"),status=el("p","honor-status","학교 명부 불러오는 중…");status.setAttribute("role","status");
 const mg=el("div","hex-grid"),md=el("div","hex-detail"),tg=el("div","hex-grid"),td=el("div","hex-detail");
 md.setAttribute("aria-live","polite");td.setAttribute("aria-live","polite");
 form.append(input,results);form.addEventListener("submit",e=>{e.preventDefault();results.querySelector("a")?.click();});
 (doc.getElementById("honor-search-panel")||host).append(form);
 host.append(nav,heading,status,el("h3","","역대참여율훈장"),mg,md,el("h3","","게임기록훈장"),el("p","honor-status","전국 공식 TOP10 획득 학교 중 선택 지역의 학교만 표시합니다. 지역 순위는 별도로 계산하지 않습니다."),tg,td);
 let d,s,rows=[],groups=null,trophies=null,mp=/^medal-[0-4]$/.test(params.get("kind")||"")?Number(params.get("kind").slice(-1)):0,tp=m.keys.includes(params.get("kind"))?params.get("kind"):"total",busy=false,loader,picked=[],all=false,page=0,medalOpen=false,trophyOpen=false;
 const mb=[],tb=[];
 function list(panel,arr,rank){
  const ul=el("ul","hex-list");for(const r of arr){
   const li=el("li"),a=el("a","hex-school");a.href=m.href({schoolId:r.id},rank?tp:null);
   a.append(el("strong","",rank?r.rank+"위 · "+r.name:r.name),el("small","",([r.region,r.office].filter(Boolean).join(" · ")||"소속 지역 미확인")+(rank?" · "+rankAPI.format(tp,r.value):"")));
   root.BeaguRegionHonor?.mountPreview(a,{schoolId:r.id},d.byId);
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
 function medalRender(){
  mb.forEach((b,i)=>{b.setAttribute("aria-pressed",String(i===mp));b.querySelector("strong").textContent=groups?fmt(groups[i].length):"미확인";});
  md.replaceChildren(el("h4","",mi[mp]+" "+m.names[mp]+" · "+(all?"전체 학교":"랜덤 대표학교 10개교")));
  if(!groups){md.append(el("p","honor-status","2023~2026년 전체 공개 기록 미확인. 미확인을 0개년으로 계산하지 않습니다."),button("다시 확인",refresh));return;}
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
  tb.forEach((b,i)=>{const k=m.keys[i];b.setAttribute("aria-pressed",String(k===tp));b.querySelector("strong").textContent=trophies?fmt(trophies[k].rows.length):"미확인";});
  td.replaceChildren(el("h4","",core.labels[tp]));
  if(!trophies){td.append(el("p","honor-status","공식 게임기록훈장 자료 미확인"),button("다시 확인",refresh));return;}
  const g=trophies[tp];if(g.unmatched)td.append(el("p","honor-status","일부 전국 순위 학교의 소속 미확인 ("+fmt(g.unmatched)+"). 지역 집계에서 제외했습니다."));
  if(g.rows.length){const body=fold("게임기록훈장 "+g.rows.length+"개교 명단",trophyOpen,v=>{trophyOpen=v;});td.append(body);list(body,g.rows,true);}
  else td.append(el("p","honor-status",g.unmatched?"소속이 확인된 획득 학교 없음":"해당 범위의 게임기록훈장 획득 학교 없음 (0개교)."));
 }
 function card(grid,icon,label,sub,fn){
  const b=button("",fn);b.classList.add("hex-card");const art=el("span","hex-icon");art.setAttribute("aria-hidden","true");if(typeof icon==="string")art.textContent=icon;else if(icon)art.append(icon);b.append(art,el("span","",label),el("strong","","확인 중"),el("small","",sub));grid.append(b);return b;
 }
 core.ordered(core.levels).forEach(({grade:i,art:n})=>{mb[i]=card(mg,(i===0?ui.previewSprout?.():ui.previewMedal?.(i))||mi[i],n,i+"개년 참여",()=>{mp=i;all=false;page=0;medalOpen=false;picked=m.sample(groups?.[i]||[]);medalRender();});});
 const trophyArt=root.BeaguGameMedals?.guideItems?.()||[];
 m.keys.forEach((k,i)=>tb.push(card(tg,trophyArt.find(g=>g.key===k)?.icon||ti[i],core.labels[k],"전국 TOP10",()=>{tp=k;trophyOpen=false;trophyRender();})));
 function renderSearch(){
  results.replaceChildren();if(!d||!input.value.trim())return;
  const found=m.search(d,input.value);if(!found.length){results.append(el("p","honor-status","검색 결과가 없습니다."));return;}
  for(const r of found){
   const a=el("a","hex-suggestion");a.href=m.href(r);a.dataset.scope=r.schoolId?"school":r.type;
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
 async function refresh(){
  if(busy)return;busy=true;status.textContent="공개 기록 확인 중…";
  try{
   if(!d){
    const r=await fetch("data/public-compare-school-directory-v1.json",{cache:"default"});if(!r.ok)throw Error("DIRECTORY");d=m.directory(await r.json());s=m.scope(d,params);
    nav.replaceChildren(link("대한민국",{type:"national"}));
    if(s.school){
     nav.append(link(s.school.region+" 전체",{type:"province",region:s.school.region,schoolId:s.school.id}));
     if(d.offices.has(m.pair(s.school.region,s.school.office)))nav.append(link(s.school.office,{type:"office",region:s.school.region,office:s.school.office,schoolId:s.school.id}));
    }else if(s.type==="office")nav.append(link(s.region+" 전체",{type:"province",region:s.region}));
    renderSearch();
    for(const kind of ["province","office","national"])root.BeaguRegionHonor?.mountOverview(doc.getElementById("honor-collective-"+kind),kind,d.byId);
   }
   if(s.type==="invalid"){heading.textContent="검색 범위를 다시 선택해 주세요.";status.textContent="선택한 지역을 공개 명부에서 확인할 수 없습니다.";return;}
   rows=d.schools.filter(r=>m.inScope(r,s));
   // v2.02.33d(#128): 「N개교 (공개 명부 기준)」 긴 안내 문구 삭제 — 범위 이름만 적는다.
   heading.textContent=s.type==="national"?"대한민국":s.type==="province"?s.region:s.office;
   const [a,b]=await Promise.allSettled([Promise.resolve().then(()=>ui.readPublicHistory(true)).then(()=>m.medals(rows,ui.publicParticipation)),Promise.resolve().then(()=>{if(root.BeaguRegionHonor?.loadTrophies)return root.BeaguRegionHonor.loadTrophies();loader??=rankAPI.createLoader(root.BeaguOfficialSchoolRankReader);return loader.load();}).then(v=>m.trophies(d,s,v))]);
   groups=a.status==="fulfilled"?a.value:null;trophies=b.status==="fulfilled"?b.value:null;picked=m.sample(groups?.[mp]||[]);page=0;
   // v2.02.33d(#128): 「2023~2026년 공개 조사 참여 및 공식 게임 기록 확인 완료.」 문구 삭제 — 성공이면 상태 줄을 비운다.
   status.textContent=groups&&trophies?"":"일부 공개 기록 미확인. 확인된 항목만 표시합니다.";medalRender();trophyRender();
  }catch{status.textContent="공개 학교 명부를 불러오지 못했습니다.";status.append(" ",button("다시 확인",refresh));for(const placeholder of doc.querySelectorAll("[data-collective-placeholder]"))placeholder.textContent="공개 학교 명부 미확인 · 다시 확인 후 표시됩니다.";}
  finally{busy=false;}
 }
 void refresh();
 if(m.keys.includes(params.get("kind")))root.requestAnimationFrame(()=>tg.scrollIntoView({block:"nearest"}));
}
const model=modelFactory();root.BeaguHonorExplorerModel=model;if(doc)boot(root,doc,model);
})(typeof window!=="undefined"?window:globalThis,typeof document!=="undefined"?document:null);
