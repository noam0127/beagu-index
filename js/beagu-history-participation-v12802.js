/* v1.28.02: public aggregate history, separate from 2026 live counters. */
(()=>{
'use strict';
const root=document.getElementById('tc-history-archive');
if(!root)return;
const fallback=document.getElementById('tc-detail');
const nf=new Intl.NumberFormat('ko-KR');
const fmt=n=>nf.format(n);
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const text=s=>typeof s==='string'&&s.length>0&&s.length<=300;
const pct=(a,b)=>b?100*a/b:null;
const percent=n=>n===null?'검증 후 공개':n.toFixed(1)+'%';
const number=(n,u='개교')=>n===null?'검증 후 공개':fmt(n)+u;
const make=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;};
function valid(d){
 // v2.02.45: baseline values and the number of years are no longer hardcoded; the snapshot's own baseline/counts are validated instead.
 if(!d||d.schema!==1||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)||!Number.isFinite(Date.parse(d.asOf))||!integer(d.baseline?.submissions)||d.baseline.submissions<1||!integer(d.baseline?.schools)||d.baseline.schools<1||!text(d.submissionScope)||!text(d.schoolScope))return false;
 if(!Array.isArray(d.years)||d.years.length<3||d.years.length>4||!Array.isArray(d.repeat)||d.repeat.length!==d.years.length||!d.repeat.every(integer)||!integer(d.uniquePublishedSchools))return false;
 const names=['강원','경기','경남','경북','광주','대구','대전','부산','서울','세종','울산','인천','전남','전북','제주','충남','충북'];
 if(!d.years.every((y,i)=>y.year===2023+i&&integer(y.submissions)&&integer(y.publishedSchools)&&integer(y.firstPublishedSchools)&&y.firstPublishedSchools<=y.publishedSchools&&Array.isArray(y.regions)&&y.regions.length===17&&y.regions.every((r,j)=>r.name===names[j]&&integer(r.publishedSchools)&&r.publishedSchools>=10&&(r.eligibleSchools===null||(integer(r.eligibleSchools)&&r.eligibleSchools>=r.publishedSchools)))&&sum(y.regions.map(r=>r.publishedSchools))===y.publishedSchools))return false;
 if(sum(d.repeat)!==d.uniquePublishedSchools||sum(d.years.map(y=>y.firstPublishedSchools))!==d.uniquePublishedSchools||sum(d.repeat.map((n,i)=>n*(i+1)))!==sum(d.years.map(y=>y.publishedSchools)))return false;
 const r=d.research,researchYear=d.years.find(y=>y&&y.year===r?.year);
 if(!r||!researchYear||r.year<d.years[0].year||r.year>d.years[d.years.length-1].year||r.sourceRows!==researchYear.submissions||!text(r.method)||!Array.isArray(r.satisfaction)||r.satisfaction.length!==5||!r.satisfaction.every(integer)||sum(r.satisfaction)>r.sourceRows||!Array.isArray(r.topics)||r.topics.length!==5)return false;
 return r.topics.every(t=>text(t.title)&&text(t.interpretation)&&Array.isArray(t.comparisons)&&t.comparisons.every(c=>text(c.title)&&Array.isArray(c.groups)&&c.groups.length===2&&c.groups.every(g=>text(g.label)&&integer(g.n)&&integer(g.high)&&g.n>=30&&g.high>=10&&g.n-g.high>=10)&&sum(c.groups.map(g=>g.n))<=r.sourceRows));
}
function line(parent,label,value,bar,max){
 const item=make('div','tc-ha-row'),head=make('div','tc-ha-label');
 head.append(make('span','',label),make('strong','',value));
 item.append(head);
 if(Number.isFinite(bar)&&Number.isFinite(max)&&max>0){
  const p=make('progress','tc-ha-progress');p.max=max;p.value=bar;p.setAttribute('aria-label',label+' '+value);item.append(p);
 }
 parent.append(item);
}
function heading(parent,title,note){parent.append(make('h3','',title));if(note)parent.append(make('p','tc-note',note));}
function note(parent,s){parent.append(make('p','tc-note',s));}
function panel(parent){const e=make('div','tc-ha-card');parent.append(e);return e;}
function renderYear(p,d){
 heading(p,'해마다 이어온 목소리','지난 세 해, 선생님들께서 보내주신 응답을 모았습니다. 같은 분의 여러 응답이 포함될 수 있어요.');
 const a=panel(p),max=Math.max(...d.years.map(y=>y.submissions));
 for(const y of d.years){line(a,y.year+'년',number(y.submissions,'건'),y.submissions,max);}
 const all=sum(d.years.map(y=>y.submissions));
 note(a,'다시 확인한 응답 '+number(all,'건')+' · 이전에 공개한 응답 '+number(d.baseline.submissions,'건'));
 const b=panel(p);heading(b,'지난해보다 얼마나 달라졌을까요?');
 d.years.slice(1).forEach((y,i)=>{const prev=d.years[i].submissions;const v=prev?100*(y.submissions-prev)/prev:null;line(b,y.year+'년',v===null?'검증 후 공개':(v>0?'+':'')+percent(v));});
 const c=panel(p);heading(c,'해마다 기록을 남긴 학교','학교별 결과가 공개된 학교를 한 번씩 셌어요. 설문에 참여한 전체 학교 수와는 다를 수 있습니다.');
 const m=Math.max(...d.years.map(y=>y.publishedSchools));
 d.years.forEach(y=>line(c,y.year+'년',number(y.publishedSchools),y.publishedSchools,m));
}
function renderRegion(p,d){
 heading(p,'지역마다 이어온 이야기','2023~2025년 전국 17개 시도에서 학교별 기록이 공개된 학교 수를 연도별로 살펴봅니다.');
 // v2.02.28i #113: 회전(스크롤) 연도 고르개 대신, 가운데 정렬한 선택 버튼으로 연도를 고른다.
 const filters=make('div','tc-ha-filter'),label=make('span','tc-ha-filter-label','연도'),group=make('div','tc-ha-years');
 group.setAttribute('role','group');group.setAttribute('aria-label','연도 선택');
 // v2.02.33d(석담님 지시 #132): 연도 버튼을 오래된 해부터 2023년→2024년→2025년 순으로 보여 준다(기본 선택 2023년).
 const years=d.years.slice(),buttons=years.map(y=>{const b=make('button','',y.year+'년');b.type='button';b.dataset.year=String(y.year);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>choose(y.year));group.append(b);return b;});
 filters.append(label,group);p.append(filters);
 const c=panel(p);let selected=years[0].year;
 function choose(year){if(year===selected&&c.childElementCount)return;selected=year;buttons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.year)===year)));draw();}
 function draw(){
  c.replaceChildren();const y=d.years.find(x=>x.year===selected);if(!y)return;
  const sorted=y.regions.slice().sort((a,b)=>b.publishedSchools-a.publishedSchools||a.name.localeCompare(b.name,'ko'));
  const max=Math.max(...sorted.map(r=>r.publishedSchools));
  sorted.forEach(r=>{const rate=r.eligibleSchools===null?null:pct(r.publishedSchools,r.eligibleSchools);line(c,r.name,number(r.publishedSchools)+(rate===null?'':' · '+percent(rate)),rate===null?r.publishedSchools:rate,rate===null?max:100);});
  note(c,'함께 기록한 학교 '+number(y.publishedSchools)+' · 비율은 전체 학교 수를 확인할 수 있을 때 표시해요. 학교 수만 있는 막대는 지역 간 상대적인 크기입니다.');
 }
 choose(years[0].year);
}
function renderRepeat(p,d){
 heading(p,'함께 걸어온 학교들','한 해를 넘어 이어진 학교의 기록입니다.');
 const c=panel(p);heading(c,'세 해 동안 함께 기록한 학교 '+number(d.uniquePublishedSchools));
 d.repeat.forEach((n,i)=>line(c,(i+1)+'년의 기록',number(n)+' · '+percent(pct(n,d.uniquePublishedSchools)),n,d.uniquePublishedSchools));
 note(c,'2개년 이상 '+percent(pct(d.repeat[1]+d.repeat[2],d.uniquePublishedSchools))+' · 같은 교사의 반복 참여 여부는 확인하지 않습니다.');
 const a=panel(p);heading(a,'처음 기록을 만난 학교','2023~2025년에 처음 공개된 학교 기록입니다. 처음 설문에 참여한 해와는 다를 수 있어요.');
 const max=Math.max(...d.years.map(y=>y.firstPublishedSchools));
 d.years.forEach(y=>line(a,y.year+'년',number(y.firstPublishedSchools),y.firstPublishedSchools,max));
}
function renderResearchLegacy(p,d){
 if(!p)return;
 const legacy=make('details','tc-rs-legacy'),summary=make('summary','','2025년 핵심 분석 더 보기'),body=make('div','tc-rs-legacy-body');
 summary.append(make('span','tc-rs-legacy-description','2025년 설문 응답 '+number(d.research.sourceRows,'건')+' · 학교만족도와 교직문화'));
 if(!window.BeaguResearchStories?.mount)legacy.open=true;
 legacy.append(summary,body);p.append(legacy);p=body;
 const r=d.research;heading(p,'2025년 교직문화 핵심 분석','2025년 설문 응답 '+number(r.sourceRows,'건')+' · '+r.method);
 const total=sum(r.satisfaction),high=r.satisfaction[0]+r.satisfaction[1];
 r.topics.forEach((t,i)=>{
  const c=panel(p);heading(c,(i+1)+'. '+t.title);
  t.comparisons.forEach(x=>{
   c.append(make('h4','',x.title));
   x.groups.forEach(g=>line(c,g.label,percent(pct(g.high,g.n))+' · '+fmt(g.high)+'/'+fmt(g.n)+'건',g.high/g.n*100,100));
   const a=pct(x.groups[0].high,x.groups[0].n),b=pct(x.groups[1].high,x.groups[1].n);
   note(c,'긍정 응답 비율 차이 '+(a-b).toFixed(1)+'%p');
  });
  if(i===4){
   c.append(make('h4','','학교만족도(Q17) 분포'));
   r.satisfaction.forEach((n,j)=>line(c,(5-j)+'점',number(n,'건')+' · '+percent(pct(n,total)),n,total));
   note(c,'긍정 응답(4~5점) '+number(high,'건')+' / 전체 유효 응답 '+number(total,'건')+' · '+percent(pct(high,total)));
  }
  note(c,t.interpretation);
 });
 note(p,'자발적으로 참여한 교사의 응답을 분석한 결과로, 전체 교사의 의견을 대표하지는 않습니다. 문항별 유효 응답 수는 다르며, 자유입력과 미응답은 분석에서 제외했습니다.');
}
const views=[['연도별',renderYear],['지역별',renderRegion],['연속 참여',renderRepeat]];
// Optional, separately verified public aggregate embedded in survey.html. Historical JSON stays unchanged.
// Never fetch the deferred live detail or use a school roster as a denominator.
const {regionNames,storyLabels,loadRegionalStories}=window.BeaguRegionalStories;
function validCurrentParticipation(p){
 if(!p||p.schema!==1||p.year!==2026||p.scope!=='public_valid_school_participation_v1'||typeof p.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(p.asOf)||!Number.isFinite(Date.parse(p.asOf))||!Array.isArray(p.regions)||p.regions.length!==17)return false;
 return Object.keys(p).sort().join(',')==='asOf,regions,schema,scope,year'&&p.regions.every((r,i)=>r&&Object.keys(r).sort().join(',')==='eligible,region,schools'&&r.region===regionNames[i]&&integer(r.schools)&&integer(r.eligible)&&r.eligible>0&&r.schools<=r.eligible);
}
// v2.02.28c — 웹 자체설문 완주(무결성 normal) 추가 집계(백로그 37). v2.02.37c: 6단계 분할.
// 서버 공개 뷰 public.beagu_survey_participation_additions_v1 (없거나 실패하면 기존 정적 기준 그대로).
const PARTICIPATION_ADDITIONS_URL=(typeof SUPABASE_URL==='string'&&SUPABASE_URL?SUPABASE_URL:'https://snvzwrexuqavnfvzgxqj.supabase.co')+'/rest/v1/beagu_survey_participation_additions_v1?select=scope,sido,responses_added,schools_added,updated_at';
let mapAdditions=null;
function validParticipationAdditions(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>18)return null;
 let national=null;const bySido={};let sidoResponses=0,sidoSchools=0;
 for(const r of rows){
  if(!r||typeof r!=='object'||Array.isArray(r))return null;
  const keys=Object.keys(r).sort().join(',');
  if(keys!=='responses_added,schools_added,scope,sido'&&keys!=='responses_added,schools_added,scope,sido,updated_at')return null;
  const scope=r.scope,sido=r.sido,responses=r.responses_added,schools=r.schools_added;
  if(!integer(responses)||!integer(schools)||responses>100000||schools>responses)return null;
  if(scope==='national'){
   if(sido!==''||national)return null;
   national={responses,schools,updatedAt:typeof r.updated_at==='string'&&Number.isFinite(Date.parse(r.updated_at))?r.updated_at:''};
  }else if(scope==='sido'){
   if(!regionNames.includes(sido)||bySido[sido])return null;
   bySido[sido]={responses,schools};sidoResponses+=responses;sidoSchools+=schools;
  }else return null;
 }
 if(!national||national.responses!==sidoResponses||national.schools!==sidoSchools)return null;
 return {national,bySido};
}
function withParticipationAdditions(p,add){
 if(!validCurrentParticipation(p)||!add)return p;
 return {...p,regions:p.regions.map(r=>{const extra=add.bySido[r.region]?.schools||0;return {...r,schools:r.schools+Math.min(extra,Math.max(0,r.eligible-r.schools))};})};
}
async function loadParticipationAdditions(){
 try{
  if(typeof fetch!=='function')return null;
  const key=typeof SUPABASE_PUBLISHABLE_KEY==='string'?SUPABASE_PUBLISHABLE_KEY:'';
  if(!key)return null;
  const ctrl=typeof AbortController==='function'?new AbortController():null;
  const timer=ctrl?setTimeout(()=>ctrl.abort(),3500):null;
  const headers={apikey:key,Accept:'application/json'};
  try{
   const res=await fetch(PARTICIPATION_ADDITIONS_URL,ctrl?{signal:ctrl.signal,credentials:'omit',cache:'no-store',headers}:{credentials:'omit',cache:'no-store',headers});
   if(!res||!res.ok)return null;
   return validParticipationAdditions(await res.json());
  }finally{if(timer)clearTimeout(timer);}
 }catch(_){return null;}
}
function participationAdditionsNote(){
 const n=mapAdditions?.national;
 if(!n||(n.responses<=0&&n.schools<=0))return '';
 return ' 웹 자체설문을 완주한 응답 '+fmt(n.responses)+'건(새 학교 '+fmt(n.schools)+'곳)이 함께 더해졌어요.';
}
function renderCurrentParticipation(p){
 const host=document.getElementById('tc-region-map'),status=document.getElementById('tc-region-map-status');if(!host||!status)return;
 host.replaceChildren();
 if(!validCurrentParticipation(p)){status.textContent='아직 확인된 지역별 참여 기록이 없어요.';return;}
 // v2.02.28: 2026 참여 지도는 기준일 스냅샷이며, 학교별 기록이 공개된 학교를 분모로 쓴다.
 // 핵심 제목·숫자 옆에 기준일과 「공개 학교 기준」을 짧게 붙여 지금 수치로 오인하지 않게 한다.
 const kstFormat=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
 const asOfText=kstFormat.format(new Date(p.asOf)),basisText='기준일 '+asOfText+' · 공개 학교 기준';
 const headingBasis=document.getElementById('tc-region-map-basis');if(headingBasis)headingBasis.textContent=basisText;
 const shapes=JSON.parse(document.getElementById('tc-region-shapes')?.textContent||'[]');
 if(!Array.isArray(shapes)||shapes.length!==17||new Set(shapes.map(s=>s.region)).size!==17||shapes.some(s=>!p.regions.some(r=>r.region===s.region)||typeof s.d!=='string'||!/^M[0-9,LMZ]+$/.test(s.d)))throw Error('map geometry');
 const colors=['#e4edfc','#c2d6fa','#90b5f0','#5c88dc','#3458c8','#23429e'];
 const shade=rate=>colors[Math.min(5,Math.floor(rate/5))];
 const ns='http://www.w3.org/2000/svg';
 const svg=(tag,attrs)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;};
 const layout=make('div','tc-map-layout'),stage=make('div','tc-map-stage'),side=make('div','tc-map-side');
 const map=svg('svg',{viewBox:'0 0 540 580',class:'tc-map-svg',role:'group','aria-label':'대한민국 17개 시도 참여 지도 · '+basisText});
 const registered=sum(p.regions.map(r=>r.schools)),eligible=sum(p.regions.map(r=>r.eligible));
 const overview=make('div','tc-map-card'),nationalRate=pct(registered,eligible);
 const meter=rate=>{const track=make('div','tc-map-meter'),bar=make('progress','tc-map-bar'),goal=make('span','tc-map-goal');bar.max=100;bar.value=rate;bar.setAttribute('aria-label','실제 비율 '+percent(rate));goal.setAttribute('aria-hidden','true');track.append(bar,goal);return track;};
 overview.append(make('div','tc-map-card-title','올해 함께 기록한 학교'),make('div','tc-map-basis',basisText),make('div','tc-map-number',percent(nationalRate)),make('div','tc-map-small',fmt(registered)+' / '+fmt(eligible)+'개교'),meter(nationalRate),make('div','tc-map-small','점선: 목표 30%'));
 const detail=make('div','tc-map-card'),select=make('select',''),detailText=make('div','tc-map-detail'),paths=new Map();
 detail.id='tc-region-stories';
 let selectedRegion='',storiesData=null,storiesState='loading';
 select.setAttribute('aria-label','살펴볼 지역');const all=make('option','','전국 살펴보기');all.value='';select.append(all);
 for(const r of p.regions){const option=make('option','',r.region);option.value=r.region;select.append(option);}
 detailText.setAttribute('aria-live','polite');
 function appendStories(region){
  const block=make('section','tc-story-block');block.setAttribute('aria-label',region+' 학교·교원과 교직문화 특징');
  block.append(make('h3','tc-story-heading','기록에서 발견한 '+region+'의 모습'));
  const regional=storiesData?.regions.find(r=>r.region===region),profiles=regional?.profileStories||[],stories=regional?.stories||[],shared=['[배구지수] 기록에서 발견한 '+region+'의 모습'];
  const date=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium'}).format(new Date(value));
  function appendGroup(items,group,title,footnote){
   if(!items.length)return;
   const section=make('section','tc-story-group'),list=make('ul','tc-story-list'),sources=make('details','tc-story-sources'),sourceBody=make('div','tc-story-sources-body');section.dataset.storyGroup=group;section.setAttribute('aria-label',title);
   sources.append(make('summary','','근거와 자료 안내'));
   section.append(make('p','tc-story-group-heading',title));shared.push('['+title+']');
   for(const [index,story] of items.entries()){
    const item=make('li','tc-story-item'),tag=make('span','tc-story-tag',storyLabels[story.kind]);tag.dataset.kind=story.kind;
    item.append(tag,make('h4','tc-story-title',story.title),make('p','tc-story-text',story.text));
    list.append(item);
    const source=make('div','tc-story-source');source.append(make('p','tc-story-source-title',story.title),make('p','tc-story-evidence',story.evidence));sourceBody.append(source);
    shared.push((index+1)+'. '+story.title+'\n'+storyLabels[story.kind]+'\n'+story.text+'\n'+story.evidence+'\n자료 연도: '+story.years.map(y=>y+'년').join(', '));
   }
   sourceBody.append(make('p','tc-story-note',footnote));sources.append(sourceBody);section.append(list,sources);block.append(section);shared.push(footnote);
  }
  if(!profiles.length&&!stories.length){
   block.append(make('p','tc-story-note',storiesState==='loading'?'지역의 기록을 살펴보고 있어요.':storiesState==='error'?'지역 이야기를 잠시 불러오지 못했어요.':region+'의 특징은 비교할 수 있는 기록이 더 모이면 전해 드릴게요.'));
  }
  if(storiesData){
   appendGroup(profiles,'profile','학교와 선생님들의 모습',storiesData.profileNote+' 학교·교원 특징 집계일 '+date(storiesData.profileAsOf));
   appendGroup(stories,'culture','교직문화에서 살펴본 특징',(storiesData.note?storiesData.note+' ':'')+'교직문화 특징 집계일 '+date(storiesData.asOf));
  }
  if(regional?.note){block.append(make('p','tc-story-note',regional.note));shared.push(regional.note);}
  if(profiles.length||stories.length){
   const actions=make('div','tc-story-actions'),copy=make('button','tc-story-action','내용 복사'),lounge=make('a','tc-story-action','인디스쿨 라운지'),feedback=make('p','tc-story-note tc-story-copy-status'),manual=make('textarea','tc-story-copy-manual');
   copy.type='button';lounge.href='https://indischool.com/tweets/channels/lounge';lounge.target='_blank';lounge.rel='noopener noreferrer';lounge.setAttribute('aria-label','인디스쿨 라운지 (새 탭)');
   feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');manual.readOnly=true;manual.rows=6;manual.hidden=true;manual.setAttribute('aria-label',region+' 특징 수동 복사용 텍스트');
   const value=shared.concat('출처: 배구지수\nhttps://baeguindex.com/survey.html#tc-region-map-title').join('\n\n');
   copy.addEventListener('click',async()=>{
    copy.disabled=true;
    try{
     if(!navigator.clipboard?.writeText)throw Error('clipboard');
     await navigator.clipboard.writeText(value);
     if(selectedRegion!==region||!block.isConnected)return;
     manual.hidden=true;feedback.textContent='내용을 복사했어요.';
    }catch{
     if(selectedRegion!==region||!block.isConnected)return;
     manual.value=value;manual.hidden=false;manual.focus();manual.select();feedback.textContent='자동 복사를 사용할 수 없어요. 선택된 내용을 직접 복사해 주세요.';
    }finally{copy.disabled=false;}
   });
   actions.append(copy,lounge);block.append(feedback,manual,actions);
  }
  detailText.append(block);
 }
 function choose(region){
  const r=p.regions.find(x=>x.region===region);selectedRegion=r?r.region:'';select.value=selectedRegion;
  window.dispatchEvent(new CustomEvent('beagu:survey-region',{detail:{region:selectedRegion}}));
  paths.forEach((path,key)=>path.setAttribute('aria-pressed',String(key===region)));
  detailText.replaceChildren();
  if(!r){detailText.append(make('div','tc-map-small','지도를 누르거나 위에서 지역을 골라 보세요.'));return;}
  const rate=pct(r.schools,r.eligible);
  detailText.append(make('div','tc-map-card-title',r.region+'의 이야기'),make('div','tc-map-number',percent(rate)),make('div','tc-map-small',fmt(r.schools)+'개 학교가 함께했어요 · 전체 '+fmt(r.eligible)+'개교'),meter(rate),make('div','tc-map-small','점선: 목표 30%'));
  appendStories(r.region);
 }
 select.addEventListener('change',()=>choose(select.value));detail.append(make('div','tc-map-card-title','우리 지역은 어떨까요?'),select,detailText);
 for(const shape of shapes){const r=p.regions.find(x=>x.region===shape.region),rate=pct(r.schools,r.eligible);const path=svg('path',{d:shape.d,fill:shade(rate),'fill-rule':'evenodd',class:'tc-map-shape',tabindex:0,role:'button','aria-label':r.region+' '+percent(rate),'aria-pressed':'false','data-region':r.region});const title=svg('title',{});title.textContent=r.region+' '+percent(rate)+' · '+fmt(r.schools)+'개교';path.append(title);path.addEventListener('click',()=>choose(r.region));path.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(r.region);}});paths.set(r.region,path);map.append(path);}
 const labels={'경기':[220,155],'강원':[308,105],'충북':[285,181],'충남':[189,230],'전북':[222,315],'전남':[215,390],'경북':[360,223],'경남':[307,345],'제주':[165,545]};
 for(const [name,[x,y]] of Object.entries(labels)){const label=svg('text',{x,y,'text-anchor':'middle',class:'tc-map-label','aria-hidden':'true'});label.textContent=name;map.append(label);}
 const legend=make('div','tc-map-legend');legend.append(make('span','','0%'));colors.forEach((color,i)=>{const swatch=make('span','tc-map-swatch');swatch.style.backgroundColor=color;swatch.title=i===5?'25% 이상':(i*5)+'~'+((i+1)*5)+'% 미만';legend.append(swatch);});legend.append(make('span','','25% 이상'));
 stage.append(map,legend);side.append(detail,overview);layout.append(stage,side);host.append(layout);
 const requestedRegion=new URLSearchParams(window.location.search).get('region')||'';
 choose(requestedRegion);
 if(requestedRegion&&selectedRegion===requestedRegion&&window.location.hash==='#tc-region-stories')detail.scrollIntoView?.({block:'start'});
 void loadRegionalStories().then(d=>{storiesData=d;storiesState='ready';if(selectedRegion)choose(selectedRegion);}).catch(()=>{storiesState='error';if(selectedRegion)choose(selectedRegion);});
 // v2.02.46: 긴 기준·출처 문단은 접힌 토글(.tc-fold)로 — 한 줄 요약만 보이고 펼치면 원문 그대로.
 status.replaceChildren();
 const statusFold=make('details','tc-fold tc-map-status-fold');statusFold.id='tc-map-status-fold';
 statusFold.append(make('summary','','지도 기준·출처 보기'));
 const statusBody=make('div','tc-fold-body');
 statusBody.append(make('p','','2026년 기록이 공개된(공개 유효) 학교를 운영 명부 '+fmt(eligible)+'곳 기준으로 본 비율입니다. '+asOfText+' 확인 · 설문 전체 응답 건수와는 다릅니다.'+participationAdditionsNote()));
 statusBody.append(make('p','','지역 이야기의 유효 학교 수는 2026-12-07 기준으로 지도와 시점이 달라요. 지도: 국가공간정보포털(2023.7), KnellBalm/kr-admin-geojson 가공 · 작은 섬은 간략화.'));
 statusFold.append(statusBody);status.append(statusFold);
}
const researchSection=document.getElementById('tc-research-section');
const researchBody=document.getElementById('tc-research-content');
let researchReaderMounted=false;
function ensureResearchReader(){
 // v2.02.45: mount the public research reader immediately — never behind IntersectionObserver or the history snapshot.
 if(researchReaderMounted||!researchBody)return;
 researchReaderMounted=true;
 if(window.BeaguResearchStories?.mount)window.BeaguResearchStories.mount(researchBody);
}
async function start(){
 const researchNote=message=>{if(researchBody)researchBody.append(make('p','tc-note',message));};
 if(researchSection)researchSection.hidden=false;
 ensureResearchReader();
 let d=null;
 try{
  const response=await fetch('data/history-participation-v12802.json?v=1290709r2',{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('snapshot');
  const snapshot=await response.json();if(!valid(snapshot))throw Error('invalid snapshot');d=snapshot;
 }catch(_){d=null;}
 if(!d){
  root.hidden=true;
  if(fallback){fallback.hidden=false;fallback.textContent='지난 기록을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.';}
  researchNote('지난 연도 기록을 불러오지 못해 2025년 핵심 분석은 지금 볼 수 없어요. 위의 연구 이야기는 계속 볼 수 있습니다.');
  return;
 }
  const nav=make('div','tc-ha-tabs');nav.setAttribute('role','group');nav.setAttribute('aria-label','과거 조사 통계 구분');
  const body=make('div','tc-ha-body');body.id='tc-ha-content';
  const buttons=views.map(([label],i)=>{const b=make('button','',label);b.type='button';b.setAttribute('aria-controls',body.id);b.addEventListener('click',()=>draw(i));nav.append(b);return b;});
  function draw(i){buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));body.dataset.view=['year','region','repeat'][i];body.replaceChildren();views[i][1](body,d);}
  root.replaceChildren(nav,body,make('p','tc-note','기록 확인일 '+d.asOf+' · 해마다 질문과 계산 방식이 달라 종합지수는 해마다 직접 비교하지 않아요.'));
  draw(0);root.hidden=false;if(fallback)fallback.hidden=true;
 renderResearchLegacy(researchBody,d);
}
const mapBase=(()=>{try{return JSON.parse(document.getElementById('tc-region-map-data')?.textContent||'null');}catch(_){return null;}})();
function drawMap(){try{renderCurrentParticipation(withParticipationAdditions(mapBase,mapAdditions));}catch(_){renderCurrentParticipation(null);}}
drawMap();
ensureResearchReader();
void loadParticipationAdditions().then(add=>{if(!add)return;mapAdditions=add;drawMap();});
void start();
})();
