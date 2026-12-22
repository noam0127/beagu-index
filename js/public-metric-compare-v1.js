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
  if(rows.length===1)rows.push({scope:'office',label:'교육지원청 평균',detail:'교육지원청 미확인',mean:null,valid:0,total:0});
  rows.push({scope:'province',label:'시도교육청 평균',detail:school.province,mean:province.mean,valid:province.valid,total:province.total},
   {scope:'national',label:'대한민국 평균',detail:'국내 17개 시도',mean:n?sum/n:null,valid:n,total});
  const result={metric,year,unit:nation.unit,directoryAt:nation.directory_at,rows};
  if(cache.size>=32)cache.delete(cache.keys().next().value);cache.set(key,result);
  return result;
 }
 // Keep address-only aggregates separate from the national education benchmark.
 function addressOverview(index,id,metric,year){
  if(!idOK(id)||!allowed(metric)||year!==2026||!index?.adminAvailable)return null;
  const school=index.school(id);
  if(!school?.adminProvince||!school.district)return null;
  const province=school.adminProvince,district=school.district;
  const list=scope=>index.list({kind:'admin',metric,year,...scope});
  const total=list({level:'province'}),areas=list({level:'district',province});
  const local=areas.rows.find(row=>row.key===district);
  if(!local||[total,areas].some(data=>data.kind!=='admin'||data.address_scope!=='PILOT_PARTIAL'||data.geography_basis!=='PUBLIC_ADDRESS_SNAPSHOT'||data.metric_source_year!==year))return null;
  const selected=index.value(id,metric,year);
  return {kind:'admin',unit:total.unit,rows:[
   {scope:'school',label:'우리 학교',detail:school.name,mean:selected,valid:selected===null?0:1,total:1},
   {scope:'office',label:'시군구 평균',detail:district===noBasic?'기초자치단체 없음':district,...(district===noBasic?{mean:null,valid:0,total:0}:{mean:local.mean,valid:local.valid,total:local.total})},
   {scope:'province',label:'시도 평균',detail:province,mean:areas.mean,valid:areas.valid,total:areas.total},
   {scope:'national',label:'주소 확인 평균',detail:'시범 자료 전체',mean:total.mean,valid:total.valid,total:total.total}
  ]};
 }
 // Keep the selected school visible even beyond the first page, without changing the selected sort or totals.
 function comparisonPage(rows,limit,id,scope){
  const visible=rows.slice(0,limit);
  const selected=scope.level==='school'&&!visible.some(r=>r.key===id)?rows.find(r=>r.key===id):null;
  return {visible,pinned:selected??null};
 }
 if(typeof module==='object'&&module.exports){module.exports={initial,child,rowsFor,valid,comparisonPage,comparisonOverview,addressOverview};return;}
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
  dialog.replaceChildren(header(schoolTitle(i.school(id))),node('p','검증된 학교주소 자료 확인 중','metric-note'));
  try{
   const a=await adminIndex();
   if(run!==seq||!dialog.open)return;
   draw(a,id,metric,year,initial(a.school(id),'admin'),'name',25,'kind');
  }catch{
   if(run!==seq||!dialog.open)return;
   dialog.replaceChildren(header(schoolTitle(i.school(id))),node('p','주소 자료를 불러오거나 검증하지 못했습니다. 교육행정 비교는 계속 이용할 수 있습니다.','metric-note'),button('다시 시도',()=>openAdmin(i,id,metric,year)),button('교육행정으로 돌아가기',()=>draw(i,id,metric,year,initial(i.school(id)))));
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
  const section=node('section',undefined,'metric-overview-card');
  section.setAttribute('aria-label',model.kind==='admin'?'학교와 행정구역 평균':'학교와 교육행정 평균');
  const grid=node('div',undefined,'metric-overview-grid');
  for(const row of model.rows){
   const card=node('div',undefined,'metric-overview-item');card.dataset.scope=row.scope;
   const value=node('strong',row.mean===null?'자료 없음':formatNumber(row.mean),'metric-overview-value');
   if(row.mean!==null)value.append(node('span',model.unit,'metric-unit'));
   card.append(node('span',row.label,'metric-overview-label'),node('small',row.detail,'metric-overview-detail'),value);
   grid.append(card);
  }
  section.append(grid);
  return section;
 }
 const formatNumber=value=>value.toLocaleString('ko-KR',{maximumFractionDigits:2});
 function sourceDetails(data,overview,scope){
  const isAdmin=scope.kind==='admin';
  const box=node('details',undefined,'metric-sources');
  box.append(node('summary','집계 기준 및 자료 출처'));
  const note=text=>node('p',text,'metric-note');
  const count=row=>formatNumber(row.valid)+' / '+formatNumber(row.total)+'교';
  function appendCounts(title,rows){
   const counts=node('dl',undefined,'metric-counts');
   for(const row of rows){
    counts.append(node('dt',row.label),node('dd',row.total?count(row):'해당 없음'));
   }
   box.append(note(title),counts);
  }
  if(overview)appendCounts('유효 학교 수 / 집계 대상 학교 수',overview.rows);
  const mean=data.mean===null?'자료 없음':formatNumber(data.mean)+data.unit;
  box.append(node('p','현재 목록 평균 '+mean+' · 유효 '+count(data)+' · 결측 '+formatNumber(data.without_value)+'교','metric-summary'));
  if(scope.level!=='school')appendCounts('지역별 유효 학교 수 / 집계 대상 학교 수',data.rows);
  const def=data.definition;
  if(def){
   const formula=note(def.school_formula+(def.school_denominator?' · 분모는 '+def.school_denominator:''));
   formula.dataset.metricDefinition='school';
   const divisor=data.valid?formatNumber(data.valid)+'교':'유효 학교가 없어 산출 불가';
   const average=note('기관 평균 = 유효 학교별 값의 합계 ÷ 유효 학교 수 ('+divisor+'). 결측값은 제외하고 실제 0은 포함합니다.'+(def.school_rounding?' '+def.school_rounding+'합니다. 전체 교원 합산 비율이나 설문 응답자 비율과 구분해 주세요.':''));
   average.dataset.metricDefinition='aggregate';
   box.append(formula,average);
  }
  box.append(note((def?.source||'출처 미확인')+' · 공시 기준일 '+(data.metric_source_as_of||'미확인')+' · 교원 지표는 초등 정교사 기준'),
   note('공개 학교명부 기준일 '+(data.directory_at?.slice(0,10)||'미확인')));
  if(isAdmin){
   box.append(note('행정구역은 2026년 확인된 주소 시범 자료만 포함합니다. '+formatNumber(data.address_mapped)+'교 연결, '+formatNumber(data.address_excluded)+'교 제외. 주소 조회일 '+data.address_at.slice(0,10)+'.'),
    note('교육행정 관할과 주소 기준이 다릅니다. 일반구는 소속 시에 포함하며 제주시·서귀포시는 행정시입니다. 세종은 기초자치단체 없이 전체 학교로 연결됩니다. 과거 관할이나 선거구를 나타내지 않습니다.'));
  }else{
   box.append(note('대한민국 평균은 국내 17개 시도의 유효 학교만 집계합니다. 전국 목록에는 재외학교와 분교 등이 포함될 수 있습니다. 마산·진해 조사센터는 창원교육지원청에 합산합니다.'));
  }
  return box;
 }
 const schoolTitle=school=>(school?.name||'학교')+' 비교';
 function draw(i,id,metric,year,scope,sort='name',limit=25,focus=''){
  const school=i.school(id),h=header(schoolTitle(school)),body=node('section');
  if(!school)body.append(node('p','선택 학교의 공개 명부 미확인','metric-note'));
  const y=choice(years.map(n=>[n,n+'년']),year);
  y.addEventListener('change',()=>draw(i,id,metric,Number(y.value),scope,sort,25,'year'));
  const metricSelect=choice(Object.entries(labels),metric);metricSelect.setAttribute('aria-label','비교 지표');
  metricSelect.addEventListener('change',()=>draw(i,id,metricSelect.value,year,scope,sort,25,'metric'));
  const selectors=node('div',undefined,'metric-overview-selectors');selectors.append(labelled('비교 지표',metricSelect),labelled('자료 연도',y));body.append(selectors);
  const isAdmin=scope.kind==='admin',kind=isAdmin?'admin':'edu',tabs=node('div',undefined,'metric-controls metric-tabs');
  for(const [key,label] of [['edu','교육행정'],['admin','행정구역']]){
   const b=button(label,()=>key==='admin'&&!i.adminAvailable?void openAdmin(i,id,metric,year):draw(i,id,metric,year,initial(school,key),sort,25,'kind'));b.setAttribute('aria-pressed',String(key===kind));tabs.append(b);
  }
  body.append(tabs);
  const data=rowsFor(i,metric,year,scope,sort);
  const mount=()=>{
   dialog.replaceChildren(h,body);
   if(focus!=='more')dialog.scrollTop=0;
   if(!focus)h.querySelector('button').focus({preventScroll:true});
   if(focus==='year')y.focus();
   if(focus==='metric')metricSelect.focus();
   if(focus==='kind')tabs.querySelector('[aria-pressed="true"]').focus();
  };
  if(!data){
   body.append(node('p',isAdmin&&year===2026?'주소 기반 비교 자료를 아직 불러올 수 없습니다.':year+'년 지표와 관할이 확인되지 않아 현재값으로 대체하지 않습니다.','metric-note'));
   mount();return;
  }
  const overview=isAdmin?addressOverview(i,id,metric,year):comparisonOverview(i,id,metric,year);
  if(overview)body.append(overviewCard(overview));
  if(isAdmin&&!school?.district)body.append(node('p','선택 학교의 주소 관할 미확인','metric-note'));
  body.append(sourceDetails(data,overview,scope));
  const nav=node('nav',undefined,'metric-controls');nav.setAttribute('aria-label',isAdmin?'주소 기반 행정구역 비교 범위':'교육행정 비교 범위');
  nav.append(button(isAdmin?'전국 행정구역':'전국',()=>draw(i,id,metric,year,isAdmin?{kind:'admin',level:'province'}:{level:'province'})));
  if(scope.province)nav.append(button(scope.province,()=>draw(i,id,metric,year,isAdmin?child({kind:'admin',level:'province'},scope.province):{level:'office',province:scope.province})));
  if(scope.office||scope.district)nav.append(node('strong',scope.office||scope.district));
  const home=initial(school,kind);
  if(home.level==='school'&&(scope.level!=='school'||scope.province!==home.province||(isAdmin?scope.district!==home.district:scope.office!==home.office)))nav.append(button('우리 학교 관할',()=>draw(i,id,metric,year,home)));
  const s=choice([['name','이름순'],['asc','낮은 값순'],['desc','높은 값순']],sort);
  s.addEventListener('change',()=>draw(i,id,metric,year,scope,s.value,25,'sort'));
  nav.append(labelled('정렬',s));body.append(nav);
  const list=node('ul',undefined,'metric-list'),page=comparisonPage(data.rows,limit,id,scope);
  function renderRow(row){
   const li=node('li',undefined,row.key===id?'metric-selected':''),next=child(scope,row.key);
   const name=next?button(row.label,()=>draw(i,id,metric,year,next)):scope.level==='school'&&idOK(row.key)?node('a',row.label):node('span',row.label);
   if(name.tagName==='A')name.href='school-report.html?school_id='+encodeURIComponent(row.key)+'&year='+year;
   if(row.key===id)name.setAttribute('aria-current','true');
   li.append(name,node('span',row.mean===null?'자료 없음':formatNumber(row.mean)+data.unit,'metric-value'));return li;
  }
  if(page.pinned){
   const pinnedList=node('ul',undefined,'metric-list');pinnedList.setAttribute('aria-label','선택 학교');pinnedList.append(renderRow(page.pinned));body.append(pinnedList);
  }
  for(const row of page.visible)list.append(renderRow(row));
  if(!data.rows.length)body.append(node('p','비교 자료 없음','metric-note'));
  body.append(list);
  if(data.rows.length>limit)body.append(button('더 보기 ('+limit+' / '+data.rows.length+')',()=>draw(i,id,metric,year,scope,sort,limit+25,'more'),'metric-more'));
  mount();
  if(focus==='sort')s.focus();
  if(focus==='more')list.children[limit-25]?.querySelector('button,a')?.focus();
 }
 async function open(id,metric,year,trigger){
  if(!idOK(id)||!allowed(metric)||year!==2026||typeof root.HTMLDialogElement?.prototype?.showModal!=='function')return;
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
 // Reuse the dated, validated public address groups only for the exact same directory.
 async function directoryAreas(generatedAt){
  const [directory]=await baseSources();
  if(!generatedAt||directory.generated_at!==generatedAt)return null;
  return adminIndex();
 }
 root.BeaguPublicMetricCompare=Object.freeze({linkValue,open,directoryAreas});
})(typeof window==='undefined'?null:window);
