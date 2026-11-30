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
assert.match(read('index.html'),/href="ai-guide\.html"/);
const guide=read('ai-guide.html');
assert.match(guide,/학교 전체 교직원을 대표하지 않/);
assert.match(guide,/자동 수집하거나 외부 AI에 전송하지 않습니다/);
assert.doesNotMatch(guide,/<script|<iframe|<form/i);
for(const page of ['school-report.html','statistics.html']){
 const html=read(page);
 assert.equal((html.match(/data-beagu-ai-panel/g)||[]).length,1);
 assert.match(html,/beagu-ai-questions-v1\.js/);
 assert.match(html,/data-ai-question="history"/);
}
for(const page of ['search.html','search-lv1.html'])assert.doesNotMatch(read(page),/data-beagu-ai-panel/);
const js=read('js/beagu-ai-questions-v1.js');
assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|innerHTML|postMessage)\b/);
async function exercise(fails){
 let handler, copied, selected=false;
 const output={value:'',hidden:true,focus(){},select(){selected=true}};
 const status={textContent:''};
 const button={dataset:{aiQuestion:'features'},addEventListener(type,fn){assert.equal(type,'click');handler=fn}};
 const panel={dataset:{schoolName:'테스트초등학교',schoolId:'1234567'},querySelector:s=>s==='textarea'?output:status,querySelectorAll:()=>[button]};
 vm.runInNewContext(js,{document:{querySelectorAll:()=>[panel]},navigator:{clipboard:{async writeText(value){if(fails)throw Error('denied');copied=value;}}}});
 await handler();
 assert.equal(output.hidden,false);
 assert.match(output.value,/학교의 특징/);assert.match(output.value,/대상 학교: 테스트초등학교/);assert.match(output.value,/school_id=1234567/);
 assert.match(output.value,/대표성 한계/);
 if(fails){assert.equal(selected,true);assert.match(status.textContent,/직접 복사/);}else{assert.equal(copied,output.value);assert.match(status.textContent,/복사되었습니다/);}
}
await exercise(false);await exercise(true);
const m=JSON.parse(read('release-info.json')),c=JSON.parse(read('release-candidate.json'));
assert.ok(['v1.12.11','v1.13.00','v1.13.01','v1.13.02','v1.13.03','v1.13.04'].includes(m.version));assert.equal(m.version,c.version);assert.equal(m.commit,null);assert.equal(m.environment,'candidate');
console.log('AI guide, conservative robots, fixed prompts, clipboard success/fallback, release metadata PASS');
