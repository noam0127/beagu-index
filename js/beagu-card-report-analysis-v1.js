/* DEV-0775: presentation of existing approved year records only.
 * No network, storage, inferred domain scores, response counts or access grants. */
(function(root){
'use strict';
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const states=new Set(['미참여','조사 기록 있음 · 지수 없음','자료 없음','미공개','조회 실패','확인 중']);
const DOMAIN_GROUP='2025년 조사 영역별 점수 · 응답 표본 참고';
const DOMAIN_LABELS=Object.freeze(['학생·학부모 문화','교직원 문화','조직운영','업무부하','교직관행','체험학습 관행','복무관행','학교환경']);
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
const changeText=c=>c?(c.value>0?'+':'')+c.value.toFixed(1)+'%p · '+c.from+'→'+c.to+'년':'비교 자료 없음';
function historyMarkup(entries){
 const model=historyModel(entries);if(!model)return '';
 const {records,segments}=model,span=Math.max(320,records.length*68+32),x=i=>42+i*(span-68)/(records.length-1),y=v=>144-v*1.12;
 const position=new Map(records.map((r,i)=>[r.year,{x:x(i),y:r.value===null?null:y(r.value)}]));
 const desc=records.map(r=>r.year+'년 '+(r.value===null?r.status:r.value.toFixed(1)+'백분위')).join('; ');
 let svg='<svg viewBox="0 0 '+span+' 176" role="img" aria-label="'+esc(desc)+'"><title>연도별 상대 백분위</title><desc>유효한 인접 연도만 점선으로 연결합니다. 연도별 조사 문항과 비교집단이 달라 절대 점수 추세가 아닙니다.</desc>';
 for(const tick of [0,50,100])svg+='<line x1="34" x2="'+(span-12)+'" y1="'+y(tick)+'" y2="'+y(tick)+'" stroke="#dce4ef" stroke-dasharray="3 4"/><text x="4" y="'+(y(tick)+4)+'" font-size="11" fill="#475569">'+tick+'</text>';
 for(const [a,b] of segments){const p=position.get(a),q=position.get(b);svg+='<line data-year-connection="'+a+'-'+b+'" x1="'+p.x+'" y1="'+p.y+'" x2="'+q.x+'" y2="'+q.y+'" stroke="#3155c7" stroke-width="2" stroke-dasharray="5 4"/>';}
 records.forEach((r,i)=>{
  const px=x(i);
  if(r.value!==null)svg+='<circle data-year-value="'+r.year+'" cx="'+px+'" cy="'+y(r.value)+'" r="4.5" fill="#1e40af"/><text x="'+px+'" y="'+(y(r.value)-10)+'" text-anchor="middle" font-weight="700" font-size="12" fill="#172b4d">'+r.value.toFixed(1)+'%</text>';
  else svg+='<text x="'+px+'" y="96" text-anchor="middle" font-size="13" fill="#475569">—</text>';
  svg+='<text x="'+px+'" y="166" text-anchor="middle" font-size="11" fill="#475569">'+r.year+'</text>';
 });
 svg+='</svg>';
 return '<section class="beagu-card-history-chart" aria-label="연도별 배구지수 변화"><h4>연도별 배구지수 · 상대 백분위</h4><p class="beagu-analysis-note">0~100 백분위 · 문항·산식·비교집단이 해마다 달라 점선은 상대위치의 연결이며 교직문화의 절대 변화가 아닙니다. 결측 연도는 연결하지 않습니다.</p>'+svg+
  '<dl class="beagu-chart-year-states">'+records.map(r=>'<div><dt>'+r.year+'년</dt><dd>'+esc(r.value===null?r.status:r.value.toFixed(1)+'%')+'</dd></div>').join('')+'</dl>'+
  '<dl class="beagu-chart-changes"><div><dt>최초 유효 조사 대비</dt><dd>'+esc(changeText(model.firstChange))+'</dd></div><div><dt>최근 전년 대비</dt><dd>'+esc(changeText(model.previousChange))+'</dd></div></dl></section>';
}
function domainNumber(value){
 if(typeof value!=='string'||!/^(?:100(?:\.0)?|[1-9]?\d(?:\.\d)?|0(?:\.0)?)점$/.test(value))return null;
 const n=Number(value.slice(0,-1));return valid(n)?n:null;
}
function domainRows(metrics,year){
 if(year!==2025||!Array.isArray(metrics))return [];
 const rows=new Map(),conflict=new Set();
 for(const m of metrics){
  if(m?.domainCertified!==true||m.group!=='승인된 설문 영역 요약'||m.referenceYear!==2025||
   m.comparisonKind!=='average'||!DOMAIN_LABELS.includes(m.label))continue;
  const value=domainNumber(m.value);if(value===null)continue;
  if(rows.has(m.label)&&rows.get(m.label)!==value)conflict.add(m.label);
  rows.set(m.label,value);
 }
 return DOMAIN_LABELS.filter(label=>rows.has(label)&&!conflict.has(label)).map(label=>({label,value:rows.get(label)}));
}
function matchesDomain(row,domains){
 if(row?.group!=='승인된 설문 영역 요약')return false;
 return domains.some(d=>d.label===row.label&&domainNumber(row.value)===d.value);
}
function domainMarkup(rows){
 if(!Array.isArray(rows)||!rows.length)return '';
 return '<section class="beagu-report-domain-chart" aria-label="2025년 교직문화 영역별 진단"><h5>2025년 교직문화 영역별 진단</h5><p class="beagu-analysis-note">서버 승인 0~100점 · 점수가 높을수록 교사 부담 증가 · 참여 응답 요약이며 학교 전체 의견을 대표하지 않습니다. 유효 응답 수는 공개되지 않았습니다.</p>'+
 rows.filter(r=>DOMAIN_LABELS.includes(r?.label)&&valid(r.value)).map(r=>'<div class="beagu-domain-bar"><div><span>'+esc(r.label)+'</span><strong>'+r.value.toFixed(1)+'점</strong></div><div class="beagu-domain-track" role="meter" aria-label="'+esc(r.label)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+r.value+'"><span style="width:'+r.value+'%"></span></div></div>').join('')+'</section>';
}
const outcomeRows=Object.freeze(['전반적으로 현재 학교에서 근무하는 데 만족한다','개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다']);
const outcomeOptions=Object.freeze(['전혀 그렇지 않다','그렇지 않다','보통이다','그렇다','매우 그렇다','판단하기 어렵다']);
function outcomes(results,meta){
 if(!Array.isArray(results)||meta?.kind!=='grid'||!Array.isArray(meta.rows)||!Array.isArray(meta.columns)||
  JSON.stringify(meta.rows)!==JSON.stringify(outcomeRows)||JSON.stringify(meta.columns)!==JSON.stringify(outcomeOptions))return [];
 return ['근무 만족도','근무 지속 의향'].map((label,row)=>{
  const matches=results.filter(r=>r?.questionId==='Q49'&&r.row===row);
  const value=matches.length===1&&Array.isArray(matches[0].values)&&matches[0].values.length===1&&outcomeOptions.slice(0,5).includes(matches[0].values[0])?matches[0].values[0]:null;
  return {label,value};
 });
}
function outcomesMarkup(rows){
 if(!Array.isArray(rows)||rows.length!==2)return '';
 return '<h4>2026년 학교에 대한 종합평가</h4><div class="beagu-report-outcomes-grid">'+rows.map(r=>'<div><span>'+esc(r.label)+'</span><strong>'+esc(r.value||'자료 없음')+'</strong></div>').join('')+'</div><p class="beagu-analysis-note">Q49 독립 문항 · 공개 승인 대표 보기 · 응답 수·응답 비율·평균은 제공되지 않습니다. 두 문항을 합산하지 않습니다.</p>';
}
const api=Object.freeze({allowed,historyModel,historyMarkup,domainRows,domainMarkup,matchesDomain,outcomes,outcomesMarkup,DOMAIN_GROUP});
if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguCardReportAnalysis=api;
})(typeof window==='object'?window:globalThis);
