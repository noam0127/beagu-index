// v20270102 #73796 region-finder·honor-hall 중복 텍스트 삭제 계약 (로컬 후보)
// ① region-finder 「지도로 찾기」 전국(깊이 0) 화면: 왼쪽 「전국」 경로 줄 제거 — 오른쪽 「전국」 보기 알약은 유지
// ② honor-hall 「학교」 섹션: 범위=전국일 때 «대한민국» 칩 버튼·«대한민국» 소제목 제거 — 상단 범위 탭·「학교」 제목·역대참여율훈장 카드 유지
'use strict';
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 260) : '')); } };
const KEY = '20270102-redundant1';
const rf = read('region-finder.html'), mapJs = read('js/beagu-region-map-v1.js'), mapCss = read('styles/beagu-region-map-v1.css');
const hall = read('honor-hall.html'), ex = read('js/beagu-honor-explorer-v1.js'), exCss = read('styles/beagu-honor-explorer-v1.css');
const regionHall = read('region-honor-hall.html'), regionJs = read('js/beagu-region-honor-v1.js');

// ── 1. region-finder: 전국(깊이 0) 경로 줄만 숨김 ───────────────────────────────
check('region-finder: 캐시 키 CSS/JS 일관', rf.includes('styles/beagu-region-map-v1.css?v=' + KEY) && rf.includes('js/beagu-region-map-v1.js?v=' + KEY));
check('region-finder: JS 버전·자료 키', mapJs.includes("version: '" + KEY + "'") && mapJs.includes("data/region-map-v1.json?v=" + KEY));
check('region-finder: 머리 오른쪽 「전국」 보기 알약(#beaguRegionMapView) 그대로', rf.includes('id="beaguRegionMapView">전국<') && mapJs.includes("el.view.textContent = !sido ? '전국'"));
check('region-finder: 전국 화면(깊이 0) 경로 줄 비우고 숨김', /if \(state\.mode !== 'zoom' \|\| !sido\) \{[\s\S]*?nav\.hidden = true; return;\s*\}/.test(mapJs));
check('region-finder: 전국 화면 경로 줄에 「전국」 현재 항목을 다시 넣지 않음', !/if \(state\.mode !== 'zoom' \|\| !sido\) \{[\s\S]*?cur\.textContent = '전국'[\s\S]*?return;\s*\}/.test(mapJs));
check('region-finder: 시도 선택 뒤 경로(전국 › 시도 › 전체/지원청) 복원', mapJs.includes('nav.hidden = false;') && mapJs.includes("all.textContent = '전국'") && mapJs.includes("cur.textContent = office ? office.name : '전체'"));
check('region-finder: CSS 전국 모드 툴바 숨김 + hidden 규칙', mapCss.includes('.beagu-region-map[data-map-mode="national"] .beagu-region-map-toolbar { display: none; }') && mapCss.includes('.beagu-region-map-breadcrumb[hidden] { display: none !important; }'));
check('region-finder: 돌아가기 버튼·상태 문구 유지', rf.includes('id="beaguRegionMapBack"') && rf.includes('← 전국으로 돌아가기') && mapJs.includes('전국 17개 시·도 · 지도나 아래 목록에서 시·도를 골라요.'));
check('region-finder: 지도 상태 dataset(mapMode) 유지 — CSS 숨김의 근거', mapJs.includes('el.section.dataset.mapMode = state.mode;'));

// ── 2. honor-hall: 학교 첫 화면(범위=전국)의 중복 «대한민국»만 숨김 ─────────────
check('honor-hall: 캐시 키 CSS/JS 일관', hall.includes('styles/beagu-honor-explorer-v1.css?v=' + KEY) && hall.includes('js/beagu-honor-explorer-v1.js?v=' + KEY));
check('honor-hall: 「학교」 섹션 제목·상단 범위 탭 4개 그대로', hall.includes('<section class="honor-panel" id="honor-explorer"><h2>학교</h2></section>') && hall.includes('href="honor-hall.html" aria-current="page">학교</a>') && ['province', 'office', 'national'].every(s => hall.includes('data-region-honor-tab="' + s + '"') && hall.includes('region-honor-hall.html?scope=' + s)));
check('honor-hall: 범위=전국이면 경로 줄 숨김(«대한민국» 칩 없음)', ex.includes('nav.hidden=s.type==="national"&&!s.school;if(nav.hidden)return;') && ex.includes('nav.append(link("대한민국",{type:"national"}))'));
check('honor-hall: 범위=전국이면 소제목 숨김·빈 문자열', ex.includes('function paintScopeHeading()') && ex.includes('const root=s.type==="national";heading.hidden=root;heading.textContent=root?"":scopeName();'));
check('honor-hall: applyScopeData·refresh 둘 다 paintScopeHeading 사용', (ex.match(/paintScopeHeading\(\);buildNav\(\);/g) || []).length === 2 && !ex.includes('heading.textContent=scopeName();buildNav();'));
check('honor-hall: 잘못된 범위 안내 때 소제목 다시 보임', (ex.match(/heading\.hidden=false;heading\.textContent="검색 범위를 다시 선택해 주세요\."/g) || []).length === 2);
check('honor-hall: 학교 선택·지역·교육지원청 범위 경로는 그대로', ex.includes('nav.append(link(s.school.region+" 전체"') && ex.includes('nav.append(link(s.school.office,{type:"office"') && ex.includes('else if(s.type==="office")nav.append(link(s.region+" 전체"'));
check('honor-hall: 역대참여율훈장·게임기록훈장 제목과 카드 그리드 그대로', ex.includes('host.append(nav,heading,status,el("h3","","역대참여율훈장"),mg,md,el("h3","","게임기록훈장"),trophyIntro,tg,td);') && ex.includes('core.ordered(core.levels).forEach'));
check('honor-hall: CSS 숨김 규칙(.hex-nav[hidden]·h3[hidden])', exCss.includes('.hex-nav[hidden],#honor-explorer h3[hidden]{display:none}'));
check('honor-hall: 검색 제안·지역 명예의 전당 화면은 손대지 않음', hall.includes('id="honor-search-panel"') && regionHall.includes('id="region-honor-live"') && !regionJs.includes('hex-nav') && ex.includes('label:"대한민국",detail:"전국"'));
check('본인 학교명 없음(명주초/유천초)', !/명주초|유천초/.test(mapJs + mapCss + ex + exCss + rf + hall));
check('다른 자산 캐시 키는 그대로(지역 명예의 전당·공유 훈장)', hall.includes('js/beagu-region-honor-v1.js?v=20270101-honor1') && hall.includes('js/beagu-honor-item-guide-v12603.js?v=20270101-honor1') && rf.includes('js/beagu-region-discovery-v1.js?v=20270101-v202243regionfix'));

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS v20270102 redundant-text contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
