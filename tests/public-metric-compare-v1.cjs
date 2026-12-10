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
for(const p of ['search.html','search-lv1.html'])assert.match(fs.readFileSync(p,'utf8'),/public-metric-compare-v1\.js\?v=596-people5-live13425-hold1/);
assert.match(fs.readFileSync('school-report.html','utf8'),/public-metric-compare-v1\.js\?v=596-people5-live13425-hold1/);
console.log('PASS: #596 public basics drilldown, school scope, year/metric fail-closed, route wiring');

assert.equal(rowsFor(i,'student_count',2026,{kind:'admin',level:'province'}),null);
const client=fs.readFileSync('js/public-metric-compare-v1.js','utf8');
assert.match(client,/public-school-address-groups-v1\.json/);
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
 groups[0].open=true;groups[0].listeners.toggle();
 groups[1].open=false;groups[1].listeners.toggle();
 assert.equal(calls.length,4);assert.ok(calls.every(u=>paths.includes(u.split('?')[0])));
 const select=deep(host,'SELECT')[0];select.value='2024';select.listeners.change();await flush();
 assert.match(host.textContent,/정태범/);assert.match(host.textContent,/김기현/);assert.doesNotMatch(host.textContent,/강장혁/);assert.equal(calls.length,4);
 assert.deepEqual(getGroups().map(g=>g.open),[true,false,true]);
 assert.match(getGroups()[2].textContent,/정태범/);assert.match(getGroups()[2].textContent,/김기현/);
 assert.doesNotMatch(getGroups()[1].textContent,/김기현/);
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
 click('행정구역');await flush();assert.match(dialog.textContent,/주소 자료를 불러오거나 검증하지 못했습니다/);assert.equal(calls.length,5);
 click('교육행정으로 돌아가기');assert.match(dialog.textContent,/204.16명/);
 failAddress=false;click('행정구역');await flush();
 assert.match(dialog.textContent,/강릉시/);assert.match(dialog.textContent,/204.16명/);assert.match(dialog.textContent,/전국 집계 아님/);assert.match(dialog.textContent,/6330교 연결, 39교/);
 assert.equal(calls.length,6);assert.equal(calls.filter(u=>u.startsWith(addressPath)).length,2);
 click('전국 행정구역');assert.match(dialog.textContent,/강원특별자치도/);click('강원특별자치도');assert.match(dialog.textContent,/속초시/);assert.match(dialog.textContent,/양양군/);
 click('강릉시');assert.match(dialog.textContent,/유천초등학교/);assert.match(dialog.textContent,/901명/);
 click('교육행정');assert.match(dialog.textContent,/교육지원청/);click('행정구역');assert.match(dialog.textContent,/강릉시/);assert.equal(calls.length,6);
 const y=deep(dialog,'SELECT')[0];y.value='2025';y.listeners.change();assert.match(dialog.textContent,/현재값으로 대체하지 않습니다/);assert.doesNotMatch(dialog.textContent,/901명/);
 console.log('PASS: #596 isolated address drilldown, lazy fetch, retry, 2025 fail-closed');
})().catch(e=>{console.error(e);process.exitCode=1;});
