/* DEV-0777: public participation presence only. No game awards or points. */
(function(root){
'use strict';
const years=Object.freeze([2023,2024,2025,2026]);
const provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const medals=Object.freeze([['sprout','🌱','새싹',0],['certificate','📜','상장',20],['bronze','🥉','동메달',40],['silver','🥈','은메달',60],['gold','🥇','금메달',80]].map(([key,icon,label,min])=>Object.freeze({key,icon,label,min})));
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
 for(const r of rows.values())Object.assign(r,grade(r.participating,r.total));return rows;
}
function hallHref(kind,id=''){return ['province','office'].includes(kind)?'region-honor-hall.html?scope='+kind+(id?'&id='+encodeURIComponent(id):''):null;}
function detailHref(id){return 'search.html#region-detail='+encodeURIComponent(id);}
const api={years,medals,grade,build,key,hallHref,detailHref};
if(typeof module==='object'&&module.exports)module.exports=api;
if(!root?.document)return;
const doc=root.document;let pending=null;
function load(directory){
 if(!pending){
  const task=Promise.resolve().then(async()=>{
   const H=root.BeaguHonorUI,C=root.BeaguPersonalFeedCore;
   if(!H?.readPublicHistory||!H?.publicParticipation||!C?.directoryIndex)throw Error('REGION_HONOR_SOURCE');
   const d=directory instanceof Map?directory:await root.fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(C.directoryIndex);
   await H.readPublicHistory();const result=build(d,id=>H.publicParticipation(id));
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
function art(m){
 const i=medals.indexOf(m),H=root.BeaguHonorUI;
 const a=i===0?H?.previewSprout?.():H?.previewMedal?.(i);
 if(a){a.removeAttribute('title');a.removeAttribute('aria-label');a.setAttribute('aria-hidden','true');return a;}
 const fallback=el('span','region-honor-symbol',m.icon);fallback.setAttribute('aria-hidden','true');return fallback;
}
function mountBadge(heading,profile,directory){
 if(!heading||!['province','office'].includes(profile?.kind)||heading.querySelector('[data-region-honor-badge]'))return;
 const a=link('region-honor-badge','훈장',hallHref(profile.kind,profile.id));a.dataset.regionHonorBadge='1';a.dataset.state='checking';a.setAttribute('aria-label',profile.name+' 명예의 전당 · 훈장 확인 중');heading.append(a);
 void load(directory).then(rows=>{
  if(!a.isConnected)return;
  const r=rows.get(profile.id);if(!r||r.kind!==profile.kind||r.total!==profile.count)throw Error('REGION_HONOR_MISMATCH');
  const label=r.medal.label+' · 역대 누적 참여율 '+pct(r)+' · 명예의 전당';
  a.replaceChildren(art(r.medal));a.title=label;a.setAttribute('aria-label',label);a.dataset.state='ready';
 }).catch(()=>{if(a.isConnected){a.dataset.state='unavailable';a.title='공개 참여자료 미확인 · 명예의 전당';a.setAttribute('aria-label',profile.name+' '+a.title);}});
}
function mountHall(){
 const host=doc.getElementById('region-honor-live');if(!host)return;
 const params=new URLSearchParams(root.location.search),kind=params.get('scope')||'province',id=params.get('id');
 if(!['province','office'].includes(kind)){host.replaceChildren(el('p','honor-status','올바르지 않은 명예의 전당 주소입니다.'));return;}
 doc.querySelector('[data-region-honor-tab="'+kind+'"]')?.setAttribute('aria-current','page');
 function selected(r){
  const panel=el('section','honor-panel region-honor-selected');
  const heading=el('h2','region-honor-heading',r.name);heading.append(art(r.medal));
  panel.append(heading,el('p','honor-status',r.medal.label+' · 역대 누적 참여율'),el('strong','region-honor-big',pct(r)),el('p','',count(r.participating)+' / '+count(r.total)+'개교 참여'));
  const bar=el('progress','region-honor-progress');bar.max=r.total;bar.value=r.participating;bar.setAttribute('aria-label','역대 참여 학교 비율');panel.append(bar);
  panel.append(el('p','',r.next?r.next.icon+' '+r.next.label+'까지 '+count(r.remaining)+'개교 더 참여하면 됩니다.':'최고 단계 금메달을 달성했습니다.'));
  const annual=el('div','region-honor-annual');
  for(const y of years){const cell=el('div','');cell.append(el('strong','',y+'년'),el('span','',count(r.annual[y])+'개교'));annual.append(cell);}
  panel.append(el('h3','','연도별 참여학교 수'),annual,el('p','honor-status','현재 공개 학교명부 기준 · 여러 해 참여한 학교는 누적 참여율에서 한 번만 계산합니다.'));
  panel.append(link('honor-action','지역 상세 및 소속학교 보기',detailHref(r.id)),link('honor-action','전체 '+(kind==='province'?'지역':'교육지원청')+' 훈장 보기',hallHref(kind)));return panel;
 }
 function overview(rows){
  const panel=el('section','honor-panel');panel.append(el('h2','','참여 훈장 도감'),el('p','honor-status','훈장을 선택하면 해당 등급의 실제 지역을 볼 수 있습니다.'));
  const buttons=el('div','region-honor-grades'),list=el('div','region-honor-list');let active=null;
  function filter(m){
   active=m;for(const b of buttons.children)b.setAttribute('aria-pressed',String(b.dataset.grade===(m||'all')));
   const found=rows.filter(r=>!m||r.medal.key===m).sort((a,b)=>b.rate-a.rate||a.name.localeCompare(b.name,'ko'));
   list.replaceChildren(el('p','honor-status',count(found.length)+'곳'));
   if(!found.length)list.append(el('p','honor-status','해당 훈장을 보유한 곳이 아직 없습니다.'));
   for(const r of found){const a=link('region-honor-row','',hallHref(kind,r.id));a.append(art(r.medal),el('strong','',r.name),el('span','region-honor-rate',pct(r)));a.setAttribute('aria-label',r.name+' '+r.medal.label+' '+pct(r)+' 명예의 전당');list.append(a);}
  }
  const all=el('button','','전체');all.type='button';all.dataset.grade='all';all.addEventListener('click',()=>filter(null));buttons.append(all);
  for(const m of medals){const b=el('button','');b.append(art(m),el('span','',m.label+' '+m.min+'%~'));b.type='button';b.dataset.grade=m.key;b.addEventListener('click',()=>filter(active===m.key?null:m.key));buttons.append(b);}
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
root.BeaguRegionHonor=Object.freeze({...api,load,mountBadge});
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mountHall,{once:true});else mountHall();
})(typeof window==='object'?window:globalThis);
