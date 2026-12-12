'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('../js/public-metric-drilldown-v1.js');
const {initial,child,rowsFor,valid}=require('../js/public-metric-compare-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const i=create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'));
const id='7832070',school=i.school(id),scope=initial(school),data=rowsFor(i,'student_count',2026,scope,'desc');
assert.equal(scope.level,'school');assert.equal(data.total,37);assert.equal(data.valid,37);assert.ok(Math.abs(data.mean-204.16216216216216)<1e-9);assert.equal(data.rows.find(r=>r.key===id).mean,901);
assert.equal(rowsFor(i,'student_count',2026,scope,'name','유천').rows.length,1);
assert.equal(rowsFor(i,'student_count',2025,scope),null);assert.throws(()=>rowsFor(i,'private_answers',2026,scope));
assert.equal(valid('student_count',0),true);assert.equal(valid('male_teacher_ratio',101),false);
assert.equal(child({level:'province'},null),null);assert.deepEqual(child({level:'province'},school.province),{level:'office',province:school.province});assert.deepEqual(child({level:'office',province:school.province},school.office),scope);
for(const p of ['search.html','search-lv1.html'])assert.match(fs.readFileSync(p,'utf8'),/public-metric-compare-v1\.js\?v=596-people5-live13432-hold7/);
assert.match(fs.readFileSync('school-report.html','utf8'),/public-metric-compare-v1\.js\?v=596-people5-live13432-hold7/);
console.log('PASS: #596 public basics drilldown, school scope, year/metric fail-closed, route wiring');

