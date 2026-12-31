/* DEV-0775: presentation of existing approved year records only.
 * No network, storage, inferred domain scores, response counts or access grants. */
(function(root){
'use strict';
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const states=new Set(['미참여','조사 기록 있음 · 지수 없음','자료 없음','미공개','조회 실패','확인 중','참여 미확인']);
const DOMAIN_GROUP='2025년 조사 영역별 점수 · 응답 표본 참고';
// 2027-01-01 3기준·8분야 표시 명칭 통일(#2415·#2416). DB 키(D01~D08·D26R4_01~08)와
// 산식·방향은 그대로이고, 구명칭은 데이터 매칭·검색 동의어로만 남긴다.
const DOMAIN_KEYS=Object.freeze(['D01','D02','D03','D04','D05','D06','D07','D08']);
const DOMAIN_OLD_LABELS=Object.freeze(['교직관행','교직원 문화','복무관행','업무부하','조직운영','체험학습 관행','학교환경','학생·학부모 문화']);
const DOMAIN_LABELS=Object.freeze(['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응']);
const DOMAIN_SYNONYMS=Object.freeze([
 Object.freeze(['교직 관행']),Object.freeze(['교직원문화']),Object.freeze(['복무 관행']),Object.freeze(['업무 부하']),
 Object.freeze(['조직 운영']),Object.freeze(['체험학습관행','체험 학습 관행','현장체험학습 관행','현장 체험학습 관행','현장체험학습관행']),Object.freeze(['학교 환경']),
 Object.freeze(['학생·학부모문화','학생 학부모 문화','학생학부모 문화'])
]);
const CRITERIA_KEYS=Object.freeze(['T','J','P']);
const CRITERIA_OLD_LABELS=Object.freeze(['시간','존엄','설명 가능한 규칙과 절차']);
const CRITERIA_LABELS=Object.freeze(['시간의 보장','존엄과 자율성','공정하고 투명한 운영']);
const CRITERIA_SYNONYMS=Object.freeze([Object.freeze(['시간 보장']),Object.freeze(['존엄성']),Object.freeze(['설명가능한 규칙과 절차','설명 가능한 규칙','설명가능한 규칙'])]);
const compactLabel=v=>String(v??'').normalize('NFKC').replace(/[·ㆍ•]/g,'·').replace(/\s+/g,'').toLowerCase();
const DOMAIN_LOOKUP=(()=>{
 const map=new Map();
 DOMAIN_LABELS.forEach((label,i)=>{
  map.set(compactLabel(label),i);map.set(compactLabel(DOMAIN_OLD_LABELS[i]),i);
  map.set(compactLabel(DOMAIN_KEYS[i]),i);map.set('d26r4_0'+(i+1),i);
  for(const alias of DOMAIN_SYNONYMS[i])map.set(compactLabel(alias),i);
 });
 return map;
})();
const CRITERIA_LOOKUP=(()=>{
 const map=new Map();
 CRITERIA_LABELS.forEach((label,i)=>{
  map.set(compactLabel(label),i);map.set(compactLabel(CRITERIA_OLD_LABELS[i]),i);
  map.set(CRITERIA_KEYS[i].toLowerCase(),i);
  for(const alias of CRITERIA_SYNONYMS[i])map.set(compactLabel(alias),i);
 });
 return map;
})();
function domainIndex(label){const i=DOMAIN_LOOKUP.get(compactLabel(label));return i===undefined?-1:i;}
function criteriaIndex(label){const i=CRITERIA_LOOKUP.get(compactLabel(label));return i===undefined?-1:i;}
function domainDisplayLabel(label){const i=domainIndex(label);return i<0?String(label??''):DOMAIN_LABELS[i];}
function criteriaLabel(label){const i=criteriaIndex(label);return i<0?'':CRITERIA_LABELS[i];}
function domainAliases(label){const i=domainIndex(label);return i<0?[]:[DOMAIN_OLD_LABELS[i],...DOMAIN_SYNONYMS[i],DOMAIN_LABELS[i],DOMAIN_KEYS[i]];}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function allowed(context,minimum){
 return (context?.tier===1||context?.tier===2)&&context.tier>=minimum&&
  (context.authLevel===1||context.authLevel===2)&&context.authLevel>=context.tier&&
  context.sessionMatches===true&&context.hidden===false&&context.demo===false&&
  context.pendingSchool===false&&context.authProblem===false;
}
function historyModel(entries){
 if(!Array.isArray(entries)||entries.length<2||entries.length>12)return null;
 const years=entries.map(e=>e?.year);
 if(years.some((y,i)=>!Number.isInteger(y)||y<2023||y>2100||(i>0&&y<=years[i-1])))return null;
 const records=entries.map(e=>({year:e.year,value:valid(e.value)&&e.status==='value'?e.value:null,
  status:valid(e.value)&&e.status==='value'?'value':states.has(e.status)?e.status:'자료 없음'}));
 const points=records.filter(r=>r.value!==null),segments=[];
 for(let i=1;i<records.length;i++){
  const a=records[i-1],b=records[i];
  if(b.year===a.year+1&&a.value!==null&&b.value!==null)segments.push([a.year,b.year]);
 }
 const first=points[0],last=points.at(-1),prior=records.at(-2),current=records.at(-1);
 const diff=(a,b)=>{const n=Number((a-b).toFixed(1));return n===0?0:n};
 return {records,segments,firstChange:points.length>=2?{from:first.year,to:last.year,value:diff(last.value,first.value)}:null,
  previousChange:current.value!==null&&prior.value!==null&&current.year===prior.year+1?{from:prior.year,to:current.year,value:diff(current.value,prior.value)}:null};
}
function historyMarkup(entries,{regionAnnual=false}={}){
 const model=historyModel(entries);if(!model)return '';
 const {records}=model,slot=64,span=32+records.length*slot,y=value=>122-value;
 const desc=records.map(r=>r.year+'년 '+(r.value===null?r.status:r.value.toFixed(1)+'백분위')).join('; ');
 let svg='<svg viewBox="0 0 '+span+' 150" role="img" aria-label="'+esc(desc)+'"><title>연도별 상대 백분위</title>';
 for(const tick of [0,50,100])svg+='<line x1="29" x2="'+(span-2)+'" y1="'+y(tick)+'" y2="'+y(tick)+'" stroke="#cddbec" stroke-dasharray="3 4"/><text x="24" y="'+(y(tick)+4)+'" text-anchor="end" font-size="12" fill="#234361">'+tick+'</text>';
 records.forEach((r,i)=>{
  const x=32+(i+.5)*slot;
  svg+='<g data-plot-year="'+r.year+'" text-anchor="middle" fill="#152f54" font-weight="700">';
  if(r.value!==null){
   // A verified zero has only a baseline marker. A missing value has neither a bar nor a marker.
   svg+=r.value===0
    ? '<line data-year-value="'+r.year+'" x1="'+(x-16)+'" x2="'+(x+16)+'" y1="122" y2="122" stroke="#3155c7" stroke-width="2"/>'
    : '<rect data-year-value="'+r.year+'" x="'+(x-16)+'" y="'+y(r.value)+'" width="32" height="'+r.value+'" rx="3" fill="#3155c7"/>';
   svg+='<text x="'+x+'" y="'+(y(r.value)-7)+'" font-size="14">'+r.value.toFixed(1)+'%</text>';
  }else{
   const label=r.status==='조사 기록 있음 · 지수 없음'?'지수 없음':r.status;
   svg+='<text x="'+x+'" y="77" font-size="12">'+esc(label)+'</text>';
  }
  svg+='<text x="'+x+'" y="144" font-size="13">'+r.year+'</text></g>';
 });
 svg+='</svg>';
 // The regional series is a mean of eligible schools in each year. It
 // does not describe a matched sample and must never use school deltas.
 if(regionAnnual){
  const label='연도별 배구지수 백분위 평균';
  const counts=records.map((r,i)=>{
   const n=entries[i]?.n;
   const note=r.value!==null&&Number.isInteger(n)&&n>=5?n.toLocaleString('ko-KR')+'개교':r.status;
   return '<div><dt>'+r.year+'년</dt><dd>'+esc(note)+'</dd></div>';
  }).join('');
  return '<section class="beagu-card-history-chart" aria-label="'+label+'"><h4>'+label+'</h4>'+svg+
   '<dl class="region-annual-counts" aria-label="연도별 집계 학교 수">'+counts+'</dl></section>';
 }
 const change=(title,c)=>'<div><dt>'+title+'</dt><dd>'+(c?(c.value>0?'+':'')+c.value.toFixed(1)+'%p<small>'+c.from+' → '+c.to+'년</small>':'비교 자료 없음')+'</dd></div>';
 return '<section class="beagu-card-history-chart" aria-label="역대 배구지수"><h4>배구지수 백분위</h4>'+svg+
  '<dl class="beagu-chart-changes">'+change('최초 유효 조사 대비',model.firstChange)+change('최근 전년 대비',model.previousChange)+'</dl></section>';
}
function domainNumber(value){
 if(typeof value!=='string'||!/^(?:100(?:\.0)?|[1-9]?\d(?:\.\d)?|0(?:\.0)?)점$/.test(value))return null;
 const n=Number(value.slice(0,-1));return valid(n)?n:null;
}
function domainRows(metrics,year,school){
 if(year!==2025||!Array.isArray(metrics))return [];
 const rows=new Map(),conflict=new Set();
 for(const m of metrics){
  const index=domainIndex(m?.label);
  if(m?.domainCertified!==true||m.group!=='승인된 설문 영역 요약'||m.referenceYear!==2025||
   m.comparisonKind!=='average'||index<0)continue;
  const value=domainNumber(m.value);if(value===null)continue;
  const label=DOMAIN_LABELS[index];
  if(rows.has(label)&&rows.get(label)!==value)conflict.add(label);
  rows.set(label,value);
 }
 return DOMAIN_LABELS.filter(label=>rows.has(label)&&!conflict.has(label)).map(label=>{
  const index=domainIndex(label);
  const candidates=metrics.filter(m=>m?.domainCertified===true&&domainIndex(m.label)===index&&m.referenceYear===year&&m.comparisonKind==='average');
  return {label,value:rows.get(label),school,comparison:candidates.length===1?candidates[0].comparison:null};
 });
}
function matchesDomain(row,domains){
 if(row?.group!=='승인된 설문 영역 요약')return false;
 const index=domainIndex(row.label),value=domainNumber(row.value);
 return index>=0&&domains.some(d=>domainIndex(d.label)===index&&value===d.value);
}
const regions=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const bands=new Set(['60명 이하','61~299명','300~599명','600명 이상']);
// The names and decorative icons are shared. Scores stay specific to each year's questionnaire.
const icons=[
 'M2 4q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 5v15',
 'M11 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M1 20v-2q6-7 12 0v2M15 4a4 4 0 0 1 0 8m1 3q6 0 6 5',
 'M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M8 15l3 3 5-5',
 'M3 7h18v14H3zM8 7V3h8v4M3 12q9 4 18 0M12 13v3',
 'M9 3h6v5H9zM12 8v4M5 16v-4h14v4M2 16h6v5H2zM16 16h6v5h-6z',
 'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15M15 6v15',
 'M2 21h20M4 21V9l8-6 8 6v12M10 21v-6h4v6M12 8v3M7 12h.1M17 12h.1',
 'M3 4h18v13H10l-6 4v-4H3zM7 9h10M7 13h6'
];
function domainTitle(label){
 const i=domainIndex(label);
 if(i<0)return '';
 return '<b class="db-name"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'+esc(DOMAIN_LABELS[i])+'</b>';
}
const grades=['매우 낮음','낮음','중간','높음','매우 높음'];
const gradeFor=p=>valid(p)?grades[Math.min(4,Math.floor(p/20))]:null;
function rankData(r,year){
 const c=r.comparison;
 if(!(c?.status==='APPROVED'&&c.schema==='BURDEN-RANK-2'&&c.year===year&&domainIndex(c.label)>=0&&domainIndex(c.label)===domainIndex(r.label)&&
  // 2-1(2026-12-24 결정): 2026 분야별 지수 등급 비교는 Lv.1부터 공개한다(c.level===1).
  typeof r.school==='string'&&c.school===r.school&&c.value===r.value&&c.level===1&&
  c.edition===(year===2025?'2025-CURATED':'2026-DOMAIN-Q50-BURDEN-R4')))return {};
 return {
  national:valid(c.national?.p)&&gradeFor(c.national.p)===c.national.label?c.national:null,
  region:regions.has(c.region)&&grades.includes(c.regional)?c.region:null,regional:c.regional,
  size:bands.has(c.size)&&c.sizeYear===(year===2025?2024:2026)&&grades.includes(c.similar)?c.size:null,similar:c.similar
 };
}
function comparisonColumns(rows,year){
 const refs=rows.filter(r=>domainIndex(r?.label)>=0&&valid(r.value)).map(r=>rankData(r,year));
 const common=k=>{const values=new Set(refs.map(c=>c[k]).filter(Boolean));return values.size===1?[...values][0]:null};
 const region=common('region'),size=common('size');
 const sizeNote=size?'<p class="db-size-note">학교규모 기준 · '+(year===2025?2024:2026)+'년 학생 '+esc(size)+'</p>':'';
 const sizeTip='비슷한 학생 수 규모의 초등학교들과 비교한 값입니다. '+(size?'이 학교가 속한 학생 수 구간은 '+size+'입니다. ':'')+'학교규모는 공시 학생 수 기준 4단계(60명 이하 · 61~299명 · 300~599명 · 600명 이상)로 나눕니다.'+(size?'':' 이 학교의 학생 수 구간은 확인되지 않았습니다.');
 const heading='<div class="db-header"><span>분야별 점수</span><span class="db-refs"><span>전국</span><span title="'+esc(region||'지역 비교 없음')+'">'+esc(region||'—')+'</span><button type="button" class="db-size-tip" aria-expanded="false" title="'+esc(sizeTip)+'" aria-label="학교규모 설명: '+esc(sizeTip)+'">학교규모</button></span></div>'+
  '<p class="db-size-tip-text" hidden>'+esc(sizeTip)+'</p>';
 return {heading,sizeNote,region,size};
}
function scoreLine(r,year,columns){
 if(![2025,2026].includes(year)||domainIndex(r.label)<0)return '';
 const c=valid(r.value)?rankData(r,year):{};
 const chip=(title,grade)=>'<span class="db-ref" role="img" aria-label="'+esc(title+' 대비 '+(grade||'비교 불가'))+'"><b data-rank="'+grades.indexOf(grade)+'">'+esc(grade||'—')+'</b></span>';
 if(!valid(r.value))return '<span class="db-score"><span class="db-number" aria-label="점수 없음">—</span><span class="db-refs">'+
  chip('전국',null)+chip(columns.region||'지역',null)+chip('학교규모',null)+'</span></span>';
 return '<span class="db-score"><span class="db-number"><b>'+r.value.toFixed(1)+'<small>점</small></b>'+
  '<span class="db-percentile" role="img" aria-label="'+(c.national?'전국 비교 집단 내 '+c.national.p.toFixed(1)+'백분위':'전국 백분위 비교 불가')+'">'+(c.national?c.national.p.toFixed(1)+'%':'—')+'</span>'+
  '<span class="beagu-domain-track" role="meter" aria-label="'+esc(domainDisplayLabel(r.label))+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+r.value+'"><span style="width:'+r.value+'%"></span></span></span>'+
  '<span class="db-refs">'+chip('전국',c.national?.label)+chip(columns.region||'지역',columns.region&&columns.region===c.region?c.regional:null)+
  chip('학교규모',columns.size&&columns.size===c.size?c.similar:null)+'</span></span>';
}
function rankNote(){
 return '<p class="beagu-analysis-note">%는 비교 집단 내 백분위입니다. 점수 옆에는 전국 백분위를 표시합니다.</p>'+
  '<p class="beagu-analysis-note db-legend">0%부터 매우 낮음 · 20%부터 낮음 · 40%부터 중간 · 60%부터 높음 · 80%부터 매우 높음</p>'+
  '<p class="beagu-analysis-note">— 는 자료가 없거나 미공개인 경우입니다. 연도별 문항과 산식이 달라 점수를 직접 비교할 수 없습니다.</p>';
}
function domainMarkup(rows){
 if(!Array.isArray(rows)||!rows.length)return '';
 const byLabel=new Map(rows.filter(r=>domainIndex(r?.label)>=0&&valid(r.value)).map(r=>[DOMAIN_LABELS[domainIndex(r.label)],r]));
 if(!byLabel.size)return '';
 const cols=comparisonColumns([...byLabel.values()],2025);
 return '<section class="beagu-report-domain-chart db-layout" aria-label="2025년 교직문화 영역별 진단"><h5>2025년 분야별 지수</h5><p class="beagu-analysis-note">100점 기준 · 점수가 높을수록 교사 부담이 큽니다.</p>'+
 cols.heading+DOMAIN_LABELS.map(label=>'<div class="db-topic">'+domainTitle(label)+scoreLine(byLabel.get(label)||{label},2025,cols)+'</div>').join('')+cols.sizeNote+rankNote()+'</section>';
}
const outcomeRows=Object.freeze(['전반적으로 현재 학교에서 근무하는 데 만족한다','개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다']);
const outcomeOptions=Object.freeze(['전혀 그렇지 않다','그렇지 않다','보통이다','그렇다','매우 그렇다','판단하기 어렵다']);
function outcomes(results,meta){
 if(!Array.isArray(results)||meta?.kind!=='grid'||!Array.isArray(meta.rows)||!Array.isArray(meta.columns)||
  JSON.stringify(meta.rows)!==JSON.stringify(outcomeRows)||JSON.stringify(meta.columns)!==JSON.stringify(outcomeOptions))return [];
 return ['학교 만족도','근무 지속 의향'].map((label,row)=>{
  const matches=results.filter(r=>r?.questionId==='Q49'&&r.row===row);
  const value=matches.length===1&&Array.isArray(matches[0].values)&&matches[0].values.length===1&&outcomeOptions.slice(0,5).includes(matches[0].values[0])?matches[0].values[0]:null;
  return {label,value};
 });
}
function outcomesMarkup(rows){
 if(!Array.isArray(rows)||rows.length!==2)return '';
 const stars=root.BeaguSchoolStars;
 let rated=false;
 const cells=rows.map((r,i)=>{
  // v2.02.43: 학교 만족도는 승인된 대표 보기(응답 경향)를 5점 별점으로 옮겨 보여 준다.
  // 응답 수·비율·평균은 만들지 않는다. 별점이 없으면 기존 글자 보기 그대로 둔다.
  const rating=i===0&&r.value&&typeof stars?.fromAgreement==='function'?stars.fromAgreement(r.value):null;
  if(rating&&typeof stars?.outcomeMarkup==='function'){
   const markup=stars.outcomeMarkup(rating,{name:'학교 만족도'});
   if(markup){rated=true;return '<div class="beagu-outcome-item beagu-outcome-satisfaction"><span>'+esc(r.label)+'</span>'+markup+'</div>';}
  }
  return '<div class="beagu-outcome-item"><span>'+esc(r.label)+'</span><strong>'+esc(r.value||'자료 없음')+'</strong></div>';
 }).join('');
 const starNote=rated?'<p class="beagu-analysis-note beagu-star-note">별점은 응답 경향(공개 승인 대표 보기)을 5점 척도로 옮긴 값이에요. 점수가 높을수록 만족도가 높으며, 2026 분야별 지수 8종(높을수록 부담)과는 방향이 반대입니다.</p>':'';
 return '<h4>2026년 학교에 대한 종합평가</h4><div class="beagu-report-outcomes-grid">'+cells+'</div><p class="beagu-analysis-note">Q49 독립 문항 · 공개 승인 대표 보기 · 응답 수·응답 비율·평균은 제공되지 않습니다. 두 문항을 합산하지 않습니다.</p>'+starNote;
}
const api=Object.freeze({allowed,historyModel,historyMarkup,domainRows,domainMarkup,domainTitle,comparisonColumns,scoreLine,rankNote,matchesDomain,outcomes,outcomesMarkup,DOMAIN_GROUP,DOMAIN_KEYS,DOMAIN_LABELS,DOMAIN_OLD_LABELS,DOMAIN_SYNONYMS,CRITERIA_KEYS,CRITERIA_LABELS,CRITERIA_OLD_LABELS,domainIndex,criteriaIndex,domainDisplayLabel,criteriaLabel,domainAliases});
if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguCardReportAnalysis=api;
// 학교규모 설명: 데스크탑은 제목(title)과 커서, 모바일은 누르면 열리고 바깥을 누르거나 Esc로 닫는다.
if(typeof document!=='undefined'){
 const closeSizeTips=except=>{document.querySelectorAll('.db-size-tip[aria-expanded="true"]').forEach(el=>{if(el===except)return;el.setAttribute('aria-expanded','false');const tip=el.closest('.beagu-report-domain-chart')?.querySelector('.db-size-tip-text');if(tip)tip.hidden=true;});};
 document.addEventListener('click',event=>{
  const btn=event.target instanceof Element?event.target.closest('.db-size-tip'):null;
  closeSizeTips(btn);
  if(!btn)return;
  const tip=btn.closest('.beagu-report-domain-chart')?.querySelector('.db-size-tip-text');
  const open=btn.getAttribute('aria-expanded')==='true';
  btn.setAttribute('aria-expanded',String(!open));
  if(tip)tip.hidden=open;
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape')closeSizeTips(null);});
}
})(typeof window==='object'?window:globalThis);
