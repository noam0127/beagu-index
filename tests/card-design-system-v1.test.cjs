/* DEV-0775: deterministic renderer/model checks. No network, no real school records. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const core={exports:{}};
new Function('module',read('js/personal-discovery-v1.js'))(core);
const C=core.exports,region={exports:{}};
new Function('module','require',read('js/region-personal-feed-v1.js'))(region,()=>C);
const M=region.exports;
let passed=0;
function check(ok,label){if(!ok)throw Error(label);passed++;}
const ids=['A000001','A000002','A000003','A000004'];
const D=new Map(ids.map((id,i)=>[id,{id,region:i===3?'서울':'부산',office:i===3?'강남교육지원청':'동래교육지원청'}]));
const years=[[2023,2024,2025,2026],[2026],[],[2023,2024]];
const reader=id=>({complete:true,years:years[ids.indexOf(id)],count:years[ids.indexOf(id)].length});
const a=M.cumulativeCoverage(D,reader);
check(a.get('national').participating===3,'national unique count');
check(a.get('national').total===4,'national denominator');
check(a.get('national').rate===75,'national rate');
check(a.get(C.regionKey('부산')).participating===2,'province');
check(a.get(C.regionKey('부산','동래교육지원청')).total===3,'office denominator');
check(a.get(C.regionKey('서울')).rate===100,'province 100');
check(M.cumulativeCoverage(D,()=>({complete:true,years:[],count:0})).get('national').rate===0,'actual zero');
check(M.cumulativeCoverage(D,id=>({...reader(id),complete:false}))===null,'incomplete fail closed');
check(M.cumulativeCoverage(D,id=>id===ids[0]?null:reader(id))===null,'missing school fail closed');
check(M.cumulativeCoverage(D,()=>({complete:true,years:[2026,2026],count:2}))===null,'duplicates invalid');
check(M.cumulativeCoverage(D,()=>({complete:true,years:[2025],count:0}))===null,'invalid count');
check(M.cumulativeCoverage(new Map(),reader)===null,'missing denominator');
check(M.cumulativeCoverage(D,()=>({complete:true,years:[2027],count:1}))===null,'unverified future year');
class Node{
 constructor(){this.children=[];this.dataset={};this.style={};this.attrs={};this.textContent='';this.className='';this.classList={add:v=>{this.className+=' '+v;}};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(k,v){this.attrs[k]=String(v);}
}
const window={},document={createElement:()=>new Node()};
new Function('window','document',read('js/school-search-card-v1.js'))(window,document);
const S=window.BeaguSchoolSearchCard;
const walk=n=>[n,...n.children.flatMap(walk)];
const find=(n,c)=>walk(n).find(v=>v.className.split(/\s+/).includes(c));
const row=(n,y)=>walk(n).find(v=>v.dataset.year===String(y));
const base={publicValues:[20,40,60],value2026:91.37,viewerTier:2,status2026:'published'};
const p=S.percentiles(base);
check(find(p,'glory-score').textContent==='52.8%','all four available years');
for(const viewerTier of [1,2]){
 const average=(value2026,status2026)=>find(S.percentiles({...base,viewerTier,value2026,status2026,meanOverride:4}),'glory-score').textContent;
 check(average(91.37,'published')==='52.8%','ignore prior ranking aggregate');
 check(average(null,'unpublished')==='40.0%','absent year does not lower average');
 check(average(null,'recorded')==='40.0%','participation is not a numeric score');
 check(average(0,'published')==='30.0%','a numeric zero counts');
 check(average(90,'loading')==='확인 중','stale value withheld while checking');
 check(average(90,'error')==='조회 실패','failed check never falls back to a shorter period');
}
check(S.historicalMean([null,null,null],91)===91,'only 2026');
check(S.historicalMean([null,null,null],null)===null,'no year available');
check(find(p,'percentile-heading').textContent.includes('2023~2026'),'fixed interval');
check(find(p,'glory-score').dataset.cardScoreKind==='average','average design hook');
check(row(p,2026).dataset.cardScoreState==='value','verified score hook');
check(find(row(p,2026),'glory-year-value').textContent==='91.4%','current decimal');
check(find(row(p,2026),'glory-year-label').textContent==='2026 배구지수','current label');
check(row(S.percentiles({...base,value2026:0}),2026).dataset.cardScoreState==='value','zero state');
check(find(row(S.percentiles({...base,value2026:0}),2026),'glory-year-value').textContent==='0.0%','zero text');
check(row(S.percentiles({...base,value2026:null}),2026).dataset.cardScoreState==='status','missing state');
for(const viewerTier of [1,2]){
 const locked=S.percentiles({...base,viewerTier,locked:true});
 check(row(locked,2026).dataset.cardScoreState==='status','locked design hook Lv'+viewerTier);
 check(!walk(locked).some(n=>n.textContent.includes('91.4%')||n.style.width==='91.37%'||n.attrs['aria-valuenow']==='91.37'),'no unauthorized rendered value Lv'+viewerTier);
}
const lv0=S.percentiles({...base,viewerTier:0});
check(!walk(lv0).some(n=>n.textContent.includes('91.4%')||n.style.width==='91.37%'||n.attrs['aria-valuenow']==='91.37'),'Lv0 no unauthorized 2026 value');
check(!lv0.dataset.publishedYears.includes('2026'),'Lv0 no published 2026 marker');
// Phase 2: preserve the unique live renderer hosts; only re-parent the overview.
const report=read('school-report.html'),styles=read('styles/beagu-card-edge-v1.css');
const heroStart=report.indexOf('<section class="school-hero" id="reportSchoolBasics"');
const navStart=report.indexOf('<nav class="beagu-detail-jumps" id="reportDetailJumps"');
check(heroStart>=0&&navStart>heroStart,'report identity/nav exists');
const hero=report.slice(heroStart,navStart);
for(const id of ['reportBasicCard','reportSchoolFacts','reportPublicBasics2026','reportReferenceFacts','schoolName','reportSchoolLikes','reportSchoolViews','reportGameRow','schoolAddress']){
 check(report.split('id="'+id+'"').length===2,'unique live host '+id);
 check(hero.includes('id="'+id+'"'),'host belongs to expanded hero '+id);
}
check(hero.indexOf('id="schoolName"')<hero.indexOf('id="reportBasicCard"'),'identity before score');
check(hero.indexOf('id="reportBasicCard"')<hero.indexOf('id="reportPublicBasics2026"'),'score before basics');
check(hero.indexOf('id="reportPublicBasics2026"')<hero.indexOf('id="reportReferenceFacts"'),'public before reference facts');
check(/id="reportReferenceFacts"[^>]* hidden/.test(hero),'reference initial hidden gate');
check(hero.indexOf('id="reportReferenceFacts"')>hero.indexOf('id="schoolAddress"'),'address before facts');
check(styles.includes('data-card-layout="expanded"')&&styles.includes('[data-report-panel="ai"]'),'existing selected panel preserved');
check(styles.includes('display:contents!important; position:static!important'),'tall wrapper not sticky');
const mobileDock=read('styles/beagu-report-action-dock-v1.css');
check(mobileDock.includes('position:fixed')&&mobileDock.includes('grid-template-columns:repeat(4,minmax(0,1fr))'),'mobile bottom navigation with four actions');
check(report.includes('if(!stillCurrent())return;')&&report.includes('reportReferenceEpoch++'),'existing protected response/clear guards');
check(report.includes('beagu:participation-logged-out\',clearReportReferenceFacts)'),'reference clears on logout');
// Phase 3: actual DOM reading order, adjacent change and permission boundaries.
const g=find(p,'glory-four-year');
check(g.children[0]===row(p,2026),'Lv2 current score first in DOM');
check(g.children[1].className==='percentile-heading','Lv2 average heading second');
check(g.children[2].className==='glory-score-row','Lv2 average value third');
check(g.children[3].className==='glory-year-change','Lv2 change before historical rows');
check(g.children.filter(n=>n.dataset.year).length===4,'preserve all four year-row hooks');
check(find(p,'glory-year-change-value').textContent==='+31.4%p','relative percentile difference');
check(S.yearChange(0,0)===0,'valid zero delta');
check(S.yearChange(0,100)===-100,'negative delta');
check(S.yearChange(100,0)===100,'positive delta');
check(S.yearChange(51.01,51.04)===0,'no negative zero');
for(const v of [null,undefined,NaN,Infinity,-1,101,'50']){
 check(S.yearChange(v,50)===null&&S.yearChange(50,v)===null,'invalid delta input '+String(v));
}
check(find(S.percentiles({...base,value2026:null}),'glory-year-change-value').textContent==='비교 자료 없음','missing current not zero');
check(find(S.percentiles({...base,publicValues:[20,40,null]}),'glory-year-change-value').textContent==='비교 자료 없음','missing previous not prior fallback');
check(find(S.percentiles({...base,locked:true}),'glory-year-change-value').textContent==='비교 자료 없음','locked no delta');
check(!find(S.percentiles({...base,viewerTier:1}),'glory-year-change'),'Lv1 no derived prior score');
check(!find(lv0,'glory-year-change'),'Lv0 no derived 2026 score');
check(!find(S.percentiles({...base,meanOnly:true}),'glory-year-change'),'mean-only unchanged');
const g1=find(S.percentiles({...base,viewerTier:1}),'glory-four-year');
check(g1.children[0].dataset.year==='2026'&&g1.children[1].className==='percentile-heading','Lv1 current before average');
check(report.indexOf('class="bi-mbti-detail-footer"')>report.indexOf('id="reportReferenceFacts"'),'report MBTI after reference facts');
check(report.split('class="bi-mbti-detail-footer"').length===2,'single existing MBTI slot');
check(report.includes("updateRecordedYears($('reportBasicCard'),[...new Set(historicalYears)],state.tier)"),'shared record renderer same tier');
check(read('js/school-search-card-v1.js').includes("card.append(percentile,el('div','glory-record-years'));"),'basic card records before facts');
check(styles.includes('.glory-context-row[hidden] {display:none!important}'),'protected row hidden guard');
// Exercise the actual record renderer with an explicit report tier and the
// original exact-string card tier. Invalid values never broaden visibility.
document.createTextNode=value=>{const node=new Node();node.textContent=String(value);return node;};
function recordFixture(tier,explicit){
 const footer=new Node(),panel=new Node(),card={dataset:{accessLevel:tier},querySelector:q=>q==='.glory-record-years'?footer:panel};
 footer.querySelector=()=>null;footer.replaceChildren=(...nodes)=>{footer.children=nodes;};
 panel.querySelector=()=>null;panel.dataset.publishedYears='2023,2025,2026';
 if(explicit===undefined)S.updateRecordedYears(card,[2023,2026]);else S.updateRecordedYears(card,[2023,2026],explicit);
 return footer;
}
for(const tier of ['0','02','2.0','3',undefined]){
 const f=recordFixture(tier);
 check(!f.dataset.knownYears.includes('2026'),'invalid or public card tier clears 2026 record '+String(tier));
 check(find(f,'beagu-record-locked-2026')!==undefined,'invalid or public tier remains locked '+String(tier));
}
for(const tier of ['1','2']){
 const f=recordFixture(tier);
 check(find(f,'beagu-record-text').textContent.includes('2026')&&!find(f,'beagu-record-locked-2026'),'verified card record '+tier);
}
check(!recordFixture('2',0).dataset.knownYears.includes('2026'),'explicit public report tier overrides old card metadata');
check(find(recordFixture(undefined,2),'beagu-record-text').textContent.includes('2026'),'explicit verified report tier');
// Phase 4: use only existing server-approved projections and explicit states.
const analysisModule={exports:{}};
new Function('module',read('js/beagu-card-report-analysis-v1.js'))(analysisModule);
const A=analysisModule.exports;
const context={tier:2,authLevel:2,sessionMatches:true,hidden:false,demo:false,pendingSchool:false,authProblem:false};
check(A.allowed(context,2),'verified Lv2 chart');
check(!A.allowed({...context,tier:1,authLevel:1},2),'Lv1 no new four-year chart');
check(A.allowed({...context,tier:1,authLevel:1},1),'existing Lv1 diagnosis');
for(const variant of [{tier:0},{tier:3},{authLevel:1},{sessionMatches:false},{hidden:true},{demo:true},{pendingSchool:true},{authProblem:true}])check(!A.allowed({...context,...variant},2),'fail closed context '+JSON.stringify(variant));
const years4=[{year:2023,value:0,status:'value'},{year:2024,value:null,status:'미참여'},{year:2025,value:80,status:'value'},{year:2026,value:40.2,status:'value'}];
const hm=A.historyModel(years4),chart=A.historyMarkup(years4);
check(hm.records[0].value===0,'actual zero preserved');
check(hm.records[1].value===null&&hm.records[1].status==='미참여','nonparticipation not zero');
check(hm.segments.length===1&&hm.segments[0].join('-')==='2025-2026','only adjacent valid years connected');
check(!chart.includes('data-year-connection=')&&chart.includes('미참여'),'bar labels replace line connections');
check(chart.includes('<line data-year-value="2023"')&&!chart.includes('data-year-value="2024"'),'only a verified zero has a baseline');
check(chart.includes('<rect data-year-value="2025"')&&chart.includes('height="80"'),'bar height matches percentile');
check(A.historyMarkup([{year:2023,value:80,status:'미공개'},years4[1]]).includes('미공개')&&!A.historyMarkup([{year:2023,value:80,status:'미공개'},years4[1]]).includes('data-year-value='),'unpublished year has no bar or baseline');
check(hm.firstChange.from===2023&&hm.firstChange.value===40.2,'first valid comparison');
check(hm.previousChange.value===-39.8,'latest adjacent comparison');
check(A.historyModel(years4.slice(0,3)).previousChange===null,'no fallback previous value');
check(A.historyModel([...years4,{year:2027,value:90,status:'value'}]).segments.length===2,'future explicit year supported');
check(A.historyModel([years4[0],years4[0]])===null,'duplicate year rejected');
check(A.historyModel([years4[2],years4[0]])===null,'out of order rejected');
check(A.historyModel([{year:2023,value:100,status:'조회 실패'},years4[1]]).records[0].value===null,'nonvalue state never leaks number');
check(!A.historyMarkup([{year:2023,value:'<img>',status:'<script>'},years4[1]]).includes('<script>'),'unsafe strings excluded');
const dm={label:'업무부하',value:'0.0점',group:'승인된 설문 영역 요약',referenceYear:2025,comparisonKind:'average',domainCertified:true};
check(A.domainRows([dm],2025)[0].value===0,'certified true zero domain');
check(A.domainRows([dm],2026).length===0,'no cross-year domain');
for(const variant of [{domainCertified:false},{label:'민주적 의사결정'},{referenceYear:2024},{comparisonKind:'mode'},{value:'101점'},{value:'0'},{value:'자료 없음'}])check(A.domainRows([{...dm,...variant}],2025).length===0,'no fabricated domain '+JSON.stringify(variant));
check(A.domainRows([dm,{...dm,value:'10점'}],2025).length===0,'conflicting values fail closed');
check(A.domainRows([dm,dm],2025).length===1,'identical duplicate deduped');
check(A.matchesDomain(dm,A.domainRows([dm],2025)),'only matching duplicate removed');
check(!A.matchesDomain({...dm,value:'10점'},A.domainRows([dm],2025)),'different existing value retained');
check(A.domainMarkup(A.domainRows([dm],2025)).includes('aria-valuenow="0"'),'actual zero bar');
const qmeta={kind:'grid',rows:['전반적으로 현재 학교에서 근무하는 데 만족한다','개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다'],columns:['전혀 그렇지 않다','그렇지 않다','보통이다','그렇다','매우 그렇다','판단하기 어렵다']};
const q=[{questionId:'Q49',row:0,values:['그렇다']},{questionId:'Q49',row:1,values:['그렇지 않다']}];
const out=A.outcomes(q,qmeta);
check(out[0].value==='그렇다'&&out[1].value==='그렇지 않다','distinct Q49 responses');
check(A.outcomes([q[0]],qmeta)[1].value===null,'missing outcome remains missing');
check(A.outcomes([q[0],q[0],q[1]],qmeta)[0].value===null,'duplicate response rows rejected');
check(A.outcomes([{...q[0],values:['판단하기 어렵다']}],qmeta)[0].value===null,'nonanswer excluded');
check(A.outcomes(q,{...qmeta,rows:qmeta.rows.slice().reverse()}).length===0,'unverified questionnaire rejected');
check(A.outcomesMarkup(out).includes('응답 수·응답 비율·평균은 제공되지 않습니다'),'no invented response counts or averages');
check(report.includes('clearReportEnhancements();')&&report.includes("analysis?.allowed(reportAnalysisContext(),2)"),'existing report permission and clear wiring');
check(report.includes("domainCertified:year===2025&&metric.group===window.BeaguCardReportAnalysis?.DOMAIN_GROUP"),'exact server provenance retained');
check(report.includes('id="reportOutcomes"')&&report.includes('renderReportOutcomes();'),'outcome mounted');
// Phase 5: real public data-layer contract with synthetic inputs.
{
const drillModule={exports:{}},compareModule={exports:{}};
new Function('module',read('js/public-metric-drilldown-v1.js'))(drillModule);
new Function('module',read('js/public-metric-compare-v1.js'))(compareModule);
const makeIndex=drillModule.exports,compare=compareModule.exports;
const prov='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const ids=prov.map((_,i)=>'A'+String(i+1).padStart(6,'0'));
const directory={schema_version:2,source:'public.schools',generated_at:'2026-12-01T00:00:00Z',rows:prov.map((p,i)=>[ids[i],p+' 학교',p,p+'교육지원청','공립'])};
directory.rows.push(['A000018','부산 추가','부산','부산교육지원청','공립'],['A000019','재외 학교','재외한국학교',null,'공립'],['A000020','부산 결측','부산','부산교육지원청','공립']);directory.count=directory.rows.length;
const basics={version:'schoolinfo-2026-certified-v1',source_year:2026,columns:['school_id','student_count','certified_teacher_total','certified_male_count','second_grade_count'],rows:ids.map((id,i)=>[id,i*10,10,i%2,0])};
basics.rows.push(['A000018',300,10,0,2],['A000019',10000,10,1,1]);
const history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],rows:[]};
const ix=makeIndex(directory,basics,history);
const c=compare.comparisonOverview(ix,ids[1],'student_count',2026);
check(c.rows.map(r=>r.scope).join(',')==='school,office,province,national','four verified scopes in order');
check(c.rows[0].mean===10,'selected school exact');
check(c.rows[1].mean===155&&c.rows[1].valid===2&&c.rows[1].total===3,'office missing excluded');
check(c.rows[2].mean===155&&c.rows[2].total===3,'province same source');
check(c.rows[3].valid===18&&c.rows[3].total===19,'domestic only excludes overseas');
check(Math.abs(c.rows[3].mean-(1660/18))<1e-10,'school-weighted domestic average not province-weighted');
check(ix.list({metric:'student_count',year:2026,level:'province'}).total===20,'legacy directory scope preserved');
check(compare.comparisonOverview(ix,ids[0],'student_count',2026).rows[0].mean===0,'true zero preserved');
check(compare.comparisonOverview(ix,'A000020','student_count',2026).rows[0].mean===null,'school missing not zero');
check(compare.comparisonOverview(ix,'A000019','student_count',2026)===null,'overseas not falsely nested');
check(compare.comparisonOverview(ix,ids[0],'student_count',2025)===null,'past geography not inferred');
check(compare.comparisonOverview(ix,ids[0],'beagu_percentile',2026)===null,'no unauthorized survey scope');
check(compare.comparisonOverview(ix,ids[0],'housing_price_won',2026)===null,'protected metric rejected');
check(compare.comparisonOverview(ix,'INVALID','student_count',2026)===null,'invalid school code');
check(compare.comparisonOverview(ix,ids[0],'second_grade_teacher_ratio',2026).rows[0].mean===0,'zero ratio');
check(compare.comparisonOverview(ix,ids[1],'student_count',2026)===c,'memoized in-memory overview');
const truncated={...ix,list:args=>{const data=ix.list(args);return args.level==='province'?{...data,rows:data.rows.filter(r=>r.key!=='제주')}:data;}};
check(compare.comparisonOverview(truncated,ids[0],'student_count',2026)===null,'incomplete domestic province roster fail closed');
const wrong={...ix,list:args=>({...ix.list(args),metric_source_year:2025})};
check(compare.comparisonOverview(wrong,ids[0],'student_count',2026)===null,'source-year mismatch fail closed');
check(report.includes('js/public-metric-compare-v1.js?v=20261216-together-r1'),'shared comparison renderer linked');
}
// Phase 6: real action-controller policy and delegated handlers, no network.
{
 const m={exports:{}};new Function('module',read('js/beagu-report-action-dock-v1.js'))(m);const D=m.exports;
 const ctx={schoolId:'A000001',demo:false,pending:false,mainVisible:true,documentHidden:false,aiAllowed:false,schoolName:'봄초등학교',year:2024};
 check(D.model(ctx,'A000001').visible&&D.model(ctx,'A000001').aiLocked,'public dock but AI locked');
 check(!D.model({...ctx,aiAllowed:true},'A000001').aiLocked,'existing AI authorization mirrored');
 for(const v of [{demo:true},{pending:true},{mainVisible:false},{documentHidden:true},{schoolId:'INVALID'},{schoolId:'A000002'}])check(!D.model({...ctx,...v},'A000001').visible,'dock fail closed '+JSON.stringify(v));
 const nodes=new Map(),events=[];
 class E{
  constructor(id){this.id=id;this.hidden=false;this.disabled=false;this.dataset={};this.attrs={};this.listeners={};this.children=[];this.open=false;this.classList={add:()=>{},remove:()=>{},toggle:()=>{}};}
  append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}
  setAttribute(k,v){this.attrs[k]=String(v)}getAttribute(k){return this.attrs[k]??null}removeAttribute(k){delete this.attrs[k]}
  addEventListener(k,fn){this.listeners[k]=fn}
  querySelector(q){return this.matches?.[q]||null}
  click(e={button:0,preventDefault(){this.prevented=true}}){events.push(this.id);this.listeners.click?.(e);return e}
  showModal(){this.open=true}close(){this.open=false;this.listeners.close?.()}
  focus(){}scrollIntoView(){}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new E(id));return nodes.get(id)};
 get('reportDockMoreDialog').matches={'.report-dock-more-list':{contains:()=>false}};
 const doc={querySelector:()=>null,getElementById:get,body:new E('body'),createElement:()=>new E('label')};
 const aiLink=new E('aiLink'),basicsLink=new E('basicsLink'),metric=new E('metric'),lock=new E('lock'),flag=new E('flag');
 get('reportDetailJumps').matches={'a[href="#schoolAiTools"]':aiLink,'a[href="#reportSchoolBasics"]':basicsLink};
 get('reportPublicBasics2026').matches={'button.beagu-metric-link':metric};get('reportDockAI').matches={'.report-dock-lock':lock};
 get('reportDataFlag').matches={'button.school-data-report':flag};get('reportParticipationCta').attrs.href='/go/survey/';get('reportDockMoreParticipation').matches={span:new E('participationLabel')};
 get('reportExperienceLink').attrs.href='teacher-volleyball.html?school_id=A000001';
 let current={...ctx},created=0;
 const dock=D.mount({doc,sharing:{open:()=>events.push('share'),openQr:()=>events.push('qr')},readContext:()=>current,selectPanel:link=>events.push('panel:'+link.id),likes:{create:id=>{created++;return new E('like:'+id)}}});
 dock.prepareLike('A000001',false);dock.sync();
 check(created===1&&get('reportDockLike').children.length===1,'one shared like controller button');
 check(!get('reportActionDock').hidden,'selected school dock visible');
 check(get('reportDockAI').dataset.locked==='true'&&!lock.hidden,'locked AI indicator');
 check(get('reportDockCompare').click().prevented&&events.includes('metric')&&events.includes('panel:basicsLink'),'comparison delegates existing metric');
 get('reportDockAI').click();check(events.includes('panel:aiLink'),'AI delegates existing panel');
 get('reportDockShare').click();check(events.includes('share'),'opens public sharing choices');
 get('reportDockMore').click();check(get('reportDockMoreDialog').open,'more modal opens');
 get('reportDockMoreQr').click();check(!get('reportDockMoreDialog').open&&events.includes('qr'),'QR delegates school dialog');
 get('reportDockMore').click();get('reportDockMoreFlag').click();check(events.includes('flag')&&!get('reportDockMoreDialog').open,'report flag delegates original action');
 current={...current,pending:true};dock.sync();check(get('reportActionDock').hidden,'pending selection hides dock');
 const before=events.filter(x=>x==='share').length;get('reportDockShare').click();check(events.filter(x=>x==='share').length===before,'hidden stale action blocked');
 current={...ctx,aiAllowed:true};dock.sync();
 check(get('reportDockMoreTitle').textContent===ctx.schoolName,'current school title');
 check(get('reportDockMoreCompare').attrs.href==='statistics.html?compare=A000001%3A2024','comparison URL carries only school and year');
 check(get('reportDockMoreParticipation').querySelector('span').textContent==='조사 참여','public participation');
 check(get('reportDockAI').dataset.locked==='false'&&lock.hidden,'authorized AI indicator');
 dock.suspend();check(get('reportActionDock').hidden,'pagehide hides dock');dock.resume();check(!get('reportActionDock').hidden,'resume only matching school');
 dock.prepareLike('A000002',false);dock.sync();check(get('reportActionDock').hidden,'prepared and selected school mismatch');
 check(report.includes('reportActionDock?.prepareLike(String(school.school_id),state.demo)'),'original school selection prepares shared heart');
 check(report.includes('void window.BeaguSchoolLikes.refreshCards(actions)'),'original single header refresh path retained');
 check(report.includes('id="reportDockQuestion" class="report-dock-action" href="faq.html"'),'real Q&A, no invented posting route');
 check(read('styles/beagu-report-action-dock-v1.css').includes('env(safe-area-inset-bottom,0px)'),'safe area');
 check(read('styles/beagu-report-action-dock-v1.css').includes('max-height:480px'),'short viewport static fallback');
 check(!read('js/beagu-report-action-dock-v1.js').includes('fetch('),'dock no network');
}
console.log('DEV-0775 PASS '+passed+' assertions (synthetic fixtures, not browser/CI)');
