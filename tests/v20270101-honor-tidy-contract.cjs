// v20270101 명예의 전당 정리 계약 — 탭 분리·맨 위 요약·금메달 기본·0곳 정리·도감 접기·게임명 현행화·내 학교 (명예포인트 보류 준수)
'use strict';
const fs = require('fs'), path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 260) : '')); } };
const KEY = '20270101-honor1';
const hall = read('honor-hall.html'), regionHall = read('region-honor-hall.html');
const explorer = read('js/beagu-honor-explorer-v1.js'), regionJs = read('js/beagu-region-honor-v1.js');
const guide = read('js/beagu-honor-item-guide-v12603.js'), core = read('js/beagu-honor-core-v12310.js');
const medals = read('js/beagu-game-medals-v12304.js');

// 1) 범위 탭 = 한 화면: 학교 명예의 전당에는 학교만, 지역·교육지원청·대한민국은 region-honor-hall.html 탭
check('honor-hall: 지역/교육지원청 섹션 제거', !hall.includes('honor-collective-province') && !hall.includes('honor-collective-office') && !hall.includes('data-collective-placeholder'));
check('honor-hall: 학교 검색·학교 섹션·도감만 남김', ['honor-search-panel', 'honor-live', 'honor-explorer', 'honor-guide'].every(id => hall.includes('id="' + id + '"')));
check('상단 탭 4개가 범위 페이지로 연결', ['province', 'office', 'national'].every(s => hall.includes('data-region-honor-tab="' + s + '"') && regionHall.includes('data-region-honor-tab="' + s + '"') && regionHall.includes('region-honor-hall.html?scope=' + s)));
check('explorer가 사라진 집단 섹션을 참조하지 않음', !explorer.includes('honor-collective'));
check('region-honor-hall: 탭에서 참여 훈장 도감·전체 명단(접기) 제공', regionHall.includes('id="region-honor-live"') && regionJs.includes('mountOverview(host,kind);return;') && regionJs.includes("foldList('전체 '") && regionJs.includes('region-honor-selected'));

// 2) 맨 위 한 줄 요약 — 실제 데이터 계산, 하드코딩 없음
check('요약 스트립이 히어로 바로 아래', hall.indexOf('<p class="honor-summary" id="honor-summary"') > hall.indexOf('</section>') && hall.indexOf('<p class="honor-summary" id="honor-summary"') < hall.indexOf('class="region-honor-tabs"'));
check('요약: 데이터에서 계산(4개년 금메달·3개년 은메달·게임 TOP10 고유 학교·명부 기준일)', explorer.includes('function renderSummary()') && explorer.includes('"4개년 금메달 "+fmt(natGroups[4].length)') && explorer.includes('"3개년 은메달 "+fmt(natGroups[3].length)') && explorer.includes('new Set();for(const k of m.keys)for(const r of natTrophies[k].rows)ids.add(r.id)') && explorer.includes('"명부 기준 "+dirDate') && !explorer.includes('425개교') && !explorer.includes('980개교'));
check('기준일은 명부 generated_at에서 계산(KST)', explorer.includes('Date.parse(data?.generated_at)') && explorer.includes('new Date(t+9*3600000).toISOString().slice(0,10)'));

// 3) 기본 선택 = 금메달 (지역·교육지원청은 보유 기관이 있는 최상위 훈장)
check('explorer 기본 선택 금메달', explorer.includes('let mp=initialKind??4') && explorer.includes('for(let i=4;i>=0;i--)if(groups[i].length){mp=i;return;}'));
check('지역·교육지원청 기본 선택 = 보유 기관이 있는 최상위 훈장', regionJs.includes('for(const m of registry.ordered(medals)){') && regionJs.includes('if(!pick)pick=m.key;'));

// 4) 빈 카드 정리
check('explorer: 0개교 훈장 카드 숨김', explorer.includes('b.hidden=!!groups&&groups[i].length===0&&i!==mp') && explorer.includes('b.hidden=!!trophies&&trophies[k].rows.length===0&&k!==tp') && read('styles/beagu-honor-explorer-v1.css').includes('.hex-card[hidden]{display:none}'));
check('explorer: 게임기록훈장 0개교 범위는 한 줄 안내', explorer.includes('trophyTotal===0') && explorer.includes('이 범위에는 게임기록훈장 획득 학교가 없습니다 (0개교).'));
check('지역: 0곳 등급 카드 숨기고 한 줄 안내', regionJs.includes("if(!n){empty.push(shortMedalName(m));continue;}") && regionJs.includes("note.textContent=empty.length?('보유 기관 없음: '+empty.join(' · ')):''") && !regionJs.includes('해당 훈장 보유 기관 없음 (0곳)'));

// 5) 훈장 도감 접기 + 간결한 조건 표(학교/개인 챌린지 구분) — 명예포인트 표시·하단 고지 보존
check('도감 전체가 기본 닫힘 details', hall.includes('<details class="honor-guide-details"><summary class="honor-guide-summary">') && !hall.includes('<details class="honor-guide-details" open'));
check('도감 그룹 모두 기본 닫힘', !/group\([^\n]*,\s*true\)/.test(guide) && guide.includes('function group(title,desc,open=false)'));
check('도감 학교/개인 챌린지 훈장 구분', guide.includes('family("학교 훈장")') && guide.includes('family("개인 챌린지 훈장")'));
check('도감 명예포인트 표시 보존', guide.includes('p.points+" P · 조사 명예포인트"') && guide.includes('네 분야 최대 9 P') && guide.includes('core.weight(r)/4+" P"'));
check('하단 명예포인트 고지 그대로', hall.includes('<footer>명예포인트는 참여 기록에 대한 감사 표시이며 배구지수, 학교의 우열, 교육의 질을 평가하지 않습니다. 비공개 조사 기록은 열람 권한 밖에서 표시하지 않습니다.</footer>'));

