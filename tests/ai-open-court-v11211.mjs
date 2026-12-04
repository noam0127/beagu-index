import releaseContract from './helpers/release-contract.cjs';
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
assert.match(read('index.html')+read('about.html'),/href="ai-guide\.html"/);
const guide=read('ai-guide.html').replace('js/visit-stats.js?v=11405-11514','js/visit-stats.js?v=11405').replace('js/visit-stats.js?v=12300-load2','js/visit-stats.js?v=11405');
const policy1="AI 활용 안내: 이 자료는 이용자의 인증 레벨에 따라 제공되며, ChatGPT, Gemini, Claude 등 외부 AI를 활용한 개인 맞춤형 분석에 사용할 수 있습니다. 다만 무단 대량 수집, 인증 권한 우회 및 인증 제한 자료의 불특정 다수를 대상으로 한 재배포는 금지합니다.",policy2="AI는 조사 연도, 문항의 의미, 점수 방향, 비교집단 및 대표성의 한계를 고려하여 분석해야 합니다. 확인되지 않은 정보를 추정하거나 학교 및 개인의 우열을 단정하지 마세요.";
for(const path of ['ai-guide.html','llms.txt']){assert.ok(read(path).includes(policy1));assert.ok(read(path).includes(policy2));}
assert.match(guide,/학교 전체 교직원을 대표하지 않/);
if(guide.includes('개인화 질문 복사와 학교정보 복사는 별도 기능입니다')){assert.match(guide,/어느 기능도 외부 AI로 자동 전송하지 않으며/);assert.match(guide,/인증정보는 복사 자료에 포함하지 않습니다/);assert.match(guide,/이용자가 인증된 열람 범위/);}else assert.match(guide,/자동 수집하거나 외부 AI에 전송하지 않습니다/);
const jsonld=/<script type="application\/ld\+json">(.*?)<\/script>/gs; for(const match of guide.matchAll(jsonld)) JSON.parse(match[1]); assert.doesNotMatch(guide.replace(jsonld,'').replace(/<script defer src="js\/beagu-communication-court-v11406\.js\?v=(?:11406|11500-phase1|11500-phase1-11508-compact|11500-phase1-11508-compact-11515-preview|11500-phase1-11508-compact-11513-polished2-11515-preview|11800-ui1)"><\/script>/,'').replace("<script defer src=\"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js\"></script><script defer src=\"js/supabase-config.js\"></script><script defer src=\"js/beagu-measurement-v1.js?v=11402\"></script><script defer src=\"js/visit-stats.js?v=11405\"></script><script defer src=\"js/beagu-home-notice-public-v1.js?v=11405\"></script>",''),/<script|<iframe|<form/i);
for(const page of ['school-report.html','statistics.html']){
 const html=read(page);
 assert.equal((html.match(/data-beagu-ai-panel/g)||[]).length,1);
 if(page==='school-report.html'&&releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.24.00')>=0){
  assert.match(html,/id="schoolCopyLevel"/);assert.match(html,/맞춤형 AI 상담사/);assert.doesNotMatch(html,/data-ai-question="history"/);
  assert.equal((html.match(/id="copyCurrentSchool"/g)||[]).length,1);
  const copy=html.slice(html.indexOf("$('copyCurrentSchool').addEventListener('click'"));
  for(const q of ['1. 학교 특징 분석','2. 나에게 맞는 학교','3. 다른 학교와 비교','4. 연도별 변화 분석'])assert.ok(copy.includes(q));
  assert.match(copy,/r\.school_id!==id\|\|r\.level!==tier/);assert.match(copy,/r8SchoolEdition\(r,tier,id\)/);assert.match(copy,/filterResults\(r\.schoolQuestionResults2026\)/);
  assert.equal((copy.match(/tierCall\('school'/g)||[]).length,1);assert.doesNotMatch(copy,/BeaguRegisteredMBTI\.read/);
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
 assert.match(output.value,/대표성의 한계/);
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.20.14')>=0){assert.ok(output.value.endsWith("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요."));assert.equal(output.value.split("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.").length,2);}
 if(fails){assert.equal(selected,true);assert.match(status.textContent,/직접 복사/);}else{assert.equal(copied,output.value);assert.match(status.textContent,/복사되었습니다/);}
}
for(const question of ['features','fit','compare','history']){await exercise(false,question);await exercise(true,question);}
const m=JSON.parse(read('release-info.json')),c=JSON.parse(read('release-candidate.json'));
if(releaseContract.compare(m.version,'v1.20.14')>=0){const html=read('school-report.html'),copy=html.slice(html.indexOf("$('copyCurrentSchool').addEventListener('click'"));assert.ok(copy.indexOf("if(!stillCurrent())throw Error('changed');",copy.indexOf('AI 분석 지시:'))<copy.indexOf("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요."));assert.ok(copy.indexOf("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.")<copy.indexOf("await navigator.clipboard.writeText(lines.join"));assert.equal(copy.split("분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.").length,2);}
assert.ok(releaseContract.hasFeature('publicAiGuide',m.version));assert.equal(m.version,c.version);assert.equal(m.commit,null);assert.equal(m.environment,'candidate');
console.log('AI guide, conservative robots, fixed prompts, clipboard success/fallback, release metadata PASS');
