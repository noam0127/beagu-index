import releaseContract from './helpers/release-contract.cjs';
import pocketContract from './helpers/pocket-court-contract.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const robots=read('robots.txt');
assert.match(robots,/User-agent: GPTBot\nDisallow: \//);
const oai=robots.split('User-agent: OAI-SearchBot\n')[1].split('User-agent:')[0];
assert.match(oai,/Disallow: \//);
assert.match(oai,/Allow: \/ai-guide\.html\$/);
assert.doesNotMatch(oai,/Allow: .*?(?:admin|data\/|search-lv|school-report|_preview)/);
assert.match(read('llms.txt'),/https:\/\/baeguindex\.com\/ai-guide\.html/);
assert.match(read('home.html')+read('about.html'),/href="ai-guide\.html"/);
const XMAS=/<script defer src="js\/beagu-christmas-brand-v1\.js\?v=[^"]+"><\/script>\n/g;
const WIDGET=/<script defer src="js\/beagu-bolly-widget-v1\.js\?v=[^"]+"><\/script>\n/g;
const guide=pocketContract.stripPocketAssets(read('ai-guide.html')).replace(XMAS,'').replace(WIDGET,'').replace('js/visit-stats.js?v=20261220-owner1"','js/visit-stats.js?v=11405"').replace('js/visit-stats.js?v=visitref20261208"','js/visit-stats.js?v=11405"').replace('js/visit-stats.js?v=11405-11514','js/visit-stats.js?v=11405').replace('js/visit-stats.js?v=12300-load2','js/visit-stats.js?v=11405').replace('js/beagu-home-notice-public-v1.js?v=20261231-v202242n','js/beagu-home-notice-public-v1.js?v=11405').replace('<script defer src="js/beagu-level-state-v1.js?v=member20261216login"></script>','').replace('<script defer src="js/beagu-level-state-v1.js?v=20261230-v202238p"></script>','').replace('<script defer src="js/beagu-first-visit-tour-v1.js?v=20270101-tour2"></script>\n','').replace('<script defer src="js/beagu-dwell-ball-v1.js?v=20270101-v202244a"></script>\n','').replace('<script defer src="js/beagu-first-visit-tour-v1.js?v=20270101-tour2"></script>','').replace('<script defer src="js/beagu-dwell-ball-v1.js?v=20270101-v202244a"></script>','');
const policy1="AI 활용 안내: 이 자료는 이용자의 인증 레벨에 따라 제공되며, ChatGPT, Gemini, Claude 등 외부 AI를 활용한 개인 맞춤형 분석에 사용할 수 있습니다. 다만 무단 대량 수집, 인증 권한 우회 및 인증 제한 자료의 불특정 다수를 대상으로 한 재배포는 금지합니다.",policy2="AI는 조사 연도, 문항의 의미, 점수 방향, 비교집단 및 대표성의 한계를 고려하여 분석해야 합니다. 확인되지 않은 정보를 추정하거나 학교 및 개인의 우열을 단정하지 마세요.";
for(const path of ['ai-guide.html','llms.txt']){assert.ok(read(path).includes(policy1));assert.ok(read(path).includes(policy2));}
assert.match(guide,/학교 전체 교직원을 대표하지 않/);
if(guide.includes('개인화 질문 복사와 학교정보 복사는 별도 기능입니다')){assert.match(guide,/어느 기능도 외부 AI로 자동 전송하지 않으며/);assert.match(guide,/인증정보는 복사 자료에 포함하지 않습니다/);assert.match(guide,/이용자가 인증된 열람 범위/);}else assert.match(guide,/자동 수집하거나 외부 AI에 전송하지 않습니다/);
const jsonld=/<script type="application\/ld\+json">(.*?)<\/script>/gs; for(const match of guide.matchAll(jsonld)) JSON.parse(match[1]); assert.doesNotMatch(guide.replace(jsonld,'').replace(/<script defer src="js\/beagu-communication-court-v11406\.js\?v=(?:11406|11500-phase1|11500-phase1-11508-compact|11500-phase1-11508-compact-11515-preview|11500-phase1-11508-compact-11513-polished2-11515-preview|11800-ui1|13100-theme-r1|13115-light|20261224-v20159)"><\/script>/,'').replace("<script defer src=\"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js\"></script><script defer src=\"js/supabase-config.js\"></script><script defer src=\"js/beagu-measurement-v1.js?v=11402\"></script><script defer src=\"js/visit-stats.js?v=11405\"></script><script defer src=\"js/beagu-home-notice-public-v1.js?v=11405\"></script>",''),/<script|<iframe|<form/i);
for(const page of ['school-report.html','statistics.html']){
 const html=read(page);
 const personalized=page==='statistics.html'&&releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.29.08.00')>=0;
 assert.equal((html.match(/data-beagu-ai-panel/g)||[]).length,personalized?0:1);
 if(page==='school-report.html'&&releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.24.00')>=0){
  assert.match(html,/id="schoolCopyLevel"/);assert.match(html,/맞춤형 AI 상담사/);assert.doesNotMatch(html,/data-ai-question="history"/);
  assert.equal((html.match(/id="copyCurrentSchool"/g)||[]).length,1);
  const copy=html.slice(html.indexOf("$('copyCurrentSchool').addEventListener('click'"));
  for(const q of ['1. 학교 특징 분석','2. 나에게 맞는 학교','3. 다른 학교와 비교','4. 연도별 변화 분석'])assert.ok(copy.includes(q));
  assert.match(copy,/r\.school_id!==id\|\|r\.level!==tier/);assert.match(copy,/r8SchoolEdition\(r,tier,id\)/);assert.doesNotMatch(copy,/filterResults\(|schoolQuestionResults2026|schoolQuestionModes|schoolGeography2026|append2026Geography/);
  assert.equal((copy.match(/tierCall\('school'/g)||[]).length,1);assert.doesNotMatch(copy,/BeaguRegisteredMBTI\.read/);
 }else if(personalized){
  assert.equal((html.match(/id="compareAiCopy"/g)||[]).length,1);assert.doesNotMatch(html,/data-ai-question=/);
  for(const id of ['compareAiCopyHint','compareAiHandoff','compareAiFallback','compareAiStatus'])assert.ok(html.includes('id="'+id+'"'));
  for(const url of ['https://chatgpt.com/','https://claude.ai/new','https://gemini.google.com/app','https://copilot.microsoft.com/'])assert.ok(html.includes(url));
 }else{assert.match(html,/beagu-ai-questions-v1\.js/);assert.match(html,/data-ai-question="history"/);}
}
for(const page of ['search.html','search-lv1.html'])assert.doesNotMatch(read(page),/data-beagu-ai-panel/);
const js=read('js/beagu-ai-questions-v1.js');
assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|innerHTML|postMessage)\b/);
async function exercise(fails,question='features'){
 let handler, copied, selected=false;
 const output={value:'',hidden:true,focus(){},select(){selected=true}};
 const status={textContent:''};
 const button={dataset:{aiQuestion:question},addEventListener(type,fn){assert.equal(type,'click');handler=fn}};
 const panel={dataset:{schoolName:'테스트초등학교',schoolId:'1234567'},querySelector:s=>s==='textarea'?output:status,querySelectorAll:()=>[button]};
 vm.runInNewContext(js,{document:{querySelectorAll:()=>[panel]},navigator:{clipboard:{async writeText(value){if(fails)throw Error('denied');copied=value;}}}});
 await handler();
 assert.equal(output.hidden,false);
 assert.ok(output.value.includes(policy1));assert.ok(output.value.includes(policy2));if(question==='features')assert.match(output.value,/학교의 특징/);assert.match(output.value,/대상 학교: 테스트초등학교/);assert.match(output.value,/school_id=1234567/);
 assert.match(output.value,/대표성의 한계/);assert.ok(output.value.includes('[상담 완료 후 · 배구지수에서 이어가기]'));assert.match(output.value,/선생님께 추천하는 다음 이야기/);
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.20.14')>=0){assert.ok(output.value.includes("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요."));assert.equal(output.value.split("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.").length,2);}
 if(fails){assert.equal(selected,true);assert.match(status.textContent,/직접 복사/);}else{assert.equal(copied,output.value);assert.match(status.textContent,/복사되었습니다/);}
}
for(const question of ['features','fit','compare','history']){await exercise(false,question);await exercise(true,question);}
const m=JSON.parse(read('release-info.json')),c=JSON.parse(read('release-candidate.json'));
if(releaseContract.compare(m.version,'v1.20.14')>=0){const html=read('school-report.html'),copy=html.slice(html.indexOf("$('copyCurrentSchool').addEventListener('click'"));assert.ok(copy.indexOf("if(!stillCurrent())throw Error('changed');",copy.indexOf('AI 분석 지시:'))<copy.indexOf("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요."));assert.ok(copy.indexOf("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.")<copy.indexOf("await navigator.clipboard.writeText(lines.join"));assert.equal(copy.split("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.").length,2);}
assert.ok(releaseContract.hasFeature('publicAiGuide',m.version));assert.equal(m.version,c.version);assert.equal(m.commit,null);assert.equal(m.environment,'candidate');
console.log('AI guide, conservative robots, fixed prompts, clipboard success/fallback, release metadata PASS');

