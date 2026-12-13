/* #596 public-source comparison. Never fetch protected results or authentication. */
(function(root){
 'use strict';
 const labels=Object.freeze({student_count:'학생 수',teacher_total:'정교사 수',male_teacher_ratio:'남교사 비율',second_grade_teacher_ratio:'2급 정교사 비율'});
 const sejong='세종특별자치시',noBasic='기초자치단체 없음 · 전체 학교';
 const years=[2023,2024,2025,2026],idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
 const allowed=metric=>Object.prototype.hasOwnProperty.call(labels,metric);
 const valid=(metric,n)=>allowed(metric)&&typeof n==='number'&&Number.isFinite(n)&&n>=0&&(metric.endsWith('_ratio')?n<=100:Number.isSafeInteger(n));
 const initial=(s,kind='edu')=>kind==='admin'?(s?.adminProvince&&s?.district?{kind:'admin',level:'school',province:s.adminProvince,district:s.district}:s?.adminProvince?{kind:'admin',level:'district',province:s.adminProvince}:{kind:'admin',level:'province'}):s?.province&&s?.office?{level:'school',province:s.province,office:s.office}:s?.province?{level:'office',province:s.province}:{level:'province'};
 function child(scope,key){
  if(typeof key!=='string'||!key.trim())return null;
  if(scope.kind==='admin'){
   if(scope.level==='province')return key===sejong?{kind:'admin',level:'school',province:key,district:noBasic}:{kind:'admin',level:'district',province:key};
   if(scope.level==='district')return {kind:'admin',level:'school',province:scope.province,district:key};
   return null;
  }
  if(scope.level==='province')return {level:'office',province:key};
  if(scope.level==='office')return {level:'school',province:scope.province,office:key};
  return null;
 }
 function rowsFor(index,metric,year,scope,sort='name',query=''){
  if(!allowed(metric)||!years.includes(year))throw Error('UNSUPPORTED_METRIC');
  if(year!==2026||scope.kind==='admin'&&!index.adminAvailable)return null; // No inference of past school populations or geography.
  const data=index.list({metric,year,...scope});
  const term=String(query).trim().toLocaleLowerCase('ko-KR');
  const rows=data.rows.filter(r=>r.label.toLocaleLowerCase('ko-KR').includes(term));
  if(['asc','desc'].includes(sort))rows.sort((a,b)=>a.mean===null?(b.mean===null?0:1):b.mean===null?-1:sort==='asc'?a.mean-b.mean:b.mean-a.mean);
  return {...data,rows};
 }
 // Use the same verified public 2026 index. The domestic overview is separate
 // from the original all-directory drilldown; never substitute one for the other.
 const domestic=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
 const aggregateCache=new WeakMap();
 function comparisonOverview(index,id,metric,year){
  if(!idOK(id)||!allowed(metric)||year!==2026||!index||typeof index.school!=='function'||typeof index.list!=='function'||typeof index.value!=='function')return null;
  let cache=aggregateCache.get(index);if(!cache){cache=new Map();aggregateCache.set(index,cache);}
  const key=id+'|'+metric;if(cache.has(key))return cache.get(key);
  const school=index.school(id);if(!school||school.id!==id||!domestic.has(school.province))return null;
  const nation=index.list({metric,year,level:'province'});
  const consistent=(d,anchor)=>d?.metric===metric&&d.year===year&&d.metric_source_year===year&&
   d.kind==='edu'&&d.method==='EQUAL_SCHOOL_WEIGHT'&&d.geography_basis==='PUBLIC_DIRECTORY_SNAPSHOT'&&
   d.unit===(metric.endsWith('_ratio')?'%':'명')&&typeof d.directory_at==='string'&&d.directory_at.length>0&&
   (!anchor||d.directory_at===anchor.directory_at)&&Array.isArray(d.rows);
  if(!consistent(nation))return null;
  const rowOK=r=>r&&Number.isSafeInteger(r.total)&&r.total>0&&Number.isSafeInteger(r.valid)&&r.valid>=0&&r.valid<=r.total&&
    r.without_value===r.total-r.valid&&(r.valid===0?r.mean===null:typeof r.mean==='number'&&Number.isFinite(r.mean)&&r.mean>=0&&(!metric.endsWith('_ratio')||r.mean<=100));
  const provinceRows=nation.rows.filter(r=>domestic.has(r.key));
  if(provinceRows.length!==17||new Set(provinceRows.map(r=>r.key)).size!==17||provinceRows.some(r=>!rowOK(r)))return null;
  const province=provinceRows.find(r=>r.key===school.province);
  const selected=index.value(id,metric,year);
  if(selected!==null&&!valid(metric,selected))return null;
  const total=provinceRows.reduce((sum,r)=>sum+r.total,0),n=provinceRows.reduce((sum,r)=>sum+r.valid,0);
  const sum=provinceRows.reduce((s,r)=>s+(r.valid?r.mean*r.valid:0),0);
  const rows=[{scope:'school',label:'우리 학교',detail:school.name,mean:selected,valid:selected===null?0:1,total:1}];
  if(typeof school.office==='string'&&school.office.trim()&&school.office.endsWith('교육지원청')){
   const offices=index.list({metric,year,level:'office',province:school.province});
   if(consistent(offices,nation)){
    const matches=offices.rows.filter(r=>r.key===school.office);
    if(matches.length===1&&rowOK(matches[0])&&matches[0].total<=province.total&&matches[0].valid<=province.valid){
     const o=matches[0];rows.push({scope:'office',label:'교육지원청 평균',detail:school.office,mean:o.mean,valid:o.valid,total:o.total});
    }
   }
  }
  rows.push({scope:'province',label:'시도교육청 평균',detail:school.province,mean:province.mean,valid:province.valid,total:province.total},
   {scope:'national',label:'대한민국 평균',detail:'국내 17개 시도',mean:n?sum/n:null,valid:n,total});
  const result={metric,year,unit:nation.unit,directoryAt:nation.directory_at,rows};
  if(cache.size>=32)cache.delete(cache.keys().next().value);cache.set(key,result);
  return result;
 }
 // Keep the selected school visible even beyond the first page, without changing the selected sort or totals.
 function comparisonPage(rows,limit,id,scope){
  const visible=rows.slice(0,limit);
  const selected=scope.level==='school'&&!visible.some(r=>r.key===id)?rows.find(r=>r.key===id):null;
  return {visible,pinned:selected??null};
 }
 if(typeof module==='object'&&module.exports){module.exports={initial,child,rowsFor,valid,comparisonPage,comparisonOverview};return;}
 if(!root?.document)return;
 const doc=root.document;
 let pending,basePending,adminPending,dialog,seq=0,opener;
 const node=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
 const button=(text,click,cls='metric-action')=>{const b=node('button',text,cls);b.type='button';b.addEventListener('click',click);return b;};
 const choice=(values,current)=>{const s=node('select');for(const [value,label] of values){const o=node('option',label);o.value=String(value);o.selected=String(value)===String(current);s.append(o);}return s;};
 const labelled=(text,field)=>{const l=node('label',text+' ');l.append(field);return l;};
 function baseSources(){
  if(!basePending){
   const files=['data/public-compare-school-directory-v1.json','data/public-school-basics-2026-v1.json?v=11118-static1','data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1'];
   basePending=Promise.all(files.map(url=>root.fetch(url,{cache:'default'}).then(r=>{if(!r.ok)throw Error('SNAPSHOT_UNAVAILABLE');return r.json();}))).catch(e=>{basePending=null;throw e;});
  }
  return basePending;
 }
 function index(){
  if(!pending)pending=baseSources().then(([d,b,h])=>root.BeaguCreatePublicMetricIndex(d,b,h)).catch(e=>{pending=null;basePending=null;throw e;});
  return pending;
 }
 // Address groups are a separate partial, dated snapshot. Load only when selected.
 function adminIndex(){
  if(!adminPending)adminPending=Promise.all([baseSources(),root.fetch('data/public-school-address-groups-v1.json?v=596-address-preview1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('ADDRESS_UNAVAILABLE');return r.json();})]).then(([[d,b,h],a])=>{
   const i=root.BeaguCreatePublicMetricIndex(d,b,h,a);
   if(!i.adminAvailable)throw Error('ADDRESS_UNAVAILABLE');
   return i;
  }).catch(e=>{adminPending=null;throw e;});
  return adminPending;
 }
 async function openAdmin(i,id,metric,year){
  const run=++seq;
  dialog.replaceChildren(header(labels[metric]+' · 행정구역 비교'),node('p','검증된 학교주소 자료 확인 중','metric-note'));
  try{
   const a=await adminIndex();
   if(run!==seq||!dialog.open)return;
   draw(a,id,metric,year,initial(a.school(id),'admin'));
  }catch{
   if(run!==seq||!dialog.open)return;
   dialog.replaceChildren(header(labels[metric]+' · 행정구역 비교'),node('p','주소 자료를 불러오거나 검증하지 못했습니다. 교육행정 비교는 계속 이용할 수 있습니다.','metric-note'),button('다시 시도',()=>openAdmin(i,id,metric,year)),button('교육행정으로 돌아가기',()=>draw(i,id,metric,year,initial(i.school(id)))));
  }
 }
 function header(text){
  const h=node('header',undefined,'metric-header'),title=node('h2',text);
  title.id='beaguMetricHeading';h.append(title,button('닫기',()=>dialog.close()));return h;
 }
 function setup(){
  if(dialog)return;
  dialog=node('dialog',undefined,'beagu-metric-dialog');dialog.setAttribute('aria-labelledby','beaguMetricHeading');
  dialog.addEventListener('close',()=>{seq++;if(opener?.isConnected)opener.focus();opener=null;});doc.body.append(dialog);
 }
 function overviewCard(model){
  if(!model)return null;
  const section=node('section',undefined,'metric-overview-card');section.setAttribute('aria-label','우리 학교와 교육행정 단위 비교');
  section.append(node('h3','한눈에 비교하기'),node('p',model.year+'년 · 동일 지표 · 학교 동일 가중 평균','metric-note'));
  const grid=node('div',undefined,'metric-overview-grid');
  for(const row of model.rows){
   const card=node('div',undefined,'metric-overview-item');card.dataset.scope=row.scope;
   const fmt=v=>v===null?'자료 없음':v.toLocaleString('ko-KR',{maximumFractionDigits:2})+model.unit;
   card.append(node('span',row.label,'metric-overview-label'),node('small',row.detail,'metric-overview-detail'),node('strong',fmt(row.mean),'metric-overview-value'),
    node('small','유효 '+row.valid.toLocaleString('ko-KR')+' / '+row.total.toLocaleString('ko-KR')+'개교','metric-overview-count'));
   grid.append(card);
  }
  section.append(grid,node('p','국내 평균은 명부의 17개 시도만 포함합니다. 기존 아래 전국 목록은 재외·기타 학교를 포함할 수 있는 별도 범위입니다. 유효 학교 기준 · 결측 제외 · 실제 0 포함. 명부 '+model.directoryAt.slice(0,10),'metric-note'));
  return section;
 }
 function draw(i,id,metric,year,scope,sort='name',query='',limit=25,focus=''){
  const school=i.school(id),h=header(labels[metric]+' · 지역 및 학교별 비교'),body=node('section');
  body.append(node('p',school?.name||'선택 학교의 공개 명부 미확인','metric-note'));
  const y=choice(years.map(n=>[n,n+'년']),year);
  y.addEventListener('change',()=>draw(i,id,metric,Number(y.value),scope,sort,query,25,'year'));
  const metricSelect=choice(Object.entries(labels),metric);metricSelect.setAttribute('aria-label','비교 지표');
  metricSelect.addEventListener('change',()=>draw(i,id,metricSelect.value,year,scope,sort,query,25,'metric'));
  const selectors=node('div',undefined,'metric-overview-selectors');selectors.append(labelled('비교 지표',metricSelect),labelled('자료 연도',y));body.append(selectors);
  const isAdmin=scope.kind==='admin',kind=isAdmin?'admin':'edu',tabs=node('div',undefined,'metric-controls');
  for(const [key,label] of [['edu','교육행정'],['admin','행정구역']]){
   const b=button(label,()=>key==='admin'&&!i.adminAvailable?void openAdmin(i,id,metric,year):draw(i,id,metric,year,initial(school,key),sort,'',25));b.setAttribute('aria-pressed',String(key===kind));tabs.append(b);
  }
  body.append(tabs,node('p','교육행정과 주소 기반 행정구역은 별도 기준입니다. 행정구역은 2026년 확인된 주소 시범 자료만 포함합니다.','metric-note'));
  if(isAdmin&&!school?.district)body.append(node('p','선택 학교의 주소 관할 미확인 · 주소가 확인된 지역만 비교할 수 있습니다.','metric-note'));
  if(!isAdmin&&year===2026){const overview=overviewCard(comparisonOverview(i,id,metric,year));if(overview)body.append(overview);}
  const nav=node('nav',undefined,'metric-controls');nav.setAttribute('aria-label',isAdmin?'주소 기반 행정구역 비교 범위':'교육행정 비교 범위');
  nav.append(button(isAdmin?'전국 행정구역':'전국',()=>draw(i,id,metric,year,isAdmin?{kind:'admin',level:'province'}:{level:'province'})));
  if(scope.province)nav.append(button(scope.province,()=>draw(i,id,metric,year,isAdmin?child({kind:'admin',level:'province'},scope.province):{level:'office',province:scope.province})));
  if(scope.office||scope.district)nav.append(node('strong',scope.office||scope.district));
  const home=initial(school,kind);
  if(home.level==='school'&&(scope.level!=='school'||scope.province!==home.province||(isAdmin?scope.district!==home.district:scope.office!==home.office)))nav.append(button('우리 학교 관할',()=>draw(i,id,metric,year,home)));
  body.append(nav);
  const data=rowsFor(i,metric,year,scope,sort,query);
  if(!data){body.append(node('p',isAdmin&&year===2026?'주소 기반 비교 자료를 아직 불러올 수 없습니다. 교육행정 비교는 계속 이용할 수 있습니다.':'해당 연도의 검증된 지표·관할 자료가 아직 연결되지 않았습니다. 현재값으로 대체하지 않습니다.','metric-note'));dialog.replaceChildren(h,body);if(focus==='year')y.focus();if(focus==='metric')metricSelect.focus();return;}
  const fmt=v=>v===null?'자료 없음':v.toLocaleString('ko-KR',{maximumFractionDigits:2})+data.unit;
  if(isAdmin)body.append(node('p',(data.address_scope==='PILOT_PARTIAL'?'주소 기반 시범 자료 · 전국 집계 아님. ':'주소 확인 학교만 포함. ')+'명부 '+data.address_mapped+'교 연결, '+data.address_excluded+'교 미연결/제외.','metric-note'));
  body.append(node('p','학교별 동일 가중 평균 '+fmt(data.mean)+' · 유효 '+data.valid+' / '+(isAdmin?'주소 확인 ':'명부 ')+data.total,'metric-summary'));
  const definition=data.definition;
  body.append(node('p','자료 없음 '+data.without_value+'교 · 출처 '+(definition?.source||'미확인')+' · 값 기준연도 '+(data.metric_source_year===null?'미확인':data.metric_source_year+'년')+' · 정확한 공시 기준일 '+(data.metric_source_as_of||'미확인'),'metric-note'));
  if(definition){
   const formula=node('p','학교별 산식: '+definition.school_formula+(definition.school_denominator?' · 학교별 분모: '+definition.school_denominator:'')+'.','metric-note');
   formula.setAttribute('data-metric-definition','school');
   const meanNote=node('p','기관 평균 = 유효 학교별 값의 합계 ÷ 유효 학교 수'+(data.valid?' ('+data.valid+'교)':' (유효 학교 없음, 평균 없음)')+'. 결측 제외, 실제 0 포함.'+(definition.school_rounding?' '+definition.school_rounding+'. 전체 교원 합산 비율이나 설문 응답자 비율이 아닙니다.':''),'metric-note');
   meanNote.setAttribute('data-metric-definition','aggregate');
   body.append(formula,meanNote);
  }
  const controls=node('div',undefined,'metric-controls'),q=node('input');q.type='search';q.value=query;q.placeholder=scope.level==='school'?'학교명':'기관명';
  const s=choice([['name','이름순'],['asc','낮은 값순'],['desc','높은 값순']],sort);
  const search=()=>draw(i,id,metric,year,scope,sort,q.value,25,'search');
  q.addEventListener('change',search);q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search();}});
  s.addEventListener('change',()=>draw(i,id,metric,year,scope,s.value,query,25,'sort'));
  controls.append(labelled('검색',q),labelled('정렬',s));body.append(controls);
  const list=node('ul',undefined,'metric-list'),page=comparisonPage(data.rows,limit,id,scope);
  function renderRow(row){
   const li=node('li',undefined,row.key===id?'metric-selected':''),next=child(scope,row.key);
   const name=next?button(row.label,()=>draw(i,id,metric,year,next)):scope.level==='school'&&idOK(row.key)?node('a',row.label):node('span',row.label);
   if(name.tagName==='A')name.href='school-report.html?school_id='+encodeURIComponent(row.key)+'&year='+year;
   if(row.key===id)name.setAttribute('aria-current','true');
   li.append(name,node('span',fmt(row.mean)+(scope.level==='school'?'':' · '+row.valid+'/'+row.total+'교'+(' · 결측 '+row.without_value+'교')),'metric-value'));return li;
  }
  if(page.pinned){
   body.append(node('p','선택 학교 · 현재 표시 범위 밖 (정렬 순서 유지)','metric-note'));
   const pinnedList=node('ul',undefined,'metric-list');pinnedList.setAttribute('aria-label','선택 학교');pinnedList.append(renderRow(page.pinned));body.append(pinnedList);
  }
  for(const row of page.visible)list.append(renderRow(row));
  if(!data.rows.length)body.append(node('p','검색 결과 없음','metric-note'));
  body.append(list);
  if(data.rows.length>limit)body.append(button('더 보기 ('+Math.min(limit,data.rows.length)+' / '+data.rows.length+')',()=>draw(i,id,metric,year,scope,sort,query,limit+25,'more'),'metric-more'));
  body.append(node('p','출처: 2026 학교알리미 기반 공개 기본정보 및 공개 학교명부. 명부 기준일: '+(data.directory_at||'미확인')+'. '+(isAdmin?'공개 학교주소 조회일: '+data.address_at+'. 주소 확인된 지역만 비교합니다. 일반구는 소속 시에 포함하며, 제주시·서귀포시는 기초자치단체가 아닌 행정시입니다. 세종은 기초자치단체 없이 전체 학교로 연결됩니다. 2026년 12월 주소 기준이며 과거 관할 또는 선거구와 동일하지 않습니다.':'전국은 공개 명부 범위(분교·재외 등 포함 가능)이며 국내 모집단과 다릅니다. 창원 조사센터는 창원교육지원청에 합산합니다.')+' 교원 지표는 초등 정교사 기준. 결측 제외, 0 포함.','metric-note'));
  dialog.replaceChildren(h,body);
  if(focus==='year')y.focus();if(focus==='metric')metricSelect.focus();if(focus==='search')q.focus();if(focus==='sort')s.focus();if(focus==='more')dialog.querySelector('.metric-more')?.focus();
 }
 async function open(id,metric,year,trigger){
  if(!idOK(id)||!allowed(metric)||year!==2026)return;
  setup();opener=trigger;const run=++seq;
  dialog.replaceChildren(header('지역 및 학교별 비교'),node('p','공개 자료 확인 중','metric-note'));
  if(!dialog.open)dialog.showModal();
  try{const i=await index();if(run!==seq||!dialog.open)return;draw(i,id,metric,year,initial(i.school(id)));}catch{if(run!==seq||!dialog.open)return;dialog.replaceChildren(header('지역 및 학교별 비교'),node('p','공개 자료를 불러오지 못했습니다.','metric-note'),button('다시 시도',()=>open(id,metric,year,trigger)));}
 }
 function linkValue(host,id,metric,year,value){
  if(!host||!idOK(id)||year!==2026||!valid(metric,value)||typeof root.HTMLDialogElement?.prototype?.showModal!=='function'||host.querySelector('button'))return false;
  const text=host.textContent;if(!text)return false;
  const b=button(text,()=>open(id,metric,year,b),'beagu-metric-link');b.setAttribute('aria-label',labels[metric]+' '+text+' · 지역 및 학교별 비교');host.replaceChildren(b);return true;
 }
 root.BeaguPublicMetricCompare=Object.freeze({linkValue});
})(typeof window==='undefined'?null:window);
