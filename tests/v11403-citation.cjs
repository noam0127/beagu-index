'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const base = '97553dc4d977b8f17c4fab4c2027f2263c9c7eac';
const read = path => fs.readFileSync(path,'utf8');
const before = path => execFileSync('git',['show',base+':'+path],{encoding:'utf8'});
const research = read('research.html');
const meta = JSON.parse(research.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
assert.equal(meta.mainEntity['@type'],'Report');
assert.equal(meta.mainEntity.version,'v1.14.03');
assert.equal(meta.mainEntity.url,'https://baeguindex.com/research.html');
for(const id of ['citation','survey-history','q50-2026-11-27']) assert.equal(research.split('id="'+id+'"').length-1,1);
for(const value of ['237건(30.2%)','133건(16.9%)','119건(15.2%)','유효 응답 785건','2026년 11월 27일 확인']) {
  assert.ok(before('research.html').includes(value));
  assert.ok(research.includes(value));
}
assert.deepEqual([237,133,119].map(n=>(100*n/785).toFixed(1)),['30.2','16.9','15.2']);
assert.match(research,/학교별 Q50 결과 또는 학교별 응답 수를 제공하지 않습니다/);
assert.match(research,/전체 응답 보기 목록이 아닙니다/);
for(const path of ['methodology.html','ai-guide.html','llms.txt']) assert.ok(read(path).includes('research.html#citation'));
for(const path of ['robots.txt','sitemap.xml']) assert.equal(read(path),before(path));
const originalGuide=before('ai-guide.html');
assert.equal(read('ai-guide.html').replace('<p>공개 조사보고서: <a href="research.html#citation">출처·고정 인용 주소·집계 기준일·수정 이력</a>. 보고서에 명시된 공개 범위와 해석 한계를 준수하세요.</p>\n',''),originalGuide);
assert.deepEqual(research.match(/<script defer[^>]*>/g),before('research.html').match(/<script defer[^>]*>/g));
const changed=execFileSync('git',['diff','--name-only',base,'HEAD'],{encoding:'utf8'}).trim().split('\n').sort();
assert.deepEqual(changed,['.github/workflows/v11403-citation-code-only.yml','ai-guide.html','llms.txt','methodology.html','research.html','tests/v11403-citation.cjs'].sort());
console.log('v1.14.03 citation checks passed: unchanged public figures, fixed anchors, Report metadata, links, crawler rules, AI policy and allowed file scope.');
