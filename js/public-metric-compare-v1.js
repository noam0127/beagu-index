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
 function partyRowsFor(scope,metric,year,query=''){
  if(!allowed(metric)||!years.includes(year)||scope.kind!=='party')throw Error('UNSUPPORTED_METRIC');
  const as_of=scope.officeModel.checked_through;
  if(year!==Number(as_of.slice(0,4)))return null;
  const data=scope.officeModel.partyList({party_id:scope.party.party_id,role:scope.role,as_of,metric,year,region_id:scope.region_id??null});
  const term=String(query).trim().toLocaleLowerCase('ko-KR');
  return {...data,rows:data.rows.filter(r=>r.label.toLocaleLowerCase('ko-KR').includes(term))};
 }
 // Keep the selected school visible even beyond the first page, without changing the selected sort or totals.
 function comparisonPage(rows,limit,id,scope){
  const visible=rows.slice(0,limit);
  const selected=scope.level==='school'&&!visible.some(r=>r.key===id)?rows.find(r=>r.key===id):null;
  return {visible,pinned:selected??null};
 }
 if(typeof module==='object'&&module.exports){module.exports={initial,child,rowsFor,valid,partyRowsFor,comparisonPage};return;}
 if(!root?.document)return;
 const doc=root.document;
 let pending,basePending,adminPending,officePending,dialog,seq=0,opener;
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
 // Load official public history only on explicit interaction. No new protected API requests.
 function officeIndex(i){
  if(!officePending){
   const load=root.BeaguCreatePublicOfficeIndex?Promise.resolve():new Promise((resolve,reject)=>{
    const script=node('script');script.src='js/public-office-jurisdiction-v1.js?v=596-dev25-overlap3';script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('OFFICE_ENGINE_UNAVAILABLE'));};doc.head.append(script);
   });
   officePending=load.then(()=>root.fetch('data/public-office-jurisdiction-pilot-v1.json?v=596-dev25',{cache:'default'})).then(r=>{if(!r.ok)throw Error('OFFICE_DATA_UNAVAILABLE');return r.json();}).then(s=>root.BeaguCreatePublicOfficeIndex(s,i)).catch(e=>{officePending=null;throw e;});
  }
  return officePending;
 }
 function showPartyChoices(host,office,party,onPick,trigger){
  host.replaceChildren();
  const field=node('fieldset'),legend=node('legend',party.party_label+' · 비교할 직위');field.append(legend);
  const choices=node('div',undefined,'metric-controls');
  for(const [role,label] of Object.entries(office.roles))choices.append(button(label,()=>onPick(role)));
  const close=button('취소',()=>{host.replaceChildren();trigger?.focus();});choices.append(close);field.append(choices);host.append(field);choices.querySelector('button')?.focus();
 }
 // Official roles are grouped by institutional scope, not by any political judgment.
 const peopleGroups=Object.freeze([
  {key:'national',label:'국가',roles:[['president','대통령'],['education_minister','교육부 장관'],['national_education_member','국가교육위원'],['assembly_education_member','국회 교육위원']]},
  {key:'province',label:'광역',roles:[['superintendent','교육감'],['province_head','광역단체장'],['province_member','광역의원']]},
  {key:'local',label:'지역',roles:[['education_office_head','교육장'],['district_head','기초단체장'],['national_member','지역구 국회의원'],['district_member','기초의원']]}
 ]);
 // Separate known tenure records from exact-day observations; never infer a missing term.
 function renderOfficeHistory(panel,office,id,year,onParty,openGroups){
    panel.replaceChildren(node('p','기관 재임 이력 시범 · 국가 기관 및 현재 공개 명부상 지역 기관 기준. 과거 학교 관할을 뜻하지 않으며 지표와 인물의 관계를 인과적으로 해석할 수 없습니다.','metric-note'),node('p','자료는 부분적으로 확인된 기록입니다. 기록 건수는 인원수가 아니며, 미확인은 공석을 뜻하지 않습니다.','metric-note'));
    const records=office.historyForSchool(id,year),observations=office.observationsForSchool(id,year);
    for(const group of peopleGroups){
     const roleKeys=new Set(group.roles.map(r=>r[0]));
     const termCount=records.filter(x=>roleKeys.has(x.term.role)).length,observationCount=observations.filter(x=>roleKeys.has(x.role)).length;
     const details=node('details',undefined,'metric-people-group');
     details.setAttribute('data-people-group',group.key);details.open=!!openGroups[group.key];
     const summary=node('summary',group.label+' · 재임구간 '+termCount+'건 · 날짜별 확인 '+observationCount+'건');
     details.append(summary);
     for(const [role,label] of group.roles){
      const roleTerms=records.filter(x=>x.term.role===role),roleObservations=observations.filter(x=>x.role===role);
      const block=node('section',undefined,'metric-people-role');
      block.setAttribute('data-office-role',role);
      block.append(node('h4',label));
      if(!roleTerms.length&&!roleObservations.length){
       block.append(node('p','해당 연도·학교에 연결된 공식 이력 미확인','metric-note'));details.append(block);continue;
      }
      const chooser=node('div');
      if(roleTerms.length){
       block.append(node('p','재임구간 기록','metric-evidence-label'));
       const list=node('ul',undefined,'metric-office-list');
    for(const {term:t,affiliations,scope_basis} of roleTerms){
     const li=node('li'),end=t.end_exclusive?new Date(Date.parse(t.end_exclusive)-86400000).toISOString().slice(0,10):'종료 미확인';
     li.append(node('strong',t.office_label+' · '+(t.name??'공석')+(t.occupancy==='ACTING'?' (대행)':'')),node('p',t.start+' ~ '+end+' · 확인 기준 '+t.checked_at,'metric-note'));
     if(t.authority_suspended_on&&t.termination_event_on)li.append(node('p','법적 재임기간 · '+t.authority_suspended_on+' 권한행사 정지 · '+t.termination_event_on+' 파면(당일 중 종료). 권한대행은 별도 공식 확인 기록.','metric-note'));
     if(t.transition_note)li.append(node('p',t.transition_note,'metric-note'));
     const source=node('a',t.status==='REPORTED_OFFICIAL_EVENT_VERIFIED'?'취임·재임 확인 보도':'공식 출처');source.href=t.source;source.target='_blank';source.rel='noopener noreferrer';li.append(source);
     if(t.confirmation_source&&/^https:\/\/[^\s]+$/.test(t.confirmation_source)){const confirmed=node('a','추가 확인 출처');confirmed.href=t.confirmation_source;confirmed.target='_blank';confirmed.rel='noopener noreferrer';li.append(confirmed);}
     for(const a of affiliations){
      const b=button(a.party_label,()=>showPartyChoices(chooser,office,a,role=>onParty(a,role,b),b));
      const affiliationSource=node('a','소속 공식 출처');affiliationSource.href=a.source;affiliationSource.target='_blank';affiliationSource.rel='noopener noreferrer';
      li.append(b,node('p',a.start+' ~ '+(a.end_exclusive?new Date(Date.parse(a.end_exclusive)-86400000).toISOString().slice(0,10):'종료 미확인')+' · 공식 소속 확인: '+a.checked_at,'metric-note'),affiliationSource);
     }
     if(Object.hasOwn(office.roles,t.role)&&!affiliations.length)li.append(node('p','소속 정당 미확인','metric-note'));
     list.append(li);
    }
       block.append(list);
      }
      if(roleObservations.length){
       block.append(node('p','날짜별 공식 확인 · 전체 재임기간 미확인','metric-evidence-label'));
       const list=node('ul',undefined,'metric-office-list');
    for(const o of roleObservations){
     const li=node('li');li.append(node('strong',o.office_label+' · '+o.name+(o.occupancy==='ACTING'?(['president','superintendent'].includes(o.role)?' (권한대행)':' (직무대행)'):'')),node('p',o.observed_on+(o.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL'?' 공식 명단 조회 · 현재 공개 명부 지역 기준 · 전체 재임기간/법정 학교 관할 미확인':o.evidence_basis==='OFFICIAL_DATED_RECORD'?' 공식 날짜별 확인 · 현재 공개 명부 지역 기준 · 전체 재임기간/법정 학교 관할 미확인':' 공식 확인 · 전체 재임기간 미확인'),'metric-note'));
     const source=node('a','공식 출처');source.href=o.source;source.target='_blank';source.rel='noopener noreferrer';li.append(source);list.append(li);
    }
       block.append(list);
      }
      block.append(chooser);details.append(block);
     }
     panel.append(details);
    }
 }
 const peopleStates=new WeakMap();
 function syncPeople(host,id,active){
  if(!host)return;
  let ctx=peopleStates.get(host);
  if(!idOK(id)||ctx?.id!==id){
   if(ctx)ctx.generation++;
   host.replaceChildren();peopleStates.delete(host);
   if(!idOK(id))return;
   ctx={id,year:2026,metric:'student_count',generation:0,mounted:false,active:false,openGroups:{national:false,province:true,local:true}};
   peopleStates.set(host,ctx);
  }
  ctx.active=!!active;
  if(!active||ctx.mounted)return;
  ctx.mounted=true;
  const title=node('h3','우리 교육을 만드는 사람들');
  const year=choice(years.map(n=>[n,n+'년']),ctx.year),metric=choice(Object.entries(labels),ctx.metric);
  const controls=node('div',undefined,'metric-controls');
  controls.append(labelled('자료 연도',year),labelled('정당별 비교 지표',metric));
  const panel=node('div');host.replaceChildren(title,controls,panel);
  metric.addEventListener('change',()=>{ctx.metric=metric.value;});
  async function refresh(){
   const generation=++ctx.generation,selected=ctx.year;
   const current=()=>peopleStates.get(host)===ctx&&ctx.generation===generation&&host.isConnected;
   // Native <details> toggles its open property immediately but dispatches toggle asynchronously.
   // Capture the live groups before removing them; a rapid year change must not lose that state.
   // During an overlapping refresh there are no details, so retain the last captured choices.
   for(const detail of panel.children){
    const key=detail.getAttribute('data-people-group');
    if(detail.tagName==='DETAILS'&&Object.hasOwn(ctx.openGroups,key))ctx.openGroups[key]=!!detail.open;
   }
   panel.replaceChildren(node('p','공식 공개 이력 확인 중','metric-note'));
   try{
    const i=await index(),office=await officeIndex(i);
    if(!current())return;
    if(!i.school(id)){panel.replaceChildren(node('p','공개 명부에서 학교를 확인하지 못했습니다.','metric-note'));return;}
    renderOfficeHistory(panel,office,id,selected,(party,role,trigger)=>{
     if(!current()||!ctx.active||!allowed(ctx.metric))return;
     setup();opener=trigger;++seq;
     if(!dialog.open)dialog.showModal();
     draw(i,id,ctx.metric,selected,{kind:'party',level:'region',party,role,officeModel:office,returnScope:initial(i.school(id))});
    },ctx.openGroups);
   }catch{
    if(current())panel.replaceChildren(node('p','공식 이력을 불러오지 못했습니다.','metric-note'),button('다시 시도',refresh));
   }
  }
  year.addEventListener('change',()=>{ctx.year=Number(year.value);void refresh();});
  void refresh();
 }
 function draw(i,id,metric,year,scope,sort='name',query='',limit=25,focus=''){
  const school=i.school(id),h=header(labels[metric]+' · 지역 및 학교별 비교'),body=node('section');
  body.append(node('p',school?.name||'선택 학교의 공개 명부 미확인','metric-note'));
  const y=choice(years.map(n=>[n,n+'년']),year);
  y.addEventListener('change',()=>draw(i,id,metric,Number(y.value),scope,sort,query,25,'year'));body.append(labelled('자료 연도',y));
  const isParty=scope.kind==='party',isAdmin=scope.kind==='admin',kind=isParty?'party':isAdmin?'admin':'edu',tabs=node('div',undefined,'metric-controls');
  for(const [key,label] of [['edu','교육행정'],['admin','행정구역']]){
   const b=button(label,()=>key==='admin'&&!i.adminAvailable?void openAdmin(i,id,metric,year):draw(i,id,metric,year,initial(school,key),sort,'',25));b.setAttribute('aria-pressed',String(key===kind));tabs.append(b);
  }
  body.append(tabs,node('p','교육행정과 주소 기반 행정구역은 별도 기준입니다. 행정구역은 2026년 확인된 주소 시범 자료만 포함합니다.','metric-note'));
  if(isAdmin&&!school?.district)body.append(node('p','선택 학교의 주소 관할 미확인 · 주소가 확인된 지역만 비교할 수 있습니다.','metric-note'));
  const nav=node('nav',undefined,'metric-controls');nav.setAttribute('aria-label',isParty?'정당별 관할 비교 범위':isAdmin?'주소 기반 행정구역 비교 범위':'교육행정 비교 범위');
  if(isParty){
   nav.append(button('기존 지역 비교',()=>draw(i,id,metric,year,scope.returnScope||initial(school))));
   nav.append(button(scope.party.party_label+' · '+scope.officeModel.roles[scope.role],()=>draw(i,id,metric,year,{...scope,level:'region',region_id:null})));
   if(scope.region_id)nav.append(node('strong',scope.region_label));
   body.append(nav);
  }else{
  nav.append(button(isAdmin?'전국 행정구역':'전국',()=>draw(i,id,metric,year,isAdmin?{kind:'admin',level:'province'}:{level:'province'})));
  if(scope.province)nav.append(button(scope.province,()=>draw(i,id,metric,year,isAdmin?child({kind:'admin',level:'province'},scope.province):{level:'office',province:scope.province})));
  if(scope.office||scope.district)nav.append(node('strong',scope.office||scope.district));
  const home=initial(school,kind);
  if(home.level==='school'&&(scope.level!=='school'||scope.province!==home.province||(isAdmin?scope.district!==home.district:scope.office!==home.office)))nav.append(button('우리 학교 관할',()=>draw(i,id,metric,year,home)));
  body.append(nav);
  }
  let data;
  if(isParty){
   try{data=partyRowsFor(scope,metric,year,query);}catch{data=null;}
  }else data=rowsFor(i,metric,year,scope,sort,query);
  if(!data){body.append(node('p',isAdmin&&year===2026?'주소 기반 비교 자료를 아직 불러올 수 없습니다. 교육행정 비교는 계속 이용할 수 있습니다.':'해당 연도의 검증된 지표·관할 자료가 아직 연결되지 않았습니다. 현재값으로 대체하지 않습니다.','metric-note'));dialog.replaceChildren(h,body);if(focus==='year')y.focus();return;}
  const fmt=v=>v===null?'자료 없음':v.toLocaleString('ko-KR',{maximumFractionDigits:2})+data.unit;
  if(isAdmin)body.append(node('p',(data.address_scope==='PILOT_PARTIAL'?'주소 기반 시범 자료 · 전국 집계 아님. ':'주소 확인 학교만 포함. ')+'명부 '+data.address_mapped+'교 연결, '+data.address_excluded+'교 미연결/제외.','metric-note'));
  body.append(node('p','학교별 동일 가중 평균 '+fmt(data.mean)+' · 유효 '+data.valid+' / '+(isParty?'검증 관할 학교 ':isAdmin?'주소 확인 ':'명부 ')+data.total,'metric-summary'));
  const definition=data.definition;
  body.append(node('p','자료 없음 '+data.without_value+'교 · 출처 '+(definition?.source||'미확인')+' · 값 기준연도 '+(data.metric_source_year===null?'미확인':data.metric_source_year+'년')+' · 정확한 공시 기준일 '+(data.metric_source_as_of||'미확인'),'metric-note'));
  if(definition){
   const formula=node('p','학교별 산식: '+definition.school_formula+(definition.school_denominator?' · 학교별 분모: '+definition.school_denominator:'')+'.','metric-note');
   formula.setAttribute('data-metric-definition','school');
   const meanNote=node('p','기관 평균 = 유효 학교별 값의 합계 ÷ 유효 학교 수'+(data.valid?' ('+data.valid+'교)':' (유효 학교 없음, 평균 없음)')+'. 결측 제외, 실제 0 포함.'+(definition.school_rounding?' '+definition.school_rounding+'. 전체 교원 합산 비율이나 설문 응답자 비율이 아닙니다.':''),'metric-note');
   meanNote.setAttribute('data-metric-definition','aggregate');
   body.append(formula,meanNote);
  }
  if(isParty)body.append(node('p','관할 확인 시범 · 전국 전체 자료가 아닙니다. 정당·선거구 확인 기준 '+data.as_of+' · 확인 정당 직위 '+data.verified_party_seats+'석 · 소속 미확인 '+data.unknown_affiliation+'석 · 해당 날짜 재임 미확인 '+data.unconfirmed_term_seats+'석 · 관할 미확인 '+data.missing_boundary+'석 · 다른 정당 관할 미확인 '+data.other_party_missing_boundary+'석 · 공석 '+data.vacant_seats+'석 · 대행 '+data.acting_seats+'석 · 같은 정당 관할 내 중복 학교 포함 '+data.overlap_school_memberships+'회 제거. 다른 정당의 확인된 관할과 중첩 '+data.cross_party_overlap_school_count+'교(부분 확인). 정당별 관할은 배타적이지 않으며 미확인 관할이 있어 중첩 0도 전체 중첩 없음의 뜻이 아닙니다. 인물·정당의 평가, 순위 또는 인과관계가 아닙니다.','metric-note'));
  const controls=node('div',undefined,'metric-controls'),q=node('input');q.type='search';q.value=query;q.placeholder=scope.level==='school'?'학교명':'기관명';
  const s=choice([['name','이름순'],['asc','낮은 값순'],['desc','높은 값순']],sort);
  const search=()=>draw(i,id,metric,year,scope,sort,q.value,25,'search');
  q.addEventListener('change',search);q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search();}});
  s.addEventListener('change',()=>draw(i,id,metric,year,scope,s.value,query,25,'sort'));
  controls.append(labelled('검색',q));if(!isParty)controls.append(labelled('정렬',s));body.append(controls);
  const list=node('ul',undefined,'metric-list'),page=comparisonPage(data.rows,limit,id,scope);
  function renderRow(row){
   const li=node('li',undefined,row.key===id?'metric-selected':''),next=isParty?(scope.level==='region'?{...scope,level:'school',region_id:row.key,region_label:row.label}:null):child(scope,row.key);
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
  if(!data.rows.length)body.append(node('p',isParty&&!query?'검증된 관할 자료 없음':'검색 결과 없음','metric-note'));
  body.append(list);
  if(data.rows.length>limit)body.append(button('더 보기 ('+Math.min(limit,data.rows.length)+' / '+data.rows.length+')',()=>draw(i,id,metric,year,scope,sort,query,limit+25,'more'),'metric-more'));
  if(isParty)body.append(node('p','자료: 2026 학교알리미 공개 기본정보 · 공식 확인된 정당 소속 및 관할 학교만 포함. 동일 학교는 전체 평균에서 한 번만 반영. 결측 제외, 0 포함.','metric-note'));else body.append(node('p','출처: 2026 학교알리미 기반 공개 기본정보 및 공개 학교명부. 명부 기준일: '+(data.directory_at||'미확인')+'. '+(isAdmin?'공개 학교주소 조회일: '+data.address_at+'. 주소 확인된 지역만 비교합니다. 일반구는 소속 시에 포함하며, 제주시·서귀포시는 기초자치단체가 아닌 행정시입니다. 세종은 기초자치단체 없이 전체 학교로 연결됩니다. 2026년 12월 주소 기준이며 과거 관할 또는 선거구와 동일하지 않습니다.':'전국은 공개 명부 범위(분교·재외 등 포함 가능)이며 국내 모집단과 다릅니다. 창원 조사센터는 창원교육지원청에 합산합니다.')+' 교원 지표는 초등 정교사 기준. 결측 제외, 0 포함.','metric-note'));
  dialog.replaceChildren(h,body);
  if(focus==='year')y.focus();if(focus==='search')q.focus();if(focus==='sort')s.focus();if(focus==='more')dialog.querySelector('.metric-more')?.focus();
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
 root.BeaguPublicMetricCompare=Object.freeze({linkValue,syncPeople});
})(typeof window==='undefined'?null:window);
