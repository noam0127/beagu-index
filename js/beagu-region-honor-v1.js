/* DEV-0777: public participation presence only. No game awards or points. */
(function(root){
'use strict';
const years=Object.freeze([2023,2024,2025,2026]);
const provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const registry=root.BeaguHonorCore;
const medals=Object.freeze(registry.levels.map(({key,icon,label,grade})=>Object.freeze({key,icon,label,min:grade*20,grade})));
const officeName=o=>['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(o)?'창원교육지원청':o;
const key=(province,office='')=>province+'\u001f'+office;
function grade(p,t){
 if(!Number.isSafeInteger(t)||t<=0||!Number.isSafeInteger(p)||p<0||p>t)return null;
 let i=0;for(let j=1;j<medals.length;j++)if(p*100>=t*medals[j].min)i=j;
 const next=medals[i+1]||null;return {medal:medals[i],rate:p/t*100,next,remaining:next?Math.ceil(t*next.min/100)-p:0};
}
function build(directory,read){
 if(!(directory instanceof Map)||!directory.size||typeof read!=='function')return null;
 const rows=new Map();
 for(const [id,s] of directory){
  if(!s||!provinces.has(s.region))continue;
  if(!/^[A-Z0-9]{7}$/.test(id)||s.id!==id)return null;
  const p=read(id);if(!p||p.complete!==true||!Array.isArray(p.years)||new Set(p.years).size!==p.years.length||p.years.some(y=>!years.includes(y)))return null;
  const office=officeName(s.office),groups=[''];if(typeof office==='string'&&office.endsWith('교육지원청'))groups.push(office);
  for(const o of groups){
   const k=key(s.region,o);let r=rows.get(k);
   if(!r){r={id:k,region:s.region,office:o,kind:o?'office':'province',name:o?s.region+' · '+o:s.region+' 전체',total:0,participating:0,annual:Object.fromEntries(years.map(y=>[y,0]))};rows.set(k,r);}
   r.total++;if(p.years.length)r.participating++;for(const y of p.years)r.annual[y]++;
  }
 }
 if(!rows.size)return null;
 const national={id:'national',region:'전국',office:'',kind:'national',name:'대한민국',total:0,participating:0,annual:Object.fromEntries(years.map(y=>[y,0]))};
 for(const r of rows.values())if(r.kind==='province'){national.total+=r.total;national.participating+=r.participating;for(const y of years)national.annual[y]+=r.annual[y];}
 rows.set(national.id,national);
 for(const r of rows.values())Object.assign(r,grade(r.participating,r.total));return rows;
}
function hallHref(kind,id=''){return ['province','office','national'].includes(kind)?'region-honor-hall.html?scope='+kind+(id?'&id='+encodeURIComponent(id):''):null;}
function detailHref(id){return 'search.html#region-detail='+encodeURIComponent(id);}
const api={years,medals,grade,build,key,hallHref,detailHref};
if(typeof module==='object'&&module.exports)module.exports=api;
if(!root?.document)return;
const doc=root.document;let pending=null;
function load(directory,retry=true){
 if(!pending){
  const task=Promise.resolve().then(async()=>{
   const H=root.BeaguHonorUI,C=root.BeaguPersonalFeedCore;
   if(!H?.readPublicHistory||!H?.publicParticipation||!C?.directoryIndex)throw Error('REGION_HONOR_SOURCE');
   const d=directory instanceof Map?directory:await root.fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(C.directoryIndex);
   await H.readPublicHistory(retry);const result=build(d,id=>H.publicParticipation(id));
   if(!result)throw Error('INCOMPLETE_PUBLIC_HISTORY');return result;
  });
  pending=task;task.catch(()=>{if(pending===task)pending=null;});
 }return pending;
}
function el(tag,cls,txt){const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=String(txt);return e;}
function link(cls,txt,href){const e=el('a',cls,txt);e.href=href;return e;}
const count=n=>n.toLocaleString('ko-KR');
const pct=r=>(Math.floor(r.participating*1000/r.total)/10).toFixed(1)+'%';
// Use precisely the school catalog's existing artwork, without its year-based label.
function singleArt(m){
 const i=medals.indexOf(m),H=root.BeaguHonorUI;
 const a=i===0?H?.previewSprout?.():H?.previewMedal?.(i);
 if(a){a.removeAttribute('title');a.removeAttribute('aria-label');a.setAttribute('aria-hidden','true');return a;}
 const fallback=el('span','region-honor-symbol',m.icon);fallback.setAttribute('aria-hidden','true');return fallback;
}
function art(m,kind='province'){
 const stack=el('span','region-honor-stack');stack.dataset.collective=kind;stack.setAttribute('aria-hidden','true');
 for(let i=0;i<(kind==='national'?3:2);i++)stack.append(singleArt(m));
 return stack;
}
function mountBadge(heading,profile,directory){
 if(!heading||!['province','office','national'].includes(profile?.kind)||heading.querySelector('[data-region-honor-badge]'))return;
 const a=link('region-honor-badge','훈장',hallHref(profile.kind,profile.id));a.dataset.regionHonorBadge='1';a.dataset.state='checking';a.setAttribute('aria-label',profile.name+' 명예의 전당 · 훈장 확인 중');heading.append(a);
 void load(directory).then(rows=>{
  if(!a.isConnected)return;
  const r=rows.get(profile.id);if(!r||r.kind!==profile.kind||r.total!==profile.count)throw Error('REGION_HONOR_MISMATCH');
  const label=r.medal.label+' · 역대 누적 참여율 '+pct(r)+' · 명예의 전당';
  a.replaceChildren(art(r.medal,r.kind));a.title=label;a.setAttribute('aria-label',label);a.dataset.state='ready';
 }).catch(()=>{if(a.isConnected){a.dataset.state='unavailable';a.title='공개 참여자료 미확인 · 명예의 전당';a.setAttribute('aria-label',profile.name+' '+a.title);}});
}
function mountHall(){
 const host=doc.getElementById('region-honor-live');if(!host)return;
 const params=new URLSearchParams(root.location.search),kind=params.get('scope')||'province',id=params.get('id')||(kind==='national'?'national':null);
 if(!['province','office','national'].includes(kind)){host.replaceChildren(el('p','honor-status','올바르지 않은 명예의 전당 주소입니다.'));return;}
 doc.querySelector('[data-region-honor-tab="'+kind+'"]')?.setAttribute('aria-current','page');
 function selected(r){
  const panel=el('section','honor-panel region-honor-selected');
  const heading=el('h2','region-honor-heading',r.name);heading.append(art(r.medal,r.kind));
  panel.append(heading,el('p','honor-status',r.medal.label+' · 역대 누적 참여율'),el('strong','region-honor-big',pct(r)),el('p','',count(r.participating)+' / '+count(r.total)+'개교 참여'));
  const bar=el('progress','region-honor-progress');bar.max=r.total;bar.value=r.participating;bar.setAttribute('aria-label','역대 참여 학교 비율');panel.append(bar);
  panel.append(el('p','',r.next?r.next.icon+' '+r.next.label+'까지 '+count(r.remaining)+'개교 더 참여하면 됩니다.':'최고 단계 역대참여율훈장(금메달)을 달성했습니다.'));
  const annual=el('div','region-honor-annual');
  for(const y of years){const cell=el('div','');cell.append(el('strong','',y+'년'),el('span','',count(r.annual[y])+'개교'));annual.append(cell);}
  panel.append(el('h3','','연도별 참여학교 수'),annual,el('p','honor-status','현재 공개 학교명부 기준 · 여러 해 참여한 학교는 누적 참여율에서 한 번만 계산합니다.'));
  const p=new URLSearchParams();p.set('hall_scope',r.kind);if(r.kind!=='national')p.set('hall_region',r.region);if(r.office)p.set('hall_office',r.office);
 panel.append(link('honor-action','상세 및 소속학교 보기',detailHref(r.id)),link('honor-action','소속 학교 명예의 전당','honor-hall.html?'+p.toString()),link('honor-action','전체 명예의 전당','honor-hall.html'));return panel;
 }
 function overview(rows){
  const panel=el('section','honor-panel');panel.append(el('h2','','참여 훈장 도감'),el('p','honor-status','훈장을 선택하면 해당 등급의 실제 지역을 볼 수 있습니다.'));
  const buttons=el('div','region-honor-grades'),list=el('div','region-honor-list');let active=null;
  function filter(m){
   active=m;for(const b of buttons.children)b.setAttribute('aria-pressed',String(b.dataset.grade===(m||'all')));
   const found=rows.filter(r=>!m||r.medal.key===m).sort((a,b)=>b.rate-a.rate||a.name.localeCompare(b.name,'ko'));
   list.replaceChildren(el('p','honor-status',count(found.length)+'곳'));
   if(!found.length)list.append(el('p','honor-status','해당 훈장을 보유한 곳이 아직 없습니다.'));
   for(const r of found){const a=link('region-honor-row','',hallHref(kind,r.id));a.append(art(r.medal,r.kind),el('strong','',r.name),el('span','region-honor-rate',pct(r)));a.setAttribute('aria-label',r.name+' '+r.medal.label+' '+pct(r)+' 명예의 전당');list.append(a);}
  }
  const all=el('button','','전체');all.type='button';all.dataset.grade='all';all.addEventListener('click',()=>filter(null));buttons.append(all);
  for(const m of registry.ordered(medals)){const b=el('button','');b.append(art(m,kind),el('span','',m.label+' '+m.min+'%~'));b.type='button';b.dataset.grade=m.key;b.addEventListener('click',()=>filter(active===m.key?null:m.key));buttons.append(b);}
  panel.append(buttons,list);filter(null);return panel;
 }
 host.replaceChildren(el('p','honor-status','공개 참여자료 확인 중…'));
 void load().then(model=>{
  if(!host.isConnected)return;
  if(id!==null){const r=model.get(id);if(!r||r.kind!==kind){host.replaceChildren(el('p','honor-status','관할 명부에서 요청한 지역을 확인할 수 없습니다.'),link('honor-action','목록 보기',hallHref(kind)));return;}host.replaceChildren(selected(r));}
  else host.replaceChildren(overview([...model.values()].filter(r=>r.kind===kind)));
 }).catch(()=>{
  if(!host.isConnected)return;const retry=el('button','honor-action','다시 확인');retry.type='button';retry.addEventListener('click',mountHall);
  host.replaceChildren(el('p','honor-status','전체 연도 공개 참여자료를 확인하지 못했습니다. 미확인 자료로 훈장을 수여하지 않습니다.'),retry);
 });
}

let rankLoader;
function loadTrophies(){
 const shared=root.BeaguGameRankUI?.loader;if(shared?.load)return shared.load();
 rankLoader??=root.BeaguGameRankSnapshot.createLoader(root.BeaguOfficialSchoolRankReader);return rankLoader.load();
}
// The shared public reader caches successes and coalesces concurrent requests.
// Retry once for visible suggestions, never once per keystroke or per school.
const previewRetries=new Set();
let previewTimer=null,retryAfter=0,previewId=0;
function retryPreview(task){
 previewRetries.add(task);
 if(previewTimer!==null)return;
 previewTimer=root.setTimeout(()=>{
  previewTimer=null;
  const tasks=[...previewRetries];previewRetries.clear();
  for(const retry of tasks)if(retry())retryAfter=Date.now()+5000;
 },Math.max(250,retryAfter-Date.now()));
}
// The game reader drops its pending request on a session change or pagehide.
// Refresh only connected options, retaining keyboard focus and the public badge.
const refreshers=new WeakMap();
function refreshVisible(){
 if(doc.hidden)return;
 for(const slot of doc.querySelectorAll('.region-honor-preview')){
  if(!slot.closest('[hidden]'))refreshers.get(slot)?.();
 }
}
for(const event of ['beagu:level-state-change','beagu:participation-authenticated','beagu:participation-logged-out'])
 root.addEventListener(event,refreshVisible);
root.addEventListener('pageshow',event=>{if(event.persisted)refreshVisible();});
root.addEventListener('storage',event=>{if(!event.key||event.key==='beagu-level-session-v1')refreshVisible();});
doc.addEventListener('visibilitychange',refreshVisible);
function mountPreview(host,row,directory){
 if(!host||!row)return;
 const school=typeof row.schoolId==='string',kind=row.scope||row.kind||row.type;
 const prior=host.querySelector(':scope > .region-honor-preview');
 const slot=el('span','region-honor-preview');
 slot.id=prior?.id||'beagu-honor-preview-'+(++previewId);
 slot.setAttribute('role','img');
 if(prior)prior.replaceWith(slot);else host.append(slot);
 // The option may already have a name for distinguishing schools of the same name.
 const described=new Set((host.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
 described.add(slot.id);host.setAttribute('aria-describedby',[...described].join(' '));
 const current=()=>slot.isConnected&&slot.parentNode===host;
 const pslot=el('span','honor-preview-participation'),tslot=el('span','honor-preview-trophies');
 slot.append(pslot);
 const firstAwards=root.BeaguFirstParticipation,first=school&&firstAwards?.get(row.schoolId);
 const firstIcon=first&&firstAwards.icon?.(first.kind);
 const firstLabel=firstIcon&&['첫참여훈장',first.title,first.description].filter(Boolean).join(' · ');
 if(firstIcon){
  const mark=el('span','honor-preview-first');
  mark.dataset.firstKind=first.kind;mark.title=firstLabel;
  mark.append(firstIcon);slot.prepend(mark);firstAwards.explain?.(host,mark,first);
 }
 if(school){
  slot.append(tslot);
  root.BeaguHonorUI?.placeHonors?.(slot,{first:slot.querySelector('.honor-preview-first'),participation:pslot,game:tslot});
 }
 function describe(){
  const labels=[firstLabel,pslot.title,...Array.from(tslot.children,n=>n.title)].filter(Boolean);
  slot.title=labels.join(' · ');slot.setAttribute('aria-label',slot.title);
 }
 function paint(state,label,node){
  slot.dataset.state=state;pslot.title=label;
  pslot.replaceChildren(node);describe();
 }
 paint('checking','훈장 확인 중','확인 중');
 const id=kind==='national'?'national':key(row.region,kind==='office'?officeName(row.office):'');
 async function readPreview(retry){
  if(!current())return;
  try{
   if(school){
    if(!/^[A-Z0-9]{7}$/.test(row.schoolId))throw Error('INVALID_SCHOOL');
    const H=root.BeaguHonorUI;
    await H.readPublicHistory(retry);
    if(!current())return;
    const p=H.publicParticipation(row.schoolId);
    if(p?.complete!==true||!Number.isInteger(p.count)||p.count<0||p.count>4)throw Error('INCOMPLETE_PUBLIC_HISTORY');
    const m=medals[p.count];
    paint('ready',(root.BeaguHonorCore?.levels?.[p.count].label||m.label)+' · '+p.count+'개년 참여',singleArt(m));
   }else{
    const rows=await load(directory,retry);
    if(!current())return;
    const r=rows.get(id);
    if(!r||r.kind!==kind)throw Error('REGION_HONOR_MISMATCH');
    paint('ready',r.medal.label+' · 역대 누적 참여율 '+pct(r),art(r.medal,r.kind));
   }
  }catch{
   if(!current())return;
   if(retry){paint('unavailable','공개 참여자료 미확인','미확인');return;}
   retryPreview(()=>{
    if(!current()||host.closest('[hidden]'))return false;
    void readPreview(true);return true;
   });
  }
 }
 let revision=0;
 async function readTrophies(ticket,retry){
  if(!current()||ticket!==revision)return;
  try{
   const snapshot=await loadTrophies(),G=root.BeaguGameMedals;
   if(!current()||ticket!==revision)return;
   if(!G?.select||!G?.guideItems||!root.BeaguHonorCore?.gameIndex(snapshot))throw Error('UNVERIFIED_TROPHIES');
   const awards=G.select(snapshot,row.schoolId),guide=awards.length?G.guideItems():[];
   const icons=[];
   for(const award of awards){
    const icon=guide.find(g=>g.key===award.key)?.icon;if(!icon)continue;
    const mark=el('span','honor-preview-trophy');mark.title=root.BeaguHonorCore.gameTitle(award);mark.dataset.honorRank=String(award.rank);mark.setAttribute('aria-label',mark.title);mark.append(icon,el('small','',String(award.rank)));icons.push(mark);
   }
   tslot.replaceChildren(...icons);describe();
  }catch{
   if(!current()||ticket!==revision||retry)return;
   retryPreview(()=>{
    if(!current()||ticket!==revision||host.closest('[hidden]'))return false;
    void readTrophies(ticket,true);return true;
   });
  }
 }
 function refresh(){
  if(!current())return;
  if(slot.dataset.state!=='ready')void readPreview(false);
  if(school)void readTrophies(++revision,false);
 }
 refreshers.set(slot,refresh);
 // Callers assemble disconnected rows synchronously before inserting the list.
 void Promise.resolve().then(refresh);
}
function mountScopeSummary(host,kind,id,directory){
 if(!host)return;
 const note=el('span','honor-status','선택 범위의 집단 훈장 확인 중');host.replaceChildren(note);
 void load(directory).then(rows=>{
  if(!note.isConnected||note.parentNode!==host)return;
  const r=rows.get(id);if(!r||r.kind!==kind)throw Error('SCOPE');
  const a=link('region-honor-row','',hallHref(kind,id));
  a.append(art(r.medal,kind),el('strong','',r.name+' · '+r.medal.label),el('span','region-honor-rate',pct(r)));
  a.setAttribute('aria-label',r.name+' '+r.medal.label+' '+pct(r)+' 명예의 전당');
  host.replaceChildren(a);
 }).catch(()=>{if(note.isConnected&&note.parentNode===host)note.textContent='선택 범위의 집단 훈장 미확인';});
}
function randomTen(rows){
 const a=rows.slice();for(let i=0;i<Math.min(a.length,10);i++){const j=i+Math.floor(Math.random()*(a.length-i));[a[i],a[j]]=[a[j],a[i]];}return a.slice(0,10);
}
function mountOverview(host,kind,directory){
 if(!host||!['province','office','national'].includes(kind))return;
 const title=kind==='province'?'지역':kind==='office'?'교육지원청':'대한민국';
 host.replaceChildren(el('h2','',title),el('p','honor-status','역대 한 번 이상 조사에 참여한 고유 학교의 비율 · 0/20/40/60/80% 기준'));
 const status=el('p','honor-status','공개 참여 기록 확인 중…'),grid=el('div','region-honor-overview-grid'),detail=el('div','region-honor-overview-detail');detail.setAttribute('aria-live','polite');host.append(status,grid,detail);
 let rows=[],pick=0,all=false,sampled=[],page=0,open=false;const controls=[];
 function item(r){
  const a=link('region-honor-row','',hallHref(kind,r.id));a.append(art(r.medal,kind),el('strong','',r.name),el('span','region-honor-rate',pct(r)));a.title=r.name+' · '+r.medal.label+' · '+count(r.participating)+'/'+count(r.total)+'개교';return a;
 }
 function draw(){
  const selected=rows.filter(r=>r.medal.key===medals[pick].key);
  controls.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===pick));b.querySelector('strong').textContent=count(rows.filter(r=>r.medal.key===medals[i].key).length)+'곳';});
  detail.replaceChildren(el('h3','',medals[pick].label+' · '+(all?'전체 목록':kind==='national'?'대한민국':'랜덤 대표 최대 10곳')));
  if(!selected.length){detail.append(el('p','honor-status','해당 훈장 보유 기관 없음 (0곳)'));return;}
  // Ten-place lists start folded like the school lists; expanding is in place.
  // v2.02.33d(석담님 지시 #128): 「…명단 펼쳐보기」 문장 대신, 상자 모양 토글(펼치기 ▾ / 접기 ▴)로 명단을 연다.
  const body=el('details','region-honor-fold'),summary=el('summary','region-honor-fold-summary');
  const label=all?'전체 목록 명단':kind==='national'?'대한민국 명단':'랜덤 대표 최대 10곳 명단';
  const text=el('span','region-honor-fold-label',label),toggleBox=el('span','region-honor-fold-toggle'),toggleText=el('span','region-honor-fold-toggle-text','펼치기'),chev=el('span','region-honor-fold-chevron','▾');
  toggleBox.setAttribute('aria-hidden','true');toggleBox.append(toggleText,chev);
  const paint=()=>{body.dataset.open=body.open?'1':'0';toggleText.textContent=body.open?'접기':'펼치기';};
  body.open=open;body.addEventListener('toggle',()=>{open=body.open;paint();});
  body.append(summary);summary.append(text,toggleBox);paint();detail.append(body);
  const buttons=el('div','region-honor-grades'),shuffle=el('button','','다시 뽑기'),toggle=el('button','',all?'랜덤 대표':'전체 보기');
  shuffle.type=toggle.type='button';shuffle.addEventListener('click',()=>{all=false;page=0;sampled=randomTen(selected);draw();});toggle.addEventListener('click',()=>{all=!all;page=0;draw();});
  if(selected.length>1)buttons.append(shuffle,toggle);body.append(buttons);
  const list=el('div','region-honor-list'),sorted=selected.slice().sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  for(const r of all?sorted.slice(page*30,(page+1)*30):sampled)list.append(item(r));body.append(list);
  if(all&&sorted.length>30){const p=el('div','region-honor-grades'),prev=el('button','','이전'),next=el('button','','다음');prev.type=next.type='button';prev.disabled=page===0;next.disabled=(page+1)*30>=sorted.length;prev.addEventListener('click',()=>{page--;draw();});next.addEventListener('click',()=>{page++;draw();});p.append(prev,el('span','',(page+1)+' / '+Math.ceil(sorted.length/30)),next);body.append(p);}
 }
 void load(directory).then(model=>{
  if(!host.isConnected)return;rows=[...model.values()].filter(r=>r.kind===kind);if(!rows.length)throw Error('EMPTY_SCOPE');
  status.textContent=kind==='national'?count(rows[0].participating)+' / '+count(rows[0].total)+'개교 참여 · '+pct(rows[0]):count(rows.length)+'곳 · 공개 관할 명부 기준';
  pick=kind==='national'?medals.findIndex(m=>m.key===rows[0].medal.key):0;
  for(const m of registry.ordered(medals)){const i=m.grade,b=el('button','region-honor-overview-card');b.type='button';b.append(art(m,kind),el('span','',m.label),el('strong','','확인 중'));b.addEventListener('click',()=>{pick=i;all=false;page=0;open=false;sampled=randomTen(rows.filter(r=>r.medal.key===m.key));draw();});controls[i]=b;grid.append(b);}
  sampled=randomTen(rows.filter(r=>r.medal.key===medals[pick].key));draw();
 }).catch(()=>{if(host.isConnected){status.textContent='완전한 공개 참여 기록 미확인 · 미확인을 새싹이나 0곳으로 표시하지 않습니다.';const b=el('button','honor-action','다시 확인');b.type='button';b.addEventListener('click',()=>mountOverview(host,kind,directory));detail.append(b);}});
}
root.BeaguRegionHonor=Object.freeze({...api,load,mountBadge,mountPreview,mountOverview,mountScopeSummary,loadTrophies});
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mountHall,{once:true});else mountHall();
})(typeof window==='object'?window:globalThis);