if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.29.08.00')>=0){
 const compareSource=read('js/statistics-compare.js');
 new vm.Script(compareSource);
 const section=compareSource.slice(compareSource.indexOf('  const compareAiInstructions='),compareSource.indexOf('  function renderTable()'));
 assert.ok(section.includes('공통 자료 충족률'));assert.ok(section.includes('레이더 차트'));assert.ok(section.includes('필수조건'));assert.ok(section.includes('적합도'));
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:true,dataset:{},focus(){},select(){this.selected=true}});return nodes.get(id)};
 let stored='token',copied='',fail=false;
 const cell=v=>({textContent:typeof v==='string'?v:v.text,querySelector:s=>typeof v==='object'&&s===v.marker?{}:null});
 const row=(label,values,group=false)=>({classList:{contains:k=>group&&k==='compare-group'},cells:[cell(label),...values.map(cell)]});
 const state={authLevel:0,sessionToken:'token',authEpoch:1,selected:[{id:'1111111',year:2026},{id:'2222222',year:2026}],ready:true,questionCatalog:{},approvedBySchool:new Map([['1111111',{}],['2222222',{}]]),approvedLoading:new Set(),public2026Loading:new Set(),public2026Error:new Set(),directory:new Map([['1111111',{school_name:'가람초등학교'}],['2222222',{school_name:'나래초등학교'}]])};
 const elements={results:{hidden:false},table:{tBodies:[{rows:[row('2026년 · 교직문화',[],true),row('Q01 · 업무',[{text:'값 A',marker:'.compare-approved-value'},'승인된 값 없음']),row('기본사항',[],true),row('학생 수',[{text:'100명',marker:'.compare-approved-value'},{text:'200명',marker:'.compare-approved-value'}]),row('2026년 · 교직문화',[],true),row('Q31 · 비공개',['SECRET','SECRET']),row('Q50 · 비공개',['SECRET','SECRET']),row('Q51 · 비공개',['SECRET','SECRET'])]}]},lv2Upgrade:{hidden:true},authCard:{hidden:true}};
 const ctx={state,elements,$,SESSION_KEY:'session',localStorage:{getItem:()=>stored},encodeSelection:()=>state.selected.map(e=>e.id+':'+e.year).join(','),labelForSchool:()=> '지역',URL,window:{location:{origin:'https://baeguindex.com'}},navigator:{clipboard:{async writeText(v){if(fail)throw Error('denied');copied=v}}}};
 const api=vm.runInNewContext(section+'\n({updateCompareAi,copyCompareAi,compareAiAllowed,compareAiReady,buildCompareAiText})',ctx);
 api.updateCompareAi();assert.equal($('compareAiHandoff').hidden,true);await api.copyCompareAi();assert.equal(copied,'');
 state.authLevel=1;api.updateCompareAi();await api.copyCompareAi();assert.equal(copied,'');
 state.authLevel=2;state.authEpoch++;api.updateCompareAi();assert.equal($('compareAiHandoff').hidden,false);assert.match($('compareAiCopyHint').textContent,/2개 학교/);
 api.updateCompareAi(true);assert.match($('compareAiCopyHint').textContent,/가람초등학교 2026년: 세부 조사자료 확인/);assert.match($('compareAiCopyHint').textContent,/나래초등학교 2026년: 조사자료 미확인/);
 await api.copyCompareAi();assert.match(copied,/값 A/);assert.ok(copied.includes('[상담 완료 후 · 배구지수에서 이어가기]'));assert.match(copied,/교직문화 궁합 점수·순위를 보류/);const payload=JSON.parse(copied.split('===== 비교 데이터 (값 배열은 비교 대상 순서와 일치) =====\n')[1]);assert.equal(payload.비교대상[0].조사자료_확인상태,'세부 조사자료 확인');assert.equal(payload.비교대상[1].조사자료_확인상태,'조사자료 미확인');assert.equal(payload.비교항목.find(x=>x.항목==='학생 수').자료종류,'공식 학교정보');assert.doesNotMatch(copied,/SECRET|Q31 · 비공개|Q50 · 비공개|Q51 · 비공개/);assert.match($('compareAiStatus').textContent,/복사했습니다/);
 api.updateCompareAi();assert.match($('compareAiStatus').textContent,/복사했습니다/);
 fail=true;await api.copyCompareAi();assert.equal($('compareAiFallback').hidden,false);assert.equal($('compareAiFallback').selected,true);
 stored='other';api.updateCompareAi();assert.equal($('compareAiFallback').value,'');assert.equal($('compareAiHandoff').hidden,true);
 stored='token';api.updateCompareAi();state.approvedLoading.add('1111111');assert.equal(api.compareAiReady(),false);state.approvedLoading.clear();state.public2026Error.add('1111111');assert.equal(api.compareAiReady(),false);state.public2026Error.clear();
 state.selected=[{id:'1111111',year:2026},{id:'1111111',year:2025}];api.updateCompareAi();assert.match($('compareAiCopyHint').textContent,/1개 학교\(2개 학교·연도 조합\)/);
 console.log('PASS personalized comparison: level gate, stored-token revocation, selection count, clipboard success/fallback, private questions, loading/error and stable status');
}

