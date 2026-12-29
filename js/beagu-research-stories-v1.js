/* Public aggregate research stories. Loaded only when the research view opens. */
(()=>{
'use strict';
const SOURCE='data/research-stories-v1.json?v=research-stories-v1';
const YEARS=[2023,2024,2025,2026];
const LABELS=['그때, 우리 학교의 모습','시간이 들려주는 변화'];
const KINDS=['원응답 집계','탐색 분석','학교 단위 잠정 비교','교차분석'];
const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
const text=(v,max=600)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
const keys=(o,required,optional=[])=>o&&typeof o==='object'&&!Array.isArray(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const count=v=>Number.isSafeInteger(v)&&v>=0;
function validCount(o){return keys(o,['numerator','denominator'])&&count(o.numerator)&&count(o.denominator)&&o.denominator>0&&o.numerator<=o.denominator;}
function validEvidence(e){
 if(!keys(e,['kind','source','analysisId','period','sample','method','limitations'],['count','numerator','denominator']))return false;
 if(!KINDS.includes(e.kind)||!text(e.source,300)||!text(e.analysisId,100)||!text(e.period,80)||!text(e.sample,500)||!text(e.method,1200)||!Array.isArray(e.limitations)||e.limitations.length<1||e.limitations.length>8||!e.limitations.every(s=>text(s,900)))return false;
 if(e.count!==undefined&&!validCount(e.count))return false;
 if(e.numerator!==undefined||e.denominator!==undefined)return validCount({numerator:e.numerator,denominator:e.denominator});
 return true;
}
function validStat(s){
 if(!keys(s,['label','value','unit'])||!text(s.label,160)||typeof s.value!=='string'||!/^[-+−]?\d{1,6}(?:\.\d{1,4})?$/.test(s.value)||!['%','%p','점','건','개교'].includes(s.unit))return false;
 const n=Number(s.value.replace('−','-'));
 if(!Number.isFinite(n))return false;
 if(s.unit==='%')return n>=0&&n<=100;
 if(s.unit==='%p')return Math.abs(n)<=100;
 if(s.unit==='점')return Math.abs(n)<=100;
 return Number.isSafeInteger(n)&&n>=0;
}
function validComparison(c){
 return keys(c,['fromLabel','toLabel','from','to','unit'])&&text(c.fromLabel,40)&&text(c.toLabel,40)&&c.unit==='%'&&Number.isFinite(c.from)&&c.from>=0&&c.from<=100&&Number.isFinite(c.to)&&c.to>=0&&c.to<=100;
}
function validCard(c,longitudinal){
 if(!keys(c,['id','title','kicker','summary','stat','teacherQuestion','evidence'],['comparison','count']))return false;
 if(!text(c.id,90)||!text(c.title,150)||!text(c.kicker,100)||!text(c.summary,900)||!text(c.teacherQuestion,500)||!validStat(c.stat)||!validEvidence(c.evidence))return false;
 if(c.comparison!==undefined&&(!longitudinal||!validComparison(c.comparison)))return false;
 if(c.count!==undefined&&!validCount(c.count))return false;
 return !longitudinal||c.evidence.kind==='학교 단위 잠정 비교';
}
function validCards(cards,longitudinal){
 return Array.isArray(cards)&&cards.length>0&&cards.length<=12&&new Set(cards.map(c=>c?.id)).size===cards.length&&cards.every(c=>validCard(c,longitudinal));
}
function valid(d){
 if(!keys(d,['schema','asOf','scope','intro','crossSection','longitudinal'])||d.schema!==1||d.scope!=='public_teacher_research_stories_v1'||!text(d.intro,600)||typeof d.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)||!Number.isFinite(Date.parse(d.asOf)))return false;
 if(new Date(d.asOf).toISOString().slice(0,10)!==d.asOf)return false;
 const a=d.crossSection,b=d.longitudinal;
 if(!keys(a,['label','description','years'])||a.label!==LABELS[0]||!text(a.description,600)||!Array.isArray(a.years)||a.years.length!==4)return false;
 if(!a.years.every((y,i)=>keys(y,['year','intro','scopeNote','cards'])&&y.year===YEARS[i]&&text(y.intro,600)&&text(y.scopeNote,900)&&validCards(y.cards,false)))return false;
 return keys(b,['label','description','scopeNote','cards'])&&b.label===LABELS[1]&&text(b.description,600)&&text(b.scopeNote,1200)&&validCards(b.cards,true);
}
let request=null,mountNumber=0;
function load(){
 if(!request)request=(async()=>{
  const response=await fetch(SOURCE,{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('research stories unavailable');
  const d=await response.json();if(!valid(d))throw Error('invalid research stories');
  return d;
 })();
 return request;
}
function evidenceRow(list,label,value){list.append(make('dt','',label),make('dd','',value));}
function renderCard(item,longitudinal){
 const card=make('article','tc-rs-card');card.dataset.researchId=item.id;
 const tag=make('p','tc-rs-kicker',item.kicker),title=make('h5','tc-rs-card-title',item.title);
 card.append(tag,title,make('p','tc-rs-summary',item.summary));
 const metric=make('div','tc-rs-metric'),value=make('p','tc-rs-value');
 value.append(make('strong','',item.stat.value),make('span','tc-rs-unit',item.stat.unit));
 metric.append(value,make('p','tc-rs-metric-label',item.stat.label));card.append(metric);
 if(longitudinal&&item.comparison){
  const c=item.comparison,comparison=make('dl','tc-rs-comparison');
  for(const [label,n] of [[c.fromLabel,c.from],[c.toLabel,c.to]]){
   const cell=make('div','');cell.append(make('dt','',label),make('dd','',n.toFixed(2)+c.unit));comparison.append(cell);
  }
  card.append(comparison);
 }
 const question=make('div','tc-rs-question');question.append(make('span','tc-rs-question-label','학교를 살필 때'),make('p','',item.teacherQuestion));card.append(question);
 const details=make('details','tc-rs-evidence'),summary=make('summary','','어떻게 읽었나요?'),list=make('dl','tc-rs-evidence-list'),e=item.evidence;
 evidenceRow(list,'기록의 성격',e.kind);evidenceRow(list,'살펴본 때',e.period);evidenceRow(list,'살펴본 응답',e.sample);evidenceRow(list,'읽은 방법',e.method);evidenceRow(list,'출처',e.source+' · '+e.analysisId);
 const limitations=make('ul','tc-rs-limitations');e.limitations.forEach(s=>limitations.append(make('li','',s)));
 details.append(summary,list,limitations);card.append(details);return card;
}
function mount(parent){
 const instance=++mountNumber,host=make('section','tc-research-stories');host.setAttribute('aria-label','연구로 만나는 학교의 모습');
 const intro=make('p','tc-rs-intro','지난 교실의 풍경과 해마다 이어진 변화를, 선생님의 하루에 가까운 이야기로 만나보세요.');
 // v2.02.33d(#132): 과거 조사 탭(.tc-ha-tabs)·연도 버튼(.tc-ha-years)과 같은 선택 항목 UI로 통일한다.
 const choices=make('div','tc-ha-tabs tc-rs-choices');choices.setAttribute('role','group');choices.setAttribute('aria-label','연구 이야기 선택');
 const body=make('div','tc-rs-body');body.id='tc-rs-content-'+instance;
 const status=make('p','tc-rs-status','연구 이야기를 불러오고 있어요.');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const yearFilter=make('div','tc-ha-filter'),yearLabel=make('span','tc-ha-filter-label','연도');
 const yearNav=make('div','tc-ha-years tc-rs-years');yearNav.setAttribute('role','group');yearNav.setAttribute('aria-label','그때의 모습 연도 선택');
 yearFilter.append(yearLabel,yearNav);
 let selected=0,year=2025,data=null,failed=false,pending=false;
 const descriptions=['그해의 목소리에서 돌아본 학교생활','같은 학교의 기록을 이어 읽는 변화'];
 const buttons=LABELS.map((label,i)=>{
  const button=make('button','tc-rs-choice');button.type='button';button.setAttribute('aria-controls',body.id);button.setAttribute('aria-pressed',String(i===0));
  button.append(make('span','tc-rs-choice-title',label),make('span','tc-rs-choice-description',descriptions[i]));
  button.addEventListener('click',()=>{if(selected!==i){selected=i;draw();}});choices.append(button);return button;
 });
 const yearButtons=YEARS.map(y=>{
  const button=make('button','',y+'년');button.type='button';button.setAttribute('aria-label',y+'년 이야기');button.setAttribute('aria-pressed',String(y===year));button.setAttribute('aria-controls',body.id);
  button.addEventListener('click',()=>{if(year!==y){year=y;draw();}});yearNav.append(button);return button;
 });
 function draw(){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
  yearButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(YEARS[i]===year)));yearFilter.hidden=selected!==0;
  body.replaceChildren();
  if(!data){
   status.textContent=failed?'연구 이야기를 잠시 불러오지 못했어요. 아래의 기존 핵심 분석은 계속 읽을 수 있습니다.':'연구 이야기를 불러오고 있어요.';
   if(failed){const retry=make('button','tc-rs-retry','다시 불러오기');retry.type='button';retry.addEventListener('click',()=>{if(!pending){request=null;void fill();}});body.append(retry);}
   return;
  }
  const longitudinal=selected===1,section=longitudinal?data.longitudinal:data.crossSection,record=longitudinal?section:section.years.find(y=>y.year===year);
  body.append(make('h4','tc-rs-heading',longitudinal?'해를 건너, 달라진 학교의 하루':year+'년, 우리가 남긴 모습'));
  body.append(make('p','tc-rs-description',longitudinal?section.description:record.intro));
  body.append(make('p','tc-rs-scope',record.scopeNote));
  const cards=make('div','tc-rs-cards');record.cards.forEach(c=>cards.append(renderCard(c,longitudinal)));body.append(cards);
  body.append(make('p','tc-rs-asof','기록 확인일 '+data.asOf+' · 학교를 고를 때 함께 살펴볼 이야기입니다.'));
  status.textContent=(longitudinal?'시간이 들려주는 변화':year+'년의 모습')+' · 이야기 '+record.cards.length+'개';
 }
 async function fill(){
  pending=true;failed=false;draw();host.setAttribute('aria-busy','true');
  try{data=await load();intro.textContent=data.intro;}
  catch(_){failed=true;}
  finally{pending=false;host.removeAttribute('aria-busy');draw();}
 }
 host.append(intro,choices,yearFilter,status,body);parent.append(host);void fill();return host;
}
window.BeaguResearchStories=Object.freeze({mount});
})();