assert.equal(rowsFor(i,'student_count',2026,{kind:'admin',level:'province'}),null);
const client=fs.readFileSync('js/public-metric-compare-v1.js','utf8');
assert.match(client,/public-school-address-groups-v1\.json/);
assert.ok(client.includes('js/public-office-jurisdiction-v1.js?v=596-dev25-overlap4'));
assert.match(client,/\['admin','행정구역'\]/);
assert.match(client,/행정구역은 2026년 확인된 주소 시범 자료만 포함/);
const address=read('data/public-school-address-groups-v1.json');
const ai=create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'),address);
const admin=initial(ai.school(id),'admin');
assert.deepEqual(admin,{kind:'admin',level:'school',province:'강원특별자치도',district:'강릉시'});
const gangneung=rowsFor(ai,'student_count',2026,admin,'desc');
assert.equal(gangneung.total,37);assert.equal(gangneung.valid,37);assert.ok(Math.abs(gangneung.mean-204.16216216216216)<1e-9);
assert.equal(gangneung.rows.find(r=>r.key===id).mean,901);
const all=rowsFor(ai,'student_count',2026,{kind:'admin',level:'province'});
assert.equal(all.address_mapped,6330);assert.equal(all.address_excluded,39);assert.equal(all.valid,6276);assert.equal(all.address_scope,'PILOT_PARTIAL');
assert.equal(rowsFor(ai,'student_count',2025,admin),null);
assert.throws(()=>rowsFor(ai,'private_answers',2026,admin));
assert.throws(()=>create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'),{...address,directory_generated_at:'mismatch'}));
assert.equal(rowsFor(ai,'student_count',2026,{kind:'admin',level:'school',province:'강원특별자치도',district:'속초시'}).total,12);
assert.equal(rowsFor(ai,'student_count',2026,{kind:'admin',level:'school',province:'강원특별자치도',district:'양양군'}).total,15);
assert.deepEqual(child({kind:'admin',level:'province'},'세종특별자치시'),{kind:'admin',level:'school',province:'세종특별자치시',district:'기초자치단체 없음 · 전체 학교'});

// Independent arithmetic audit: compare the existing engine with raw public count columns.
const directory=read('data/public-compare-school-directory-v1.json'),basics=read('data/public-school-basics-2026-v1.json');
const addressIds=new Map(address.groups.flatMap(([p,d,ids])=>ids.map(id=>[id,[p,d]])));
const rawById=new Map(basics.rows.map(row=>[row[0],row]));
const metricKeys=['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio'];
const schoolRaw=(row,key)=>{if(!row)return null;const [,n,t,m,s]=row;return key==='student_count'?n:key==='teacher_total'?t:Math.round((key==='male_teacher_ratio'?m:s)*10000/t)/100;};
const arithmeticMean=vs=>vs.length?vs.reduce((a,b)=>a+b,0)/vs.length:null;
for(const key of metricKeys){
 const def=ai.definition(key,2026);
 assert.ok(Object.isFrozen(def));assert.equal(def.source_year,2026);assert.equal(def.source_as_of,null);
 assert.equal(def.source,'학교알리미 2026');
 assert.equal(def.school_denominator,key.endsWith('_ratio')?'해당 학교의 초등 정교사 수':null);
 assert.equal(ai.definition(key,2025),null);
 for(const kind of ['edu','admin']){
  const home=initial(ai.school(id),kind);
  const scopes=kind==='edu'?[{level:'province'},{level:'office',province:home.province},home]:[{kind,level:'province'},{kind,level:'district',province:home.province},home];
  for(const scope of scopes){
   const roster=directory.rows.filter(([sid,,p,o])=>{
    if(kind==='admin'){const loc=addressIds.get(sid);return !!loc&&(!scope.province||loc[0]===scope.province)&&(!scope.district||loc[1]===scope.district);}
    return (!scope.province||p===scope.province)&&(!scope.office||o===scope.office);
   });
   const values=roster.map(row=>schoolRaw(rawById.get(row[0]),key)).filter(v=>v!==null);
   const result=rowsFor(ai,key,2026,scope);
   assert.equal(result.total,roster.length);assert.equal(result.valid,values.length);
   assert.equal(result.without_value,roster.length-values.length);
   assert.equal(result.definition,def);assert.equal(result.unit,def.unit);
   assert.ok(Math.abs(result.mean-arithmeticMean(values))<1e-8);
  }
 }
 assert.equal(ai.value(id,key,2026),schoolRaw(rawById.get(id),key));
}
assert.equal(ai.definition('beagu_percentile',2025),null);
assert.throws(()=>ai.definition('private_answers',2026));
const directoryIds=new Set(directory.rows.map(d=>d[0]));
const allRaw=basics.rows.filter(row=>directoryIds.has(row[0]));
for(const [key,column] of [['male_teacher_ratio',3],['second_grade_teacher_ratio',4]]){
 const pooled=allRaw.reduce((sum,row)=>sum+row[column],0)/allRaw.reduce((sum,row)=>sum+row[2],0)*100;
 const schoolMean=rowsFor(ai,key,2026,{level:'province'}).mean;
 assert.ok(Math.abs(schoolMean-pooled)>0.01,'school mean must not be pooled teacher percentage');
}
console.log('PASS: #596 public formula metadata and independent raw arithmetic, 4 metrics x 2 hierarchies x 3 scopes');

(async()=>{
 const html=fs.readFileSync('school-report.html','utf8');
 assert.match(html,/AI 상담<\/a><a href="#reportSimilarSchools" hidden>닮은 학교<\/a><a href="#reportEducationPeople" hidden>우리 교육을 만드는 사람들/);
 const nav=html.match(/<nav[^>]*id="reportDetailJumps"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.deepEqual([...nav.matchAll(/href="(#[^"]+)"/g)].map(m=>m[1]),["#reportSchoolBasics","#reportHistory","#schoolAiTools","#reportSimilarSchools","#reportEducationPeople"]);
 assert.match(html,/id="reportDetailJumps" data-detail-rail="navigation"/);
 assert.match(html,/\x27#reportSimilarSchools\x27:\x27similar\x27/);
 assert.match(html,/window\.BeaguDetailRails\?\.sync\(jumps\)/);
 assert.match(html,/similarJump\.hidden=\$\(\x27reportSimilarSchools\x27\)\.hidden/);
 assert.match(html,/link\.hidden=!id\|\|!ready/);
 assert.match(html,/'#reportEducationPeople':'people'/);
 assert.match(html,/typeof api\?\.syncPeople===\x27function\x27/);
 assert.match(html,/if\(ready\)api\.syncPeople\(/);
 const source=fs.readFileSync('js/public-metric-compare-v1.js','utf8');
 assert.doesNotMatch(source,/officePanel\(/);
 const paths=['data/public-compare-school-directory-v1.json','data/public-school-basics-2026-v1.json','data/public-lv0-percentiles-v1.2.json','data/public-office-jurisdiction-pilot-v1.json'];
 const addressPath='data/public-school-address-groups-v1.json';
 const data=Object.fromEntries([...paths,addressPath].map(p=>[p,read(p)])),calls=[];let failAddress=true;
 class N{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.listeners={};this._text='';this.isConnected=true;this.value='';}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join(' ');}
  append(...nodes){this.children.push(...nodes);if(this.tagName==='SELECT'){const s=this.children.find(n=>n.selected);if(s)this.value=s.value;}}
  replaceChildren(...nodes){this._text='';this.children=nodes;}
  setAttribute(k,v){this.attributes[k]=v;}
  getAttribute(k){return this.attributes[k];}
  addEventListener(k,f){this.listeners[k]=f;}
  focus(){}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners.close?.();}
  querySelector(q){return this.children.find(n=>n.tagName.toLowerCase()===q)||null;}
 }
 const doc={createElement:t=>new N(t),head:new N('head'),body:new N('body')};
 const root={document:doc,HTMLDialogElement:N,fetch:async url=>{calls.push(url);const p=url.split('?')[0],d=data[p];return {ok:!!d&&!(p===addressPath&&failAddress),json:async()=>d};}};
 for(const p of ['js/public-metric-drilldown-v1.js','js/public-office-jurisdiction-v1.js','js/public-metric-compare-v1.js'])new Function('window','module',fs.readFileSync(p,'utf8'))(root,undefined);
 const api=root.BeaguPublicMetricCompare,host=new N('div');
 const flush=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
 const deep=(n,tag)=>[...(n.tagName===tag?[n]:[]),...n.children.flatMap(c=>deep(c,tag))];
 api.syncPeople(host,'7832070',false);assert.equal(calls.length,0);
 api.syncPeople(host,'7832070',true);await flush();
 assert.match(host.textContent,/강삼영/);assert.match(host.textContent,/강장혁/);assert.match(host.textContent,/김기현/);
 assert.match(host.textContent,/현재 공개 명부상/);assert.ok(deep(host,'A').every(a=>a.href.startsWith('https://')));
 const getGroups=()=>deep(host,'DETAILS');
 const groups=getGroups();
 assert.deepEqual(groups.map(g=>g.getAttribute('data-people-group')),['national','province','local']);
 assert.deepEqual(groups.map(g=>g.open),[false,true,true]);
 const roles=groups.flatMap(g=>deep(g,'SECTION').map(n=>n.getAttribute('data-office-role')));
 assert.deepEqual(roles,['president','education_minister','national_education_member','assembly_education_member','superintendent','province_head','province_member','education_office_head','district_head','national_member','district_member']);
 assert.match(groups[1].textContent,/강삼영/);assert.doesNotMatch(groups[0].textContent,/강삼영/);assert.doesNotMatch(groups[2].textContent,/강삼영/);
 assert.match(groups[2].textContent,/강장혁/);assert.doesNotMatch(groups[1].textContent,/강장혁/);
 assert.match(groups[1].textContent,/우상호/);
 assert.match(groups[0].textContent,/날짜별 공식 확인/);
 assert.match(groups[2].textContent,/지역구 국회의원.*공식 이력 미확인/);
 assert.match(host.textContent,/기록 건수는 인원수가 아니며, 미확인은 공석을 뜻하지 않습니다/);
 assert.match(groups[1].textContent,/재임구간 기록/);
 // Native toggle events may still be queued when the year changes. Do not deliver them here.
 groups[0].open=true;
 groups[1].open=false;
 assert.equal(calls.length,4);assert.ok(calls.every(u=>paths.includes(u.split('?')[0])));
 const select=deep(host,'SELECT')[0];select.value='2024';select.listeners.change();await flush();
 assert.match(host.textContent,/정태범/);assert.match(host.textContent,/김기현/);assert.doesNotMatch(host.textContent,/강장혁/);assert.equal(calls.length,4);
 assert.deepEqual(getGroups().map(g=>g.open),[true,false,true]);
 assert.match(getGroups()[2].textContent,/정태범/);assert.match(getGroups()[2].textContent,/김기현/);
 assert.doesNotMatch(getGroups()[1].textContent,/김기현/);
 // Two refreshes in the same task must keep the latest real disclosure state.
 const currentGroups=getGroups();
 currentGroups[0].open=false;currentGroups[1].open=true;currentGroups[2].open=false;
 select.value='2025';select.listeners.change();select.value='2024';select.listeners.change();await flush();
 assert.deepEqual(getGroups().map(g=>g.open),[false,true,false]);
 assert.match(getGroups()[2].textContent,/정태범/);assert.doesNotMatch(host.textContent,/강장혁/);
 assert.equal(calls.length,4);
 api.syncPeople(host,'7832070',false);api.syncPeople(host,'7832070',true);await flush();assert.equal(calls.length,4);assert.match(host.textContent,/정태범/);
 api.syncPeople(host,'7832055',true);await flush();assert.match(host.textContent,/강장혁/);assert.equal(calls.length,4);
 assert.deepEqual(getGroups().map(g=>g.open),[false,true,true]);
 api.syncPeople(host,'',false);assert.equal(host.textContent,'');
 api.syncPeople(host,'ZZZZZZZ',true);await flush();assert.match(host.textContent,/공개 명부에서 학교를 확인하지 못했습니다/);
 api.syncPeople(host,'7832070',true);api.syncPeople(host,'',false);await flush();assert.equal(host.textContent,'');
 console.log('PASS: #596 separate public people panel, source links, year, lazy shared data, stale school response');
 const value=new N('span');value.textContent='901명';
 assert.equal(api.linkValue(value,id,'student_count',2026,901),true);
 deep(value,'BUTTON')[0].listeners.click();await flush();
 const dialog=deep(doc.body,'DIALOG')[0],click=text=>{const b=deep(dialog,'BUTTON').find(n=>n.textContent===text);assert.ok(b,'button '+text);b.listeners.click();};
 assert.match(dialog.textContent,/204.16명/);assert.equal(calls.length,4);
 assert.match(dialog.textContent,/학교별 산식: 학교별 재학생 수/);
 assert.match(dialog.textContent,/유효 학교 수 \(37교\)/);
 assert.match(dialog.textContent,/결측 제외, 실제 0 포함/);
 click('행정구역');await flush();assert.match(dialog.textContent,/주소 자료를 불러오거나 검증하지 못했습니다/);assert.equal(calls.length,5);
 click('교육행정으로 돌아가기');assert.match(dialog.textContent,/204.16명/);
 failAddress=false;click('행정구역');await flush();
 assert.match(dialog.textContent,/강릉시/);assert.match(dialog.textContent,/204.16명/);assert.match(dialog.textContent,/전국 집계 아님/);assert.match(dialog.textContent,/6330교 연결, 39교/);
 assert.equal(calls.length,6);assert.equal(calls.filter(u=>u.startsWith(addressPath)).length,2);
 click('전국 행정구역');assert.match(dialog.textContent,/강원특별자치도/);click('강원특별자치도');assert.match(dialog.textContent,/속초시/);assert.match(dialog.textContent,/양양군/);
 click('강릉시');assert.match(dialog.textContent,/유천초등학교/);assert.match(dialog.textContent,/901명/);
 click('교육행정');assert.match(dialog.textContent,/교육지원청/);click('행정구역');assert.match(dialog.textContent,/강릉시/);assert.equal(calls.length,6);
 const y=deep(dialog,'SELECT')[0];y.value='2025';y.listeners.change();assert.match(dialog.textContent,/현재값으로 대체하지 않습니다/);assert.doesNotMatch(dialog.textContent,/901명/);
 assert.doesNotMatch(dialog.textContent,/학교별 산식/);
 const ratioValue=new N('span');ratioValue.textContent='18.64%';
 assert.equal(api.linkValue(ratioValue,id,'male_teacher_ratio',2026,18.64),true);
 deep(ratioValue,'BUTTON')[0].listeners.click();await flush();
 assert.match(dialog.textContent,/남성 초등 정교사 수 ÷ 초등 정교사 수 × 100/);
 assert.match(dialog.textContent,/학교별 분모: 해당 학교의 초등 정교사 수/);
 assert.match(dialog.textContent,/소수 둘째 자리까지 반올림한 뒤 평균/);
 assert.match(dialog.textContent,/전체 교원 합산 비율이나 설문 응답자 비율이 아닙니다/);
 assert.equal(calls.length,6);
 console.log('PASS: #596 isolated address drilldown, lazy fetch, retry, 2025 fail-closed');
})().catch(e=>{console.error(e);process.exitCode=1;});

/* #596: synthetic elected-seat fixture only. Never treat these identifiers as real party data. */
{
 const createOffice=require('../js/public-office-jurisdiction-v1.js');
 const through='2026-12-09',src='https://example.invalid/synthetic',a='7832070',b='7832055',c='TEST001';
 const vals=new Map([[a,0],[b,12],[c,null]]);
 const mock={school:key=>vals.has(key)?{name:key}:null,value:key=>vals.get(key),metrics:{student_count:'명'},definition:(key,year)=>i.definition(key,year)};
 const terms=['one','two','three','four','unknown','unmapped'].map(s=>({id:s,seat_id:s,role:'district_member',name:'fixture '+s,office_label:'fixture',start:'2026-07-01',end_exclusive:null,occupancy:'INCUMBENT',status:'OFFICIAL_VERIFIED',source:src,checked_at:through}));
 terms.push({...terms[0],id:'stale',seat_id:'stale',checked_at:'2026-12-08'}, {...terms[0],id:'vacant',seat_id:'vacant',name:null,occupancy:'VACANT'}, {...terms[0],id:'acting',seat_id:'acting',occupancy:'ACTING'});
 const affiliations=terms.filter(t=>t.id!=='unknown'&&t.occupancy==='INCUMBENT').map(t=>({term_id:t.id,party_id:['one','two','three'].includes(t.id)?'fixture-a':'fixture-b',party_label:'fixture only',start:'2026-07-01',end_exclusive:null,status:'OFFICIAL_MEMBERSHIP_VERIFIED',source:src,checked_at:through}));
 const bounds=[['one','r1',[a,b]],['two','r1',[a,b]],['three','r2',[a,c]],['four','r3',[b,c]]].map(([seat_id,region_id,school_ids])=>({seat_id,region_id,region_label:region_id,school_ids,as_of:through,checked_at:through,status:'OFFICIAL_BOUNDARY_SCHOOL_MAP_VERIFIED',source:src}));
 const model=createOffice({schema_version:1,scope:'PILOT_PARTIAL',checked_through:through,terms,affiliations,boundaries:bounds},mock);
 const request={party_id:'fixture-a',role:'district_member',as_of:through,metric:'student_count',year:2026};
 const result=model.partyList(request);
 assert.equal(result.total,3);assert.equal(result.valid,2);assert.equal(result.mean,6);
 assert.equal(result.without_value,1);assert.equal(result.metric_source_year,2026);assert.equal(result.metric_source_as_of,null);assert.equal(result.definition.source,'학교알리미 2026');
 assert.equal(result.rows.find(r=>r.key==='r1').without_value,0);assert.equal(result.rows.find(r=>r.key==='r2').without_value,1);
 assert.equal(result.overlap_school_memberships,3);assert.equal(result.cross_region_overlap,1);
 assert.equal(result.cross_party_overlap_school_count,2);assert.equal(result.other_party_missing_boundary,1);
 assert.equal(result.unknown_affiliation,1);assert.equal(result.coverage_complete,false);
 assert.equal(result.unconfirmed_term_seats,1);assert.equal(result.possible_role_seats,9);assert.equal(result.known_role_seats,8);
 assert.equal(result.vacant_seats,1);assert.equal(result.acting_seats,1);
 assert.equal(result.possible_role_seats,result.known_role_seats+result.unconfirmed_term_seats);
 const one=model.partyList({...request,region_id:'r1'});
 assert.equal(one.total,2);assert.equal(one.cross_party_overlap_school_count,1);
 assert.equal(one.rows.length,2);assert.equal(one.mean,6);assert.equal(one.without_value,0);
 const other=model.partyList({...request,party_id:'fixture-b'});
 assert.equal(other.total,2);assert.equal(other.valid,1);assert.equal(other.mean,12);assert.equal(other.without_value,1);
 const otherSchools=model.partyList({...request,party_id:'fixture-b',region_id:'r3'});assert.equal(otherSchools.rows.find(r=>r.key===c).without_value,1);assert.equal(otherSchools.rows.find(r=>r.key===b).without_value,0);
 assert.equal(other.cross_party_overlap_school_count,2);assert.equal(other.missing_boundary,1);
 const empty=model.partyList({...request,party_id:'fixture-not-present'});
 assert.equal(empty.mean,null);assert.equal(empty.total,0);assert.equal(empty.coverage_complete,false);assert.equal(empty.without_value,0);
 assert.throws(()=>model.partyList({...request,metric:'private_answers'}));
 assert.throws(()=>model.partyList({...request,year:2025}));
 assert.throws(()=>model.partyList({...request,as_of:'2026-12-10'}));
 // Same legal region on the same date/role is independent of the seat and party.
 // Never silently union contradictory school maps or substitute a smaller map.
 const openFixture=(boundaries,termsOverride=terms)=>createOffice({schema_version:1,scope:'PILOT_PARTIAL',checked_through:through,terms:termsOverride,affiliations,boundaries},mock);
 const replaceBound=(seat_id,patch)=>bounds.map(b=>b.seat_id===seat_id?{...b,...patch}:b);
 assert.throws(()=>openFixture(replaceBound('two',{school_ids:[a,c]})),/CONFLICTING_ELECTORAL_REGION_MAP/);
 assert.throws(()=>openFixture(replaceBound('two',{school_ids:[a]})),/CONFLICTING_ELECTORAL_REGION_MAP/);
 assert.throws(()=>openFixture(replaceBound('two',{region_label:'inconsistent fixture'})),/CONFLICTING_ELECTORAL_REGION_MAP/);
 assert.throws(()=>openFixture(replaceBound('four',{region_id:'r1',region_label:'r1'})),/CONFLICTING_ELECTORAL_REGION_MAP/);
 assert.deepEqual(openFixture(replaceBound('two',{school_ids:[b,a]})).partyList(request),result);
 const crossParty=openFixture(replaceBound('four',{region_id:'r1',region_label:'r1',school_ids:[b,a]})).partyList(request);
 assert.equal(crossParty.cross_party_overlap_school_count,2);
 assert.equal(crossParty.total,3);
 assert.deepEqual(openFixture([...bounds,{...bounds[0],as_of:'2026-12-08',school_ids:[a,c]}]).partyList(request),result);
 const distinctRoles=openFixture(replaceBound('four',{region_id:'r1',region_label:'r1'}),terms.map(t=>t.id==='four'?{...t,role:'province_member'}:t));
 assert.equal(distinctRoles.partyList(request).cross_party_overlap_school_count,0);
 assert.equal(distinctRoles.partyList({...request,party_id:'fixture-b',role:'province_member'}).total,2);
 console.log('PASS: #596 same-region same-date same-role map identity across seats and parties; dated/role differences allowed');
 // A current school directory province/education office is not a dated electoral map.
 const scoped=(role,office,boundaries=[])=>createOffice({schema_version:1,scope:'PILOT_PARTIAL',checked_through:through,terms:[{...terms[0],role}],affiliations:[affiliations[0]],boundaries,seat_scopes:[{seat_id:'one',province:'강원',office}]},mock);
 for(const role of ['national_member','province_member','district_member','district_head']){
   assert.throws(()=>scoped(role,null),/UNVERIFIED_ELECTORAL_SCOPE/);
   assert.throws(()=>scoped(role,'강릉교육지원청'),/UNVERIFIED_ELECTORAL_SCOPE/);
   // Even one verified date cannot authorize the undated directory shortcut.
   assert.throws(()=>scoped(role,null,[bounds[0]]),/UNVERIFIED_ELECTORAL_SCOPE/);
 }
 assert.equal(scoped('province_head',null).checked_through,through);
 const actual=createOffice(read('data/public-office-jurisdiction-pilot-v1.json'),i);
 const partial=actual.partyList({...request,party_id:'fixture-not-present'});
 assert.equal(partial.total,0);assert.equal(partial.mean,null);assert.equal(partial.coverage_complete,false);assert.equal(partial.without_value,0);assert.equal(partial.definition.source,'학교알리미 2026');
 console.log('PASS: #596 synthetic overlapping seats, nonexclusive parties, missing affiliations and school-weighted zero/null semantics');
}

/* #596: reject malformed public projection before any new list is available.
 * These synthetic extra fields are never part of the real data files. */
{
 const d=read('data/public-compare-school-directory-v1.json'),b=read('data/public-school-basics-2026-v1.json'),h=read('data/public-lv0-percentiles-v1.2.json'),a=read('data/public-school-address-groups-v1.json');
 const check=a=>create(d,b,h,a),copy=x=>JSON.parse(JSON.stringify(x));
 const loaded=check(a);
 assert.equal(loaded.adminAvailable,true);
 assert.equal(loaded.school('7832070').district,'강릉시');
 const actual=loaded.list({metric:'student_count',year:2026,kind:'admin',level:'province'});
 assert.equal(actual.address_mapped,6330);assert.equal(actual.address_excluded,39);
 assert.equal(a.coverage.reduce((sum,row)=>sum+row.mapped_directory_count,0),actual.address_mapped);
 assert.equal(a.coverage.reduce((sum,row)=>sum+row.source_count,0),6331);
 assert.throws(()=>check({...a,private_answers:[]}),/INVALID_ADMIN_SNAPSHOT/);
 assert.throws(()=>check({...a,scope:'NATIONAL_VERIFIED'}),/INVALID_ADMIN_SNAPSHOT/);
 assert.throws(()=>check({...a,retrieved_at:'2026-02-30 01:00:00+00'}),/INVALID_ADMIN_SNAPSHOT/);
 assert.throws(()=>check({...a,retrievals:[...a.retrievals,'2026-12-10T00:00:00Z']}),/INVALID_ADMIN_SNAPSHOT/);
 assert.throws(()=>check({...a,retrievals:[]}),/INVALID_ADMIN_SNAPSHOT/);
 assert.throws(()=>check({...a,coverage:a.coverage.slice(1)}),/INVALID_ADMIN_COVERAGE/);
 assert.throws(()=>check({...a,coverage:[...a.coverage,a.coverage[0]]}),/INVALID_ADMIN_COVERAGE/);
 assert.throws(()=>check({...a,coverage:a.coverage.map((row,i)=>i?row:{...row,mapped_directory_count:row.mapped_directory_count-1})}),/INVALID_ADMIN_COVERAGE/);
 assert.throws(()=>check({...a,coverage:a.coverage.map((row,i)=>i?row:{...row,raw_address:'synthetic'})}),/INVALID_ADMIN_COVERAGE/);
 assert.throws(()=>check({...a,groups:[...a.groups,[a.groups[0][0],a.groups[0][1],[]]]}),/INVALID_ADMIN_GROUP/);
 const altered=copy(a),g=altered.groups.find(g=>g[2].includes('7832070')),other=altered.groups.find(g=>g[0]==='부산광역시');
 const id2=other[2][0],i1=g[2].indexOf('7832070');g[2][i1]=id2;other[2][0]='7832070';
 assert.throws(()=>check(altered),/INVALID_ADMIN_PROVINCE_MAPPING/);
 const office=read('data/public-office-jurisdiction-pilot-v1.json'),createOffice=require('../js/public-office-jurisdiction-v1.js'),open=s=>createOffice(s,loaded);
 assert.equal(open(office).checked_through,office.checked_through);
 assert.throws(()=>open({...office,private_answers:[]}),/INVALID_OFFICE_SNAPSHOT/);
 assert.throws(()=>open({...office,observations:{}}),/INVALID_OFFICE_SNAPSHOT/);
 assert.throws(()=>open({...office,terms:office.terms.map((x,i)=>i?x:{...x,private_contact:'synthetic'})}),/INVALID_OFFICE_TERM/);
 assert.throws(()=>open({...office,observations:office.observations.map((x,i)=>i?x:{...x,raw_response:'synthetic'})}),/INVALID_OFFICE_OBSERVATION/);
 assert.throws(()=>open({...office,seat_scopes:office.seat_scopes.map((x,i)=>i?x:{...x,internal_token:'synthetic'})}),/INVALID_OFFICE_SCOPE/);
 assert.throws(()=>open({...office,affiliations:[{private_contact:'synthetic'}]}),/INVALID_PARTY_AFFILIATION/);
 assert.throws(()=>open({...office,boundaries:[{raw_address:'synthetic'}]}),/INVALID_ELECTORAL_BOUNDARY/);
 assert.equal(office.affiliations.length,0);assert.equal(office.boundaries.length,0);
 console.log('PASS: #596 public projection schema, coverage counts, cross-province rejection, UTC date normalization, extra-field rejection');
}

/* DEV-0596 HOLD: the legacy path contract cannot admit arbitrary or changed bytes. */
{
 const reviewed=require('./helpers/public-compare-projection-contract.cjs');
 const a='data/public-school-address-groups-v1.json',o='data/public-office-jurisdiction-pilot-v1.json';
 const raw=p=>fs.readFileSync(p,'utf8'),unrelated='data/private-survey.json';
 assert.deepEqual([...reviewed(raw,[a,o,unrelated])],[a,o]);
 assert.equal(reviewed(raw,[a,o,unrelated]).has(unrelated),false);
 assert.deepEqual([...reviewed(()=>{throw Error('must not read');},[unrelated])],[]);
 assert.throws(()=>reviewed(raw,[a]),/both reviewed/);
 assert.throws(()=>reviewed(raw,[o]),/both reviewed/);
 for(const p of [a,o]){
  assert.throws(()=>reviewed(q=>q===p?raw(q)+' ':raw(q),[a,o]),/exact reviewed git blob/);
  assert.throws(()=>reviewed(q=>q===p?JSON.stringify({...JSON.parse(raw(q)),private_answers:['fixture']}):raw(q),[a,o]),/exact reviewed git blob/);
 }
 console.log('PASS: #596 exact-pinned legacy pilot contract rejects new bytes, missing partner, unrelated data paths');
}

// DEV-0596 HOLD: reuse historical candidate and independently audit the current
// public projections. No historical roster is authenticated here; no web route,
// protected data, or new public school-level values may be enabled by this test.
{
 const {auditCoverage,publicValues}=require('../scripts/596-historical-roster-preflight-v1.cjs');
 const h=read('data/public-lv0-percentiles-v1.2.json'),d=read('data/public-compare-school-directory-v1.json'),p=read('data/public-2023-2025-school-records-v2.json');
 const current=new Set(d.rows.map(r=>r[0]));
 for(const year of [2023,2024,2025]){
  const c=auditCoverage({history:h,directory:d,presence:p,year}),values=publicValues(h,year),participants=new Set(p.schoolIdsByYear[String(year)]);
  assert.equal(c.public_values,values.size);
  assert.equal(c.participating_school_ids,participants.size);
  assert.equal(c.public_values_outside_current_directory,[...values.keys()].filter(k=>!current.has(k)).length);
  assert.equal(c.public_values_outside_participation_list,[...values.keys()].filter(k=>!participants.has(k)).length);
  assert.equal(c.participating_outside_current_directory,[...participants].filter(k=>!current.has(k)).length);
  assert.equal(c.comparison_enabled,false);
  assert.equal(c.scope_status,'HISTORICAL_POPULATION_UNVERIFIED');
  assert.equal(typeof values.get('7832070'),'number');
  assert.throws(()=>i.list({metric:'beagu_percentile',year,level:'province'}),/UNVERIFIED_METRIC_SCOPE/);
 }
 console.log('PASS #596 real historical public coverage audit; historical web route remains blocked');
}
require('./596-historical-percentile-candidate-v1.cjs');
require('./596-historical-code-crosswalk-v1.cjs');
require('./596-current-profile-evidence-v1.cjs');
require('./596-historical-unmatched-evidence-v1.cjs');
require('./596-workbook-roster-candidate-v1.cjs');
require('./596-disclosure-population-reference-v1.cjs');

require('./596-detail-metric-inventory-recheck-v2.cjs');

require('./596-disclosure-bound-percentile-v1.cjs');
require('./596-public-value-crosswalk-coverage-v1.cjs');

require('./596-office-public-projection-v1.cjs');

require('./596-reduced-office-release-contract.cjs');