// Keep identical fixed follow-up rules across the three prompt producers.
const returnBlocks=['school-report.html','js/statistics-compare.js','js/beagu-ai-questions-v1.js','js/beagu-region-compare-ai-v1.js'].map(path=>{
 const source=read(path),marker='[상담 완료 후 · 배구지수에서 이어가기]';
 assert.equal(source.split(marker).length,2,path);
 const match=source.slice(source.indexOf(marker)-1).match(/^"(?:[^"\\]|\\.)*"/);
 assert.ok(match,path);return JSON.parse(match[0]);
});
assert.equal(new Set(returnBlocks).size,1);
const returnBlock=returnBlocks[0];
for(const phrase of ['첫 메뉴 안내','중간 응답에는 추천을 붙이지 마세요','Markdown 링크','실제 인간용 공개','개인정보','인증코드','기존 인증 및 공개 정책','게임기록훈장·배구공과 교직문화 조사 점수는 별개','자발적'])assert.ok(returnBlock.includes(phrase),phrase);
for(const path of ['school-report.html','search.html','statistics.html','survey.html','culture-reports.html','work-environment.html','school-mbti.html','games.html','teacher-volleyball.html','challenge.html','ai-guide.html','teacher-transfer.html','democratic-culture.html','research.html']){assert.ok(returnBlock.includes('https://baeguindex.com/'+path));assert.ok(read(path).length>0,path);}
assert.ok(returnBlock.includes('https://baeguindex.com/survey.html#tc-region-stories'));
assert.ok(returnBlock.includes('https://baeguindex.com/survey.html#tc-history'));
assert.match(read('statistics.html'),/statistics-compare\.js\?v=20270101-regionai1/);
console.log('PASS personalized return-link instructions: shared rule, existing route files, opt-out, privacy and cache key');