// 6) 게임기록훈장 현행화 — 실제 게임명, 볼리 토스는 공식 스냅샷에 없음
check('게임기록훈장 이름 현행화(코어)', core.includes('volleyFastest:"선생님배구 최단시간",volleyScore:"선생님배구 최고포인트",runScore:"험난한 교직생활 최고포인트"'));
check('게임기록훈장 이름 현행화(메달)', medals.includes('label:"선생님배구 최단시간"') && medals.includes('label:"선생님배구 최고포인트"') && medals.includes('label:"험난한 교직생활 최고포인트"') && !medals.includes('label:"교직생활 최고포인트"'));
check('공식 게임 스냅샷은 4개 분야만(볼리 토스 카테고리 없음 — 가짜 0건 카드 금지)', core.includes('const categories=["total","volleyFastest","volleyScore","runScore"];') && !explorer.includes('bollyToss') && !regionJs.includes('bollyToss'));

// 7) 내 학교 찾기 — 검색 결과 클릭 시 바로 이동·강조, 로그인+기기 저장 학교면 「내 학교」
check('검색 결과 클릭 → 재적재 없이 그 학교 패널로 이동·강조', explorer.includes('results.addEventListener("click"') && explorer.includes('e.preventDefault();jumpToSchool(a.getAttribute("href"));') && explorer.includes('panel.classList.add("honor-focus")') && read('styles/beagu-honor-explorer-v1.css').includes('#honor-live .honor-school-panel.honor-focus'));
check('학교를 고르면 그 학교 훈장 카드로 고정·선택', explorer.includes('function selectedMine()') && explorer.includes('el("a","hex-school hex-school-mine")') && explorer.includes('pickDefault()'));
check('검색의 지역·교육지원청·대한민국 결과는 지역 명예의 전당 페이지로', explorer.includes('function suggestionHref(r)') && explorer.includes('R.hallHref(r.type,id)'));
check('로그인 회원이면 「내 학교」 먼저(검증된 회원 게이트 + 기기 저장 학교)', explorer.includes('gate.isMember()===true') && explorer.includes('beagu-arcade-school-id') && explorer.includes('beagu-recent-views-v1') && explorer.includes('beagu-liked-schools-v1') && explorer.includes('"내 학교"'));

// 7-2) 2027-01-02 #73796 학교 명예의 전당 첫 화면 중복 «대한민국» 제거 — 범위=전국일 때만 숨기고 다른 범위·학교 선택은 유지
check('explorer: 범위=전국이면 범위 소제목·경로 줄 숨김', explorer.includes('nav.hidden=s.type==="national"&&!s.school;if(nav.hidden)return;') && explorer.includes('const root=s.type==="national";heading.hidden=root;heading.textContent=root?"":scopeName();'));
check('explorer: 숨김은 범위=전국뿐 — 지역·교육지원청·학교 선택 경로는 그대로', explorer.includes('else if(s.type==="office")nav.append(link(s.region+" 전체"') && explorer.includes('nav.append(link(s.school.region+" 전체"') && explorer.includes('paintScopeHeading();buildNav();'));
check('explorer css: 숨긴 경로 줄·소제목 display:none', read('styles/beagu-honor-explorer-v1.css').includes('.hex-nav[hidden],#honor-explorer h3[hidden]{display:none}'));

// 8) 캐시 키 20270101-honor1 — 수정한 CSS/JS 참조 페이지 모두
// 2027-01-02 #73796 로컬 후보에서 explorer JS/CSS만 새 키(20270102-redundant1)로 갱신했다.
const EXPLORER_KEY = '20270102-redundant1';
for (const [page, asset, pattern] of [
  ['honor-hall.html', 'js/beagu-honor-explorer-v1.js', `js/beagu-honor-explorer-v1.js?v=${EXPLORER_KEY}`],
  ['honor-hall.html', 'styles/beagu-honor-explorer-v1.css', `styles/beagu-honor-explorer-v1.css?v=${EXPLORER_KEY}`],
  ['honor-hall.html', 'js/beagu-honor-item-guide-v12603.js', `js/beagu-honor-item-guide-v12603.js?v=${KEY}`],
]) check(`cache ${page} ${asset}`, read(page).includes(pattern));
for (const [asset, pages] of [
  ['js/beagu-honor-core-v12310.js', ['honor-hall.html', 'region-honor-hall.html', 'home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'recent-schools.html', 'region-finder.html', 'arcade-history.html', 'teacher-run.html', 'teacher-volleyball.html']],
  ['js/beagu-game-medals-v12304.js', ['honor-hall.html', 'home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'recent-schools.html', 'region-finder.html', 'arcade-history.html', 'teacher-run.html', 'teacher-volleyball.html']],
  ['js/beagu-region-honor-v1.js', ['honor-hall.html', 'region-honor-hall.html', 'home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'recent-schools.html']],
  ['styles/beagu-region-honor-v1.css', ['honor-hall.html', 'region-honor-hall.html', 'home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'recent-schools.html', 'region-finder.html']],
]) for (const page of pages) check(`cache ${page} ${asset}`, read(page).includes(`${asset}?v=${KEY}`));

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS v20270101 honor hall tidy contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
