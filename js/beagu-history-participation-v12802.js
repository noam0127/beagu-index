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
 if(!d||d.schema!==1||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)||d.baseline?.submissions!==18797||d.baseline?.schools!==4177||!text(d.submissionScope)||!text(d.schoolScope))return false;
 if(!Array.isArray(d.years)||d.years.length!==3||!Array.isArray(d.repeat)||d.repeat.length!==3||!d.repeat.every(integer)||!integer(d.uniquePublishedSchools))return false;
 const names=['강원','경기','경남','경북','광주','대구','대전','부산','서울','세종','울산','인천','전남','전북','제주','충남','충북'];
 if(!d.years.every((y,i)=>y.year===2023+i&&integer(y.submissions)&&integer(y.publishedSchools)&&integer(y.firstPublishedSchools)&&y.firstPublishedSchools<=y.publishedSchools&&Array.isArray(y.regions)&&y.regions.length===17&&y.regions.every((r,j)=>r.name===names[j]&&integer(r.publishedSchools)&&r.publishedSchools>=10&&(r.eligibleSchools===null||(integer(r.eligibleSchools)&&r.eligibleSchools>=r.publishedSchools)))&&sum(y.regions.map(r=>r.publishedSchools))===y.publishedSchools))return false;
 if(sum(d.repeat)!==d.uniquePublishedSchools||sum(d.years.map(y=>y.firstPublishedSchools))!==d.uniquePublishedSchools||sum(d.repeat.map((n,i)=>n*(i+1)))!==sum(d.years.map(y=>y.publishedSchools)))return false;
 const r=d.research;
 if(!r||r.year!==2025||r.sourceRows!==d.years[2].submissions||!text(r.method)||!Array.isArray(r.satisfaction)||r.satisfaction.length!==5||!r.satisfaction.every(integer)||sum(r.satisfaction)>r.sourceRows||!Array.isArray(r.topics)||r.topics.length!==5)return false;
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
 heading(p,'연도별 참여 기록',d.submissionScope);
 const a=panel(p),max=Math.max(...d.years.map(y=>y.submissions));
 for(const y of d.years){line(a,y.year+'년',number(y.submissions,'건'),y.submissions,max);}
 const all=sum(d.years.map(y=>y.submissions));
 note(a,'원장 재집계 합계 '+number(all,'건')+' · 기존 공개 합계 '+number(d.baseline.submissions,'건'));
 const b=panel(p);heading(b,'전년 대비 제출 건수');
 d.years.slice(1).forEach((y,i)=>{const prev=d.years[i].submissions;const v=prev?100*(y.submissions-prev)/prev:null;line(b,y.year+'년',v===null?'검증 후 공개':(v>0?'+':'')+percent(v));});
 const c=panel(p);heading(c,'연도별 공개 결과 보유 학교',d.schoolScope);
 const m=Math.max(...d.years.map(y=>y.publishedSchools));
 d.years.forEach(y=>line(c,y.year+'년',number(y.publishedSchools),y.publishedSchools,m));
}
function renderRegion(p,d){
 heading(p,'전국 17개 시도','공개 결과가 있는 학교 수와 해당 연도 전체 초등학교 수를 비교합니다.');
 const filters=make('div','tc-ha-filter'),label=make('label','','연도'),select=make('select','');select.id='tc-ha-year';label.htmlFor=select.id;
 d.years.slice().reverse().forEach(y=>{const opt=make('option','',y.year+'년');opt.value=String(y.year);select.append(opt);});
 const orderLabel=make('label','','정렬'),order=make('select','');order.id='tc-ha-sort';orderLabel.htmlFor=order.id;
 [['rate','보유율순'],['count','학교 수순']].forEach(([v,t])=>{const o=make('option','',t);o.value=v;order.append(o);});
 filters.append(label,select,orderLabel,order);p.append(filters);
 const c=panel(p);
 const sourceLinks={2023:['2023 교육통계연보 인용 통계표','https://www.kmcc.go.kr/download.do?fileSeq=60893'],2024:['2024 교육통계 개황 재게시 표','https://100yearmap.com/elementary-students-by-area'],2025:['2025 교육통계 학급규모별 학교 수 재집계','https://hateduk.tistory.com/520132']};
 function draw(){
  c.replaceChildren();const y=d.years.find(x=>String(x.year)===select.value);if(!y)return;
  const complete=y.regions.every(r=>Number.isSafeInteger(r.eligibleSchools)&&r.eligibleSchools>0);
  order.options[0].disabled=!complete;if(!complete)order.value='count';
  const rate=r=>pct(r.publishedSchools,r.eligibleSchools);
  const sorted=y.regions.slice().sort((a,b)=>(order.value==='rate'?rate(b)-rate(a):b.publishedSchools-a.publishedSchools)||a.name.localeCompare(b.name,'ko'));
  const max=Math.max(...sorted.map(r=>r.publishedSchools));
  sorted.forEach(r=>{const v=rate(r);line(c,r.name,number(r.publishedSchools)+(v===null?' · 분모 미확정':' / '+number(r.eligibleSchools)+' · '+percent(v)),order.value==='rate'?v:r.publishedSchools,order.value==='rate'?100:max);});
  const total=complete?sum(y.regions.map(r=>r.eligibleSchools)):null;
  note(c,'전국 '+number(y.publishedSchools)+(total?' / '+number(total)+' · '+percent(pct(y.publishedSchools,total)):''));
  note(c,order.value==='rate'?'막대 기준: 0~100% 공개 기록 보유율(참고).':'막대 기준: 최다 공개 학교 수 대비 비율.');
  note(c,'분자: 공개 결과 보유 학교(학교코드 중복 제거). 분모: 교육기본통계 초등학교 본교 수(분교 제외). 전체 설문 참여율이 아니며 분교 등 집계 범위 차이가 있을 수 있습니다.');
  const source=sourceLinks[y.year];if(source){const a=make('a','tc-note',source[0]);a.href=source[1];a.target='_blank';a.rel='noopener noreferrer';c.append(a);}
 }
 select.addEventListener('change',draw);order.addEventListener('change',draw);draw();
}
function renderRepeat(p,d){
 heading(p,'함께 걸어온 학교들',d.schoolScope);
 const c=panel(p);heading(c,'3개년 중복 제거 공개 결과 보유 학교 '+number(d.uniquePublishedSchools));
 d.repeat.forEach((n,i)=>line(c,(i+1)+'개년 자료 보유',number(n)+' · '+percent(pct(n,d.uniquePublishedSchools)),n,d.uniquePublishedSchools));
 note(c,'2개년 이상 '+percent(pct(d.repeat[1]+d.repeat[2],d.uniquePublishedSchools))+' · 같은 교사의 반복 참여 여부는 확인하지 않습니다.');
 const a=panel(p);heading(a,'연도별 최초 공개 결과 확인 학교','2023~2025 자료 범위에서 처음 확인된 학교입니다. 최초 설문 참여 시점과 다를 수 있습니다.');
 const max=Math.max(...d.years.map(y=>y.firstPublishedSchools));
 d.years.forEach(y=>line(a,y.year+'년',number(y.firstPublishedSchools),y.firstPublishedSchools,max));
}
function renderResearch(p,d){
 const r=d.research;heading(p,'2025년 교직문화 핵심 분석','원장 제출 '+number(r.sourceRows,'건')+' · '+r.method);
 const total=sum(r.satisfaction),high=r.satisfaction[0]+r.satisfaction[1];
 r.topics.forEach((t,i)=>{
  const c=panel(p);heading(c,(i+1)+'. '+t.title);
  t.comparisons.forEach(x=>{
   c.append(make('h4','',x.title));
   x.groups.forEach(g=>line(c,g.label,percent(pct(g.high,g.n))+' · '+fmt(g.high)+'/'+fmt(g.n)+'건',g.high/g.n*100,100));
   const a=pct(x.groups[0].high,x.groups[0].n),b=pct(x.groups[1].high,x.groups[1].n);
   note(c,'4~5점 만족 응답 비율 차이 '+(a-b).toFixed(1)+'%p');
  });
  if(i===4){
   c.append(make('h4','','학교만족도(Q17) 분포'));
   r.satisfaction.forEach((n,j)=>line(c,(5-j)+'점',number(n,'건')+' · '+percent(pct(n,total)),n,total));
   note(c,'4~5점 만족 응답 '+number(high,'건')+' / 유효 '+number(total,'건')+' · '+percent(pct(high,total)));
  }
  note(c,t.interpretation);
 });
 note(p,'자발적 인식조사이며 전체 교사를 대표하지 않습니다. 문항별 표본이 다르고, 자유입력·미응답은 제외했습니다.');
}
const views=[['연도별',renderYear],['지역별',renderRegion],['연속 참여',renderRepeat],['핵심 연구',renderResearch]];
async function start(){
 try{
  const response=await fetch('data/history-participation-v12802.json?v=12808',{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('snapshot');
  const d=await response.json();if(!valid(d))throw Error('invalid snapshot');
  const nav=make('div','tc-ha-tabs');nav.setAttribute('role','group');nav.setAttribute('aria-label','과거 조사 통계 구분');
  const body=make('div','tc-ha-body');body.id='tc-ha-content';
  const buttons=views.map(([label],i)=>{const b=make('button','',label);b.type='button';b.setAttribute('aria-controls',body.id);b.addEventListener('click',()=>draw(i));nav.append(b);return b;});
  function draw(i){buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));body.replaceChildren();views[i][1](body,d);}
  root.replaceChildren(nav,body,make('p','tc-note','집계 확인일 '+d.asOf+' · 과거 조사 문항 및 산식이 달라 종합지수 연도별 증감은 비교하지 않습니다.'));
  draw(0);root.hidden=false;if(fallback)fallback.hidden=true;
 }catch(_){root.hidden=true;if(fallback)fallback.hidden=false;}
}
void start();
})();
