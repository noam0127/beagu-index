'use strict';
/*
 * v2.02.28 후속(로컬 누적 2차) 계약 검증 — 정적, 네트워크·브라우저 없음.
 *  1) 백로그 54: 2026 조사 Q37 배구 공개 집계 뷰 후보 + 홈 주제피드 「배구하는/안 하는 학교·지원청」
 *     (Lv.0 공개·교육지원청 집계만·개별 학교 없음·방문마다 랜덤 회전·표 없으면 조용히 생략)
 *  2) 백로그 55: 지역 카드 숫자의 「학교당 평균(2026)」 라벨 + aria-label 의미 일치
 *  3) 백로그 56: survey.html 참여통계 지도 기준일·공개 학교 기준, 보호 문구 정리, 이전 공개 기준
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0;
const check=(name,cond)=>{assert.ok(cond,name);passed+=1;};

// ── 1) 백로그 54 — 배구 주제피드 + 공개 집계 뷰 후보 ────────────────────────
const topicJs=read('js/beagu-home-topic-rows-v1.js');
const regionJs=read('js/region-personal-feed-v1.js');
const sql=read('sql/20261226230000_beagu_region_2026_volleyball_v1.sql');
const homeHtml=read('home.html');
check('volleyball SQL view name',/create or replace view public\.beagu_region_2026_volleyball_v1/.test(sql));
check('volleyball SQL is candidate only (미적용 표시)',sql.includes('미적용 후보')&&sql.includes('운영 DB 미적용'));
check('volleyball SQL small-group protection (n_answered >= 10)',/having count\(\*\) >= 10/.test(sql));
check('volleyball SQL Q37 options: 배구 counts[0], 운영하지 않는다 counts[13]',sql.includes("q->'counts'->>0")&&sql.includes("q->'counts'->>13"));
check('volleyball SQL exposes no school id/name column',!/school_id\s*,/.test(sql.split('select scope,')[1]||'')&&!/school_name/.test(sql));
check('volleyball SQL anon select only',/revoke all on public\.beagu_region_2026_volleyball_v1 from public, anon, authenticated/.test(sql)&&/grant select on public\.beagu_region_2026_volleyball_v1 to anon, authenticated/.test(sql));
check('volleyball SQL 창원/세종 office normalization matches 2026 region tables',sql.includes("'창원교육지원청(마산센터)', '창원교육지원청(진해센터)') then '창원교육지원청'")&&sql.includes("'세종특별자치시교육청', '교육부') then ''"));

check('topic rows: two volleyball topic ids/titles',topicJs.includes("id:'region-volleyball-yes'")&&topicJs.includes("id:'region-volleyball-no'")&&topicJs.includes("title:'배구하는 지원청'")&&topicJs.includes("title:'배구 안 하는 지원청'"));
check('topic rows: volleyball rows marked visitRotate',(topicJs.match(/order:5[35],visitRotate:true/g)||[]).length===2);
check('topic rows: eligibility n_answered >= 10 and office profiles only',topicJs.includes('nA<10')&&topicJs.includes("p?.kind==='office'"));
check('topic rows: no level gate on volleyball rows',/region-volleyball-yes[\s\S]{0,200}visitRotate:true/.test(topicJs)&&!/level.*volleyball/.test(topicJs));
check('topic rows: disclaimer school quality/transfer preference',(topicJs.match(/학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요/g)||[]).length>=2);
check('topic rows: visit rotation mixer + visit salt',topicJs.includes('function mixVisitTopics(')&&topicJs.includes('TOPIC_VISIT_SALT=Math.random()')&&topicJs.includes('mixVisitTopics(activeSources().flatMap(sourceDescriptors)'));
check('region feed: volleyball public table fetch (anon REST)',regionJs.includes("VOLLEYBALL_TABLE='beagu_region_2026_volleyball_v1'")&&regionJs.includes('/rest/v1/'+String.fromCharCode(39)+'+VOLLEYBALL_TABLE'));
check('region feed: missing/failed table returns null (feed unaffected)',regionJs.includes('if(!res.ok)return null;')&&regionJs.includes('return Array.isArray(rows)?rows:null;'));
check('region feed: home only fetch + passed into regionTopics',regionJs.includes('const vball=volleyballSettled?volleyballRows:null;')&&regionJs.includes('volleyball:vball')&&regionJs.includes('volleyball:input.volleyball'));
const feedSha=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'js/region-personal-feed-v1.js'))).digest('hex').slice(0,12);
check('home cache keys bumped for topic rows and region feed',homeHtml.includes('js/beagu-home-topic-rows-v1.js?v=20261230-v202238p')&&homeHtml.includes('js/region-personal-feed-v1.js?v='+feedSha));

// ── 2) 백로그 55 — 지역 카드 학교당 평균 라벨 ───────────────────────────────
const cardJs=read('js/beagu-home-feed-card-v1.js');
const cardCss=read('styles/beagu-home-feed-card-v1.css');
check('feed card: region metric aria labels',cardJs.includes("student_count:'학교당 평균 학생 수'")&&cardJs.includes("teacher_total:'학교당 평균 초등 정교사 수'")&&cardJs.includes("male_teacher_ratio:'학교별 비율 평균 남교사 비율'")&&cardJs.includes("second_grade_teacher_ratio:'학교별 비율 평균 2급 정교사 비율'"));
check('feed card: 카드에 작게 학교당 평균(2026) — region only',cardJs.includes("if(!school)affiliation.append(doc.createTextNode(' · '),element('span','beagu-feed-basis','학교당 평균(2026)'))"));
check('feed card: aria label + explanation use region label, school keeps spec.full',cardJs.includes('const full=school?spec.full:(regionMetricLabels[spec.key]||spec.full);')&&cardJs.includes("metric.setAttribute('aria-label',full+' '+display+' · 설명 보기');")&&cardJs.includes("explain(metric,full+' '+display+' · '+spec.description+basis"));
check('feed card css: baseline label inline, inherits line-height',/\.beagu-feed-basis\{font-size:10\.5px;line-height:inherit;/.test(cardCss));
for(const page of ['home.html','recent-schools.html','search.html','search-lv1.html','school-report.html']){
 const h=read(page);
 check('feed card js key bumped '+page,h.includes('js/beagu-home-feed-card-v1.js?v=20261226-v202228b'));
}
const report=read('school-report.html');
check('feed card css near-hash updated on school-report',report.includes('styles/beagu-home-feed-card-v1.css?v=nearby-f65e0cdd8bee'));
for(const page of ['home.html','recent-schools.html','search.html','search-lv1.html'])
 check('feed card css key bumped '+page,read(page).includes('styles/beagu-home-feed-card-v1.css?v=20261226-v202228b'));

// ── 3) 백로그 56 — survey.html 참여통계 지도 기준·문구 ──────────────────────
const survey=read('survey.html');
const participate=read('participate.html');
const partJs=read('js/beagu-history-participation-v12802.js');
check('privacy note: school info used for school-level statistics',participate.includes('id="beaguSelfSurveyAnonymityNote" class="tc-privacy-note">입력한 학교는 학교 단위 조사 통계에 쓰이고, 응답 내용은 개인 계정과 연결하지 않습니다. 그 밖의 개인정보는 일괄 받지 않습니다.</p>'));
check('old misleading wording removed',!participate.includes('학교를 입력하더라도 통계 집계·개별 계정과 연결되지 않으며'));
check('map basis label element next to map title',survey.includes('<h2 id="tc-region-map-title">목소리가 모여 우리의 이야기가 됩니다</h2>\n<p class="tc-map-basis" id="tc-region-map-basis">기준일 확인 중 · 공개 학교 기준</p>'));
check('map basis computed from asOf in JS',partJs.includes("basisText='기준일 '+asOfText+' · 공개 학교 기준'")&&partJs.includes("headingBasis.textContent=basisText")&&partJs.includes("make('div','tc-map-basis',basisText)"));
check('map svg aria label linked to basis',partJs.includes("'aria-label':'대한민국 17개 시도 참여 지도 · '+basisText"));
// v2.02.45: 4년 통계로 문구를 갱신하고 이전 공개 누계 기준은 각주로 보존한다.
check('historical heading shows 2023~2025 re-aggregate with previous baseline footnote (static + JS)',survey.includes('id="tc-historical" class="tc-note">2023~2025 다시 집계 18,983건 · 공개 학교 4,163곳</p>')&&survey.includes('2023~2025 누적 18,797건 · 4,177개교 (이전 공개 기준)')&&survey.includes("el('tc-historical').textContent='2023~2025 다시 집계 18,983건 · 공개 학교 4,163곳';"));
check('participation script cache key bumped',survey.includes('js/beagu-history-participation-v12802.js?v=20270101-survey7"'));
// v2.02.45: 공개 테이블 실측(2026-12-31 11:56 KST) 스냅샷 — 17개 시도, 1,188/6,335, 2026-12-31T02:56:48.355Z.
const m=survey.match(/<script type="application\/json" id="tc-region-map-data">([\s\S]*?)<\/script>/);
const mapData=JSON.parse(m[1]);
check('map snapshot refreshed (17 regions, 1188/6335, asOf, public_valid scope)',mapData.regions.length===17&&mapData.regions.reduce((a,r)=>a+r.schools,0)===1188&&mapData.regions.reduce((a,r)=>a+r.eligible,0)===6335&&mapData.asOf==='2026-12-31T02:56:48.355Z'&&mapData.scope==='public_valid_school_participation_v1');
console.log('PASS v2.02.28 후속 local batch contract: '+passed+' checks');
