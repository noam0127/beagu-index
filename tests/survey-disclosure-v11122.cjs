const releaseContract=require('./helpers/release-contract.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const polished=releaseContract.hasFeature('minimalHomeAndPrivateEditorialUi',JSON.parse(read('release-info.json')).version);
const notice="본 수치는 익명·자발적 설문 응답을 바탕으로 산출된 인식조사 결과입니다. 응답자의 교원 신분과 실제 학교 소속이 확인되지 않았을 수 있으며, 해당 학교 전체의 교직문화를 대표하지 않습니다.";
for(const p of [...(polished?[]:['home.html']),'school-report.html','statistics.html','js/school-search-card-v1.js','js/beagu-home-schools-v1.js']) assert.ok(read(p).includes(notice),p);
for(const p of ['home.html','search.html','search-lv1.html','school-report.html','statistics.html'])assert.ok(read(p).includes('styles/beagu-survey-disclosure-v1.css'),p);
assert.ok(read('js/school-search-card-v1.js').includes('simple_report'));
assert.ok(read('js/statistics-compare.js').includes('1,458개교'));
const releaseVersion=JSON.parse(read('release-info.json')).version;
const personal=releaseContract.hasFeature('personalSchoolFeed',releaseVersion);
assert.ok(releaseContract.hasFeature('surveyDisclosure',releaseVersion),'Supported disclosure-preserving release');
// Refuse a fresh export that puts protected survey denominators back into Pages.
require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'helpers/region-response-privacy.mjs'),'--check'],{stdio:'inherit'});
console.log('survey disclosure static contract passed');
const snapshot=JSON.parse(read('data/public-lv0-percentiles-v1.2.json'));
assert.match(snapshot.percentile_methods['2025'],/1,458개교/);
if(polished){if(!personal)assert.match(read('home.html'),/관심도 집계이며 학교의 교직문화 평가나 우열을 뜻하지 않습니다/);assert.match(read('home.html'),/href="methodology.html"/);}else assert.ok(read('home.html').includes('교육부·교육청의 공식 평가가 아닙니다'));
assert.ok(read('js/statistics-compare.js').includes('공개 자료에서 확인되지 않음'));
assert.match(read('school-report.html'),/학교별 응답 건수 비공개 · 백분위 비교 모집단/);
assert.equal(read('methodology.html').split('설문 참여자를 찾아내려는 시도가 있었기 때문에, 참여한 선생님들을 보호하기 위해 개별 학교의 응답 건수는 공개하지 않습니다.').length,2);
for(const p of ['js/school-search-card-v1.js','js/beagu-home-schools-v1.js']){if(releaseContract.hasFeature('surveyCardMetadata',releaseVersion)){assert.doesNotMatch(read(p),/유효 응답 건수: 공개 자료에서 확인되지 않음/,p);if(p!=='js/school-search-card-v1.js'||!releaseContract.hasFeature('compactSurveyCardMetadata',releaseVersion))assert.match(read(p),/1,458개교/,p);}else assert.ok(read(p).includes('공개 자료에서 확인되지 않음'),p);}
if(releaseContract.hasFeature('compactSurveyCardMetadata',releaseVersion)){
 assert.doesNotMatch(read('js/school-search-card-v1.js'),/card\.append\(el\('p','beagu-survey-meta'/);
 assert.match(read('js/school-search-card-v1.js'),/beagu-survey-limit/);
 assert.doesNotMatch(read('js/beagu-home-school-search-v1.js'),/createElement\(['"]p['"]\)[^\n]*beagu-survey-meta/);
}else if(releaseContract.hasFeature('surveyCardMetadata',releaseVersion))assert.match(read('js/school-search-card-v1.js'),/if\(metadata\)card\.append\(el\('p','beagu-survey-meta',metadata\)\)/,'No empty metadata paragraph');

if(!polished)assert.ok(read('home.html').includes('개별 사실의 확인이나 학교·교직원의 우열을 판정한 결과가 아닙니다.'));
assert.equal(JSON.parse(read('release-candidate.json')).version,releaseVersion,'Candidate and release metadata must agree');

for(const p of ['games.html','js/arcade-school-picker-v1.js','js/arcade-result-share-v1.js'])assert.ok(read(p).includes("게임 속 상황과 난이도는 실제 학교의 근무환경이나 특정 교직원의 행동을 재현·평가한 결과가 아닙니다."),p);
assert.ok(read('js/arcade-result-share-v1.js').includes('가상 게임 기록 · 실제 학교의 근무환경 및 교직원 행동 평가가 아님'));
for(const p of ['search.html','search-lv1.html']){
 const h=read(p);
 if(personal){require('./helpers/personal-school-feed-contract.cjs').schoolSurface(h);if(require('./helpers/region-feed-contract.cjs')(h,p)){assert.ok(h.includes('지역 추천은 최근 탐색 기록과 공개 자료에 기반한 참고 정보이며, 지역별 교직문화의 우열을 뜻하지 않습니다.'),p+' region recommendation disclaimer preserved');}else assert.ok(h.includes('관심도 집계이며 지역별 교직문화의 우열을 뜻하지 않습니다.'),p+' region disclaimer preserved');}
 else assert.ok(h.includes('관심도 집계이며 학교의 교직문화 평가나 우열을 뜻하지 않습니다.'),p);
}
if(personal){const h=read('home.html');require('./helpers/personal-school-feed-contract.cjs').homeSurface(h);assert.doesNotMatch(h,/id="beaguTodaySchoolFeed"|today-school-feed-v1\.js/);}
assert.doesNotMatch(read('home.html'),/aria-label="(?:상위권|하위권) 학교"/);
