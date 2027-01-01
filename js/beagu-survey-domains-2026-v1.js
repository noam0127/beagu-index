/* 2026 survey 8 domains (R4) block on survey.html — public aggregate only.
   Source: data/survey-region-domains-2026-v1.json (beagu_region_2026_domain_v1, computed 2026-12-25).
   Values are the school-weighted burden index (0~100, higher = more burden). Valid-school counts
   only; respondent counts are never displayed. */
(()=>{
'use strict';
const grid=document.getElementById('tc-domain-grid'),current=document.getElementById('tc-domain-current'),source=document.getElementById('tc-domain-source');
if(!grid||!current)return;
const URL='data/survey-region-domains-2026-v1.json?v=20270101-survey7';
const regionNames=(window.BeaguRegionalStories&&Array.isArray(window.BeaguRegionalStories.regionNames))?window.BeaguRegionalStories.regionNames:['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const KEYS=['D26R4_01','D26R4_02','D26R4_03','D26R4_04','D26R4_05','D26R4_06','D26R4_07','D26R4_08'];
const LABELS=['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응'];
const nf=new Intl.NumberFormat('ko-KR');
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const value=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
function validPack(p){
 if(!p||typeof p!=='object'||!p.values||!p.nSchools)return false;
 return KEYS.every((k,i)=>value(p.values[k])&&count(p.nSchools[k]));
}
function valid(d){
 if(!d||d.schema!==1||d.scope!=='public_region_2026_domain_v1')return false;
 if(typeof d.computedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(d.computedAt)||!Number.isFinite(Date.parse(d.computedAt)))return false;
 if(!Array.isArray(d.domains)||d.domains.length!==8||!d.domains.every((x,i)=>x&&x.key===KEYS[i]&&x.label===LABELS[i]&&text(x.legacyLabel,40)))return false;
 if(!validPack(d.national))return false;
 if(!Array.isArray(d.regions)||d.regions.length!==17)return false;
 return d.regions.every((r,i)=>r&&r.region===regionNames[i]&&validPack(r));
}
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
let data=null,selected='';
function render(){
 if(!data)return;
 const pack=selected?data.regions.find(r=>r.region===selected):data.national;
 if(!pack){selected='';return render();}
 grid.replaceChildren();
 data.domains.forEach((domain,i)=>{
  const card=make('div','tc-domain-card');card.setAttribute('role','listitem');card.dataset.domainKey=domain.key;
  const label=make('span','tc-domain-label',domain.label);
  const val=make('strong','tc-domain-value',pack.values[domain.key].toFixed(1));
  const n=pack.nSchools[domain.key];
  const cnt=make('span','tc-domain-count',n<5?'유효 학교 5곳 미만':'유효 학교 '+nf.format(n)+'곳');
  card.append(label,val,cnt);grid.append(card);
 });
 current.textContent=(selected||'전국')+' · 2026년 8개 분야';
 if(source)source.textContent='출처: 배구지수 2026 조사 8개 분야 지수(2026-12-25 계산) · 0~100, 높을수록 교사 부담이 큼 · 유효 학교 수는 분야별 공개 기록 기준';
}
function applyRegion(region){
 selected=regionNames.includes(region)?region:'';
 if(data)render();
}
const initialRegion=new URLSearchParams(window.location.search).get('region')||'';
if(regionNames.includes(initialRegion))selected=initialRegion;
window.addEventListener('beagu:survey-region',event=>{const region=event&&event.detail&&typeof event.detail.region==='string'?event.detail.region:'';if(region!==selected)applyRegion(region);});
(async()=>{
 try{
  const response=await fetch(URL,{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('domains unavailable');
  const d=await response.json();if(!valid(d))throw Error('invalid domains');
  data=d;render();
 }catch(_){
  grid.replaceChildren();
  current.textContent='2026년 8개 분야 지수를 잠시 불러오지 못했어요. 잠시 후 다시 확인해 주세요.';
 }
})();
})();
