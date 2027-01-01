/* 2026 survey 3 criteria (시간의 보장 T · 존엄과 자율성 J · 공정하고 투명한 운영 P) block on survey.html.
   Public aggregate only, read from the inline JSON block #tc-three-criteria-data in survey.html:
   national school-weighted mean (0~100, higher = more burden) + 17 시도. Regions with fewer than
   minSchools(15) valid schools stay protected and carry no numbers. Valid-school counts only;
   respondent counts are never displayed. */
(()=>{
'use strict';
const host=document.getElementById('tc-three-criteria'),bars=document.getElementById('tc-crit-bars'),
  tableHost=document.getElementById('tc-crit-table-host'),statusEl=document.getElementById('tc-crit-status'),
  raw=document.getElementById('tc-three-criteria-data');
if(!host||!bars||!tableHost||!statusEl||!raw)return;
const KEYS=['T','J','P'];
const LABELS=['시간의 보장','존엄과 자율성','공정하고 투명한 운영'];
const REGIONS=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const nf=new Intl.NumberFormat('ko-KR');
const score=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const count=v=>Number.isSafeInteger(v)&&v>=1;
const keysAre=(o,expected)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===expected.slice().sort().join(',');
const pair=p=>keysAre(p,['avg','n'])&&score(p.avg)&&count(p.n);
function valid(d){
 if(!d||typeof d!=='object'||d.schema!==1||d.year!==2026||d.scope!=='public_region_2026_three_criteria_v1')return false;
 if(typeof d.computedOn!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.computedOn))return false;
 if(typeof d.method!=='string'||!d.method.trim()||d.method.length>40)return false;
 if(!Number.isSafeInteger(d.minSchools)||d.minSchools<1)return false;
 if(!Array.isArray(d.metrics)||d.metrics.length!==3||!d.metrics.every((m,i)=>keysAre(m,['key','label'])&&m.key===KEYS[i]&&m.label===LABELS[i]))return false;
 if(!keysAre(d.national,KEYS)||!KEYS.every(k=>pair(d.national[k])))return false;
 if(!Array.isArray(d.regions)||d.regions.length!==17)return false;
 return d.regions.every((r,i)=>{
  if(!r||r.region!==REGIONS[i])return false;
  if(r.protected===true)return keysAre(r,['region','protected']);
  return keysAre(r,['region',...KEYS])&&KEYS.every(k=>pair(r[k])&&r[k].n>=d.minSchools);
 });
}
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
let data=null;
function renderBars(){
 bars.replaceChildren();
 data.metrics.forEach(m=>{
  const p=data.national[m.key],row=make('div','tc-crit-bar');
  row.setAttribute('role','listitem');row.dataset.metric=m.key;
  const head=make('div','tc-crit-bar-head');
  head.append(make('span','tc-crit-bar-label',m.label),make('strong','tc-crit-bar-value',p.avg.toFixed(2)),make('span','tc-crit-bar-n','n '+nf.format(p.n)));
  const track=make('div','tc-crit-track');track.setAttribute('aria-hidden','true');
  const fill=make('span','tc-crit-fill');fill.style.width=p.avg.toFixed(2)+'%';
  const line=make('span','tc-crit-avgline');line.style.left=p.avg.toFixed(2)+'%';
  track.append(fill,line);
  row.append(head,track);bars.append(row);
 });
}
function renderTable(){
 const table=make('table','tc-crit-table');table.id='tc-crit-table';
 table.setAttribute('aria-label','2026년 3가지 기준 시도별 평균');
 const thead=make('thead'),hr=make('tr');
 const corner=make('th','tc-crit-corner','시도');corner.setAttribute('scope','col');hr.append(corner);
 data.metrics.forEach(m=>{
  const th=make('th','tc-crit-th');th.setAttribute('scope','col');th.dataset.metric=m.key;
  th.append(make('span','tc-crit-key',m.key),make('span','tc-crit-key-label',m.label));
  hr.append(th);
 });
 thead.append(hr);
 const tbody=make('tbody');tbody.id='tc-crit-rows';
 let shown=0;
 data.regions.forEach(r=>{
  const tr=make('tr');tr.dataset.region=r.region;
  const th=make('th','tc-crit-region',r.region);th.setAttribute('scope','row');tr.append(th);
  if(r.protected===true){
   tr.className='tc-crit-protected';tr.dataset.protected='true';
   const td=make('td','tc-crit-protected-cell','표본이 적어 보호(비표시)');td.colSpan=3;tr.append(td);
  }else{
   shown+=1;
   data.metrics.forEach(m=>{
    const p=r[m.key],td=make('td','tc-crit-val');td.dataset.metric=m.key;
    td.append(make('strong','',p.avg.toFixed(1)),make('span','tc-crit-n','n '+nf.format(p.n)));
    tr.append(td);
   });
  }
  tbody.append(tr);
 });
 table.append(thead,tbody);tableHost.replaceChildren(table);
 return shown;
}
function render(){
 const shown=renderTable();
 renderBars();
 statusEl.textContent='시도별 평균 · 유효 학교 '+data.minSchools+'곳 이상 '+shown+'개 시도';
}
(function start(){
 try{
  const d=JSON.parse(raw.textContent||'null');
  if(!valid(d))throw Error('invalid three criteria');
  data=d;render();
 }catch(_){
  bars.replaceChildren();tableHost.replaceChildren();
  statusEl.textContent='3가지 기준 지수를 잠시 불러오지 못했어요. 잠시 후 다시 확인해 주세요.';
 }
})();
})();
