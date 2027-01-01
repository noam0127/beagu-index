'use strict';
/*
 * 2027-01-01 · 지역·교육지원청 비교 하단 「✨ 맞춤형 AI 상담사」 (#regionCompareAiPanel, Lv.2 제한) 계약 검증.
 *   정적(statistics.html · js/statistics-compare.js · js/beagu-region-compare-v1.js · js/beagu-region-compare-ai-v1.js
 *        · styles/beagu-region-compare-ai-v1.css)
 *   + VM(실제 디렉터리·문항 JSON 으로 프롬프트 조립 실행). 네트워크·브라우저 없음.
 *   브라우저 실측은 tests/v20270101-region-compare-ai-browser.cjs.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const html = read('statistics.html');
const cmp = read('js/statistics-compare.js');
const regionJs = read('js/beagu-region-compare-v1.js');
const aiJs = read('js/beagu-region-compare-ai-v1.js');
const aiCss = read('styles/beagu-region-compare-ai-v1.css');
const dir = JSON.parse(read('data/public-compare-region-directory-v1.json'));
const questions = JSON.parse(read('data/public-compare-region-questions-v1.json'));

// ── 1. statistics.html — 패널 모양·위치·접근성 ─────────────────────────────
const panelStart = html.indexOf('<section id="regionCompareAiPanel"');
const panelEnd = html.indexOf('</section>', panelStart);
const panel = panelStart > 0 ? html.slice(panelStart, panelEnd + '</section>'.length) : '';
const wsStart = html.indexOf('<section id="regionCompareWorkspace"');
const wsEnd = html.indexOf('<span id="snapshotLabel"', wsStart);
const regionHtml = html.slice(wsStart, wsEnd);

check('패널 1회 · 지역 작업영역 안', panel.length > 0 && (html.match(/id="regionCompareAiPanel"/g) || []).length === 1 && panelStart > wsStart && panelEnd < wsEnd);
check('패널 위치: 비교 결과 영역(#regionCompareResults) 뒤 · 주의사항(#regionCompareNotes) 앞 = 결과 표 아래(하단)',
  html.indexOf('id="regionCompareResults"') < panelStart && panelStart < html.indexOf('<details id="regionCompareNotes"') &&
  html.indexOf('id="regionCompareTable"') < panelStart && html.indexOf('id="regionQuestionsPanel"') < panelStart);
check('제목 「✨ 맞춤형 AI 상담사」 + 레벨 small(#regionCompareAiLevel 🔒 Lv.2부터)',
  panel.includes('<h3 id="regionCompareAiTitle">✨ 맞춤형 AI 상담사 <small id="regionCompareAiLevel">🔒 Lv.2부터</small></h3>'));
check('섹션 이름표 aria-labelledby=regionCompareAiTitle · 학교 비교와 같은 class(beagu-ai-panel compare-personal-ai)',
  /<section id="regionCompareAiPanel" class="beagu-ai-panel compare-personal-ai region-personal-ai" aria-labelledby="regionCompareAiTitle">/.test(panel));
check('버튼: 🔒 AI 지역 비교하기 · type=button · data-locked=true · aria-disabled=true · aria-describedby=regionCompareAiCopyHint',
  panel.includes('<button id="regionCompareAiCopy" type="button" class="compare-ai-primary" data-locked="true" aria-disabled="true" aria-describedby="regionCompareAiCopyHint">🔒 AI 지역 비교하기</button>'));
check('힌트 #regionCompareAiCopyHint: Lv.2 안내 문구', panel.includes('<p id="regionCompareAiCopyHint">Lv.2 인증 후 이용할 수 있습니다. 챌린지에서 Lv.2에 도전하세요.</p>'));
check('상태 #regionCompareAiStatus: role=status · aria-live=polite · 비어 있음',
  panel.includes('<p id="regionCompareAiStatus" role="status" aria-live="polite"></p>'));
check('숨은 textarea 폴백 #regionCompareAiFallback: readonly · hidden · aria-label',
  /<textarea id="regionCompareAiFallback" readonly hidden aria-label="[^"]+"><\/textarea>/.test(panel));
check('handoff #regionCompareAiHandoff: 기본 hidden · 안내문', /<div id="regionCompareAiHandoff" hidden>/.test(panel) && panel.includes('사용할 AI를 열고 복사한 내용을 붙여넣으세요.'));
for (const [name, url] of [['ChatGPT', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new'], ['Gemini', 'https://gemini.google.com/app'], ['Copilot', 'https://copilot.microsoft.com/']]) {
  check('외부 AI 바로가기 ' + name + ': 새 탭 · noopener noreferrer', panel.includes('<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + name + ' ↗</a>'));
}
check('외부 AI 바로가기 4개 · nav aria-label', (panel.match(/class="compare-ai-shortcuts"/g) || []).length === 1 && (panel.match(/target="_blank"/g) || []).length === 4 && panel.includes('aria-label="외부 AI 바로가기"'));
check('privacy 문구 · ai-guide.html 링크', panel.includes('외부 AI에는 직접 붙여넣을 때만 자료가 전달됩니다. 해당 서비스의 저장·학습 정책을 확인하세요.') && panel.includes('<a href="ai-guide.html">AI 활용 및 자료 해석 안내</a>'));
check('지역 통계 영역은 여전히 Lv.0 공개 — 🔒 잠금은 AI 상담사 패널 안에만', !regionHtml.slice(0, regionHtml.indexOf('<section id="regionCompareAiPanel"')).includes('🔒') && !panel.includes('Lv.1부터'));
check('기존 학교 비교 AI 패널(#compareAiPanel) 그대로', html.includes('id="compareAiPanel" class="beagu-ai-panel compare-personal-ai"') && html.includes('id="compareAiCopy"'));
check('기존 지역 비교 표·문항 패널·주의사항 그대로', ['regionCompareTable', 'regionQuestionsPanel', 'regionCompareNotes', 'regionNoteDynamic'].every(id => (html.match(new RegExp('id="' + id + '"', 'g')) || []).length === 1));

// ── 2. 캐시 키 · 로드 순서 ────────────────────────────────────────────────
const regionSha = crypto.createHash('sha256').update(regionJs).digest('hex').slice(0, 12);
check('캐시 키: statistics-compare.js = 20270101-regionai1 (compareAiAccess 공유로 범프)', html.includes('<script src="js/statistics-compare.js?v=20270101-regionai1"></script>'));
check('캐시 키: beagu-region-compare-v1.js = 파일 지문 12자리', html.includes('<script src="js/beagu-region-compare-v1.js?v=' + regionSha + '"></script>'));
check('캐시 키: 새 AI 스크립트 20270101-regionai1', html.includes('<script src="js/beagu-region-compare-ai-v1.js?v=20270101-regionai1"></script>'));
check('캐시 키: 새 CSS 20270101-regionai1', html.includes('<link rel="stylesheet" href="styles/beagu-region-compare-ai-v1.css?v=20270101-regionai1">'));
check('로드 순서: compare-slots < statistics-compare < region-compare-v1 < region-compare-ai',
  html.indexOf('js/beagu-compare-slots-v1.js') < html.indexOf('js/statistics-compare.js?v=20270101-regionai1') &&
  html.indexOf('js/statistics-compare.js?v=20270101-regionai1') < html.indexOf('js/beagu-region-compare-v1.js?v=' + regionSha) &&
  html.indexOf('js/beagu-region-compare-v1.js?v=' + regionSha) < html.indexOf('js/beagu-region-compare-ai-v1.js?v=20270101-regionai1'));
check('CSS 순서: beagu-ai-guide-v1.css 뒤(공용 .beagu-ai-panel · .compare-personal-ai 규칙을 지역 규칙이 덮음)',
  html.indexOf('styles/beagu-ai-guide-v1.css') < html.indexOf('styles/beagu-region-compare-ai-v1.css?v=20270101-regionai1'));
check('구 statistics-compare.js 키(v20261228-v202233d) 없음', !html.includes('statistics-compare.js?v=20261228-v202233d'));

// ── 3. 레벨 판정 공유 (학교 비교가 쓰는 같은 소스) ────────────────────────────
check('statistics-compare.js: compareAiAllowed 는 authLevel===2 · sessionToken · 저장 토큰 일치 (기존 그대로)',
  cmp.includes('function compareAiAllowed(){') && cmp.includes('return state.authLevel===2 && !!state.sessionToken &&') && cmp.includes('localStorage.getItem(SESSION_KEY)'));
check('statistics-compare.js: BeaguStatisticsCompare.compareAiAccess 노출', /window\.BeaguStatisticsCompare=\{[^}]*compareAiAccess:\(\)=>\(\{allowed:compareAiAllowed\(\),level:state\.authLevel,epoch:state\.authEpoch\}\)/.test(cmp));
check('statistics-compare.js: 접근 상태가 바뀔 때 beagu:compare-ai-access 이벤트', cmp.includes("window.dispatchEvent(new CustomEvent('beagu:compare-ai-access',{detail:{allowed,level:state.authLevel,epoch:state.authEpoch}}))") && cmp.includes('compareAiAccessKey'));
check('statistics-compare.js: 지역 AI 는 이 공유 함수만 본다(별도 인증·레벨 저장소 없음)',
  aiJs.includes('BeaguStatisticsCompare') && aiJs.includes('compareAiAccess') && aiJs.includes("'beagu:compare-ai-access'") &&
  !/beagu-level-api|localStorage|sessionStorage|beagu-level-state-updated|supabase/i.test(aiJs));
check('AI 스크립트: 네트워크 호출 없음(fetch·XMLHttpRequest·sendBeacon 없음)', !/\bfetch\s*\(|XMLHttpRequest|sendBeacon/.test(aiJs));
check('AI 스크립트: JS 구문 유효', (() => { new vm.Script(aiJs); return true; })());
check('지역 스크립트: 선택·연도·불러오기 변화 알림(beagu:region-compare-change) · 공개(Lv.0) 계약 유지',
  regionJs.includes("window.dispatchEvent(new CustomEvent('beagu:region-compare-change'))") &&
  !/beagu-level-api|authLevel|localStorage|sessionStorage|supabase/i.test(regionJs) && !regionJs.includes('🔒') &&
  (regionJs.match(/\bfetch\(/g) || []).length === 2);

// ── 4. AI 스크립트 정적 계약 ──────────────────────────────────────────────
check('프롬프트: 지역 비교용 역할·구획 머리말', aiJs.includes('===== 배구지수 맞춤형 AI 지역 비교 · 통합 분석 지시 =====') && aiJs.includes('역할: 대한민국 시·도·교육지원청의 교직문화·근무환경 통계를 해석하도록 돕는 개인 맞춤형 상담사'));
check('프롬프트 원칙: 줄 세우지 않기 · 표본 수 · 기준 연도 · 연도 간 비교 금지 · 추측 금지 · 공개 범위',
  aiJs.includes('줄 세우지 마세요') && aiJs.includes('n_schools') && aiJs.includes('n_answered') && aiJs.includes('연도 사이 평균을 직접 비교하거나 증감률을 계산하지 마세요') &&
  aiJs.includes('0~100이며 높을수록 교사 부담이 큽니다') && aiJs.includes('공식 학교정보는 교직문화 조사 근거가 아닙니다') && aiJs.includes('생성하지 마세요') && aiJs.includes('공개 범위'));
check('프롬프트: 자료 없음·소표본을 0으로 보지 않기 · 값 없는 영역 0 금지', aiJs.includes('「자료 없음」은 0이 아니며') && aiJs.includes('소표본(low_sample)') && aiJs.includes('값이 없는 영역을 0으로 그리지 마세요'));
check('프롬프트: 빈 질문 자리 「아래에 알고 싶은 점을 적어 주세요」 로 끝남', aiJs.includes("'\\n\\n===== 아래에 알고 싶은 점을 적어 주세요 =====\\n\\n'") && aiJs.includes('「아래에 알고 싶은 점을 적어 주세요」 아래에 사용자가 직접 적은 질문'));
check('프롬프트: 배구지수 공식 목적지 · 자료 해석 안내 · 배구지수에서 이어가기', aiJs.includes('https://baeguindex.com/statistics.html?mode=region') && aiJs.includes('https://baeguindex.com/ai-guide.html') && aiJs.includes('[상담 완료 후 · 배구지수에서 이어가기]'));
check('동작: clipboard.writeText → 실패 시 textarea 폴백·execCommand 보조 → 직접 복사 안내', aiJs.includes('navigator.clipboard.writeText(text)') && aiJs.includes("document.execCommand('copy')") && aiJs.includes('자동 복사가 제한되었습니다. 선택된 내용을 직접 복사해 주세요.') && aiJs.includes('지역 정보와 비교 프롬프트를 복사했습니다. 아래 AI에 붙여넣으세요.'));
check('동작: Lv.2 아님 → 안내 문구 · 참여 대화상자(targetLevel 2)', aiJs.includes('Lv.2 인증 후 이용할 수 있습니다. 챌린지에서 Lv.2에 도전하세요.') && aiJs.includes("'beagu:participation-open', { detail: { targetLevel: 2 } }"));
check('동작: 선택 2개 미만·로딩 중·목록 실패 문구 분리', aiJs.includes('지역을 2개 이상 선택하면 선택한 지역의 정보와 비교 프롬프트가 복사됩니다') && aiJs.includes('지역 목록을 불러오는 중입니다') && aiJs.includes('지역 목록을 불러오지 못했습니다') && aiJs.includes('MIN_REGIONS = 2'));
check('동작: 선택·레벨·연도 변화 시 상태 초기화(uiKey)', aiJs.includes("const key = JSON.stringify([allowed, access.epoch, ctx ? ctx.st.selected.join(',') : '', ctx ? ctx.st.detailYear : '', ctx ? ctx.st.questionsStatus : ''])") && aiJs.includes('clearFeedback()'));
check('동작: 문항별 상세는 불러온 뒤 현재 연도 탭만 포함 · 아니면 포함 false 안내', aiJs.includes("if (st.questionsStatus !== 'ready' || !st.questions)") && aiJs.includes('포함: false') && aiJs.includes('문항별 상세 불러오기'));
check('접근성: 텍스트 상태 갱신은 #regionCompareAiStatus(textContent) · 버튼 aria-disabled 갱신', aiJs.includes("copy.setAttribute('aria-disabled', String(!allowed))") && aiJs.includes("copy.dataset.locked = String(!allowed)"));

// ── 5. CSS ────────────────────────────────────────────────────────────────
check('CSS: 학교 비교와 같은 패널 모양(보라 그라데이션·힌트/상태 정렬·[hidden] 은 공용 규칙)', aiCss.includes('.region-personal-ai{') && aiCss.includes('background:linear-gradient(110deg,#f7f4ff,#f1f7ff)') && aiCss.includes('#regionCompareAiStatus:empty{display:none}'));
check('CSS: 데스크탑(1100px+) 2단 그리드 — 제목·설명 왼쪽 · 버튼 오른쪽(학교 비교와 동일)', aiCss.includes('@media(min-width:1100px)') && aiCss.includes('body.beagu-page-compare main.shell #regionCompareAiPanel.compare-personal-ai{display:grid') && aiCss.includes('#regionCompareAiPanel.compare-personal-ai > #regionCompareAiCopy{grid-column:2;grid-row:1 / span 2'));
check('CSS: 모바일(390px) 바로가기 2열 · 패널 여백', aiCss.includes('@media(max-width:390px)') && aiCss.includes('.region-personal-ai .compare-ai-shortcuts{grid-template-columns:repeat(2,minmax(0,1fr))}'));

// ── 6. VM 실행: 실제 데이터로 프롬프트 조립 ────────────────────────────────
const byKey = new Map(dir.regions.map(r => [r.region_key, r]));
function runAi(selectedKeys, opts = {}) {
  const state = {
    directory: opts.directory === undefined ? dir : opts.directory,
    byKey, selected: selectedKeys.slice(), directoryStatus: opts.directoryStatus || 'ready',
    questionsStatus: opts.questionsStatus || 'idle', questions: opts.questions || null,
    detailYear: opts.detailYear || 2026, scope: 'all', query: '', mode: 'region'
  };
  const sandbox = {
    window: {
      BeaguRegionCompare: { state, selectedRegions: () => state.selected.map(k => byKey.get(k)).filter(Boolean) },
      BeaguStatisticsCompare: { compareAiAccess: () => ({ allowed: opts.allowed !== false, epoch: 1, level: 2 }) },
      addEventListener() {}, location: { origin: 'https://baeguindex.com' }, dispatchEvent() {}
    },
    document: { getElementById: () => null },
    navigator: {}, URL, Intl, JSON, Map, Set, Array, Object, Number, String, Error,
    CustomEvent: function (name) { this.type = name; }
  };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(aiJs, sandbox);
  const api = sandbox.window.BeaguRegionCompareAi;
  return { api, text: api.buildText() };
}
function payloadOf(text) {
  const start = text.indexOf('===== 비교 데이터');
  const jsonStart = text.indexOf('\n', start) + 1;
  const end = text.indexOf('\n\n===== 아래에 알고 싶은 점을 적어 주세요 =====');
  assert.ok(start >= 0 && end > jsonStart, 'prompt markers');
  return JSON.parse(text.slice(jsonStart, end));
}
const THREE = ['national', '부산', '부산/부산광역시동래교육지원청'];

{
  const { text } = runAi(THREE);
  const p = payloadOf(text);
  check('VM: 머리말·해석 규칙·질문 자리 순서(지시 → 자료 확인 → 데이터 → 질문 자리)', text.startsWith('===== 배구지수 맞춤형 AI 지역 비교') && text.indexOf('[지역·연도별 자료 확인]') < text.indexOf('===== 비교 데이터') && text.trimEnd().endsWith('===== 아래에 알고 싶은 점을 적어 주세요 ====='));
  check('VM: NaN·undefined·"[object Object]" 없음', !/NaN|undefined|\[object Object\]/.test(text));
  check('VM: 비교대상 3개 — 지역명·범위·시도·지역키', p.비교대상.length === 3 && p.비교대상[0].지역명 === '대한민국' && p.비교대상[0].범위 === '전국' && p.비교대상[1].범위 === '시·도' && p.비교대상[2].범위 === '교육지원청' && p.비교대상[2].시도 === '부산' && p.비교대상[2].지역키 === '부산/부산광역시동래교육지원청');
  check('VM: 비교링크 = statistics.html?mode=region&regions=…', p.비교링크.startsWith('https://baeguindex.com/statistics.html?mode=region&regions=') && p.비교링크.includes('national'));
  check('VM: 모든 항목의 값 배열 길이 = 비교대상 수', p.비교항목.every(r => Array.isArray(r.값) && r.값.length === 3 && r.값.every(v => typeof v === 'string' && v.length > 0)));
  const find = (단계, 항목, 연도) => p.비교항목.find(r => r.단계 === 단계 && r.항목 === 항목 && (연도 === undefined || r.연도 === 연도));
  check('VM: ① 공식 학교정보 — 학생·교원·비율·학교 수(화면 값 그대로)', JSON.stringify(find('① 공식 학교 기본정보', '평균 학생 수').값) === JSON.stringify(['563.6명 (유효 학교 n=3,350)', '546.8명 (유효 학교 n=234)', '582.4명 (유효 학교 n=45)']) &&
    find('① 공식 학교 기본정보', '평균 교원 수').값[2] === '31.6명 (유효 학교 n=45)' && find('① 공식 학교 기본정보', '남교사 비율').값[0] === '24.6% (유효 학교 n=1,442)' &&
    find('① 공식 학교 기본정보', '학교 수 (학교 디렉터리 · 2026-12-26 기준)').값[0] === '6,340교 (2026-12-26 기준 학교 디렉터리)' &&
    p.비교항목.filter(r => r.단계 === '① 공식 학교 기본정보').length === 6);
  check('VM: ② 2026 분야별 지수 8종 + 유효 학교 수·응답자 수(최대)', p.비교항목.filter(r => r.단계 === '② 2026 분야별 지수 8종').length === 10 &&
    find('② 2026 분야별 지수 8종', '분야지수 유효 학교 수(최대)').값[0] === '1,085교 (분야지수 8종 유효 학교 수 최대)' &&
    find('② 2026 분야별 지수 8종', '2026 문항 응답자 수(최대)').값[0] === '1,628명 (문항별 n_answered 최대)' &&
    find('② 2026 분야별 지수 8종', '교직관행 (기존 관행을 따르라는 압력)').값[0] === '36.6 (n_schools=1,085)' &&
    find('② 2026 분야별 지수 8종', '교직관행 (기존 관행을 따르라는 압력)').값[2] === '44.1 (n_schools=19)');
  check('VM: ③ 2023~2025 대표 지표 — 연도 필드로 분리 · 응답 학교 수·문항 수', [2025, 2024, 2023].every(y => find('③ 2023~2025 대표 지표', '응답 학교 수(최대)', y) && find('③ 2023~2025 대표 지표', '수록 문항 수', y)) &&
    find('③ 2023~2025 대표 지표', '수록 문항 수', 2024).값[0] === '13문항 (비공개 문항 제외 수록 문항)');
  const q01 = find('③ 2023~2025 대표 지표', 'Q01 · 조퇴 구두보고 강제 여부', 2025);
  check('VM: ③ 대표 지표 값 = 비율 · 최다 보기 · n_schools', q01 && q01.값[0] === '66.6% · 「1 그런 일이 존재한다는 게 믿을 수 없다」 (n_schools=1,408)' && q01.값[1].startsWith('56.6% · 「') && q01.값[2].startsWith('75.3% · 「'));
  check('VM: 문항별_상세 미로드 → 포함 false + 안내(불러오기 후 다시 복사)', p.문항별_상세.포함 === false && p.문항별_상세.안내.includes('문항별 상세 불러오기') && !text.includes('"문항":'));
  check('VM: 해석 기준(연도별 비교 금지·공개 범위·응답수 보호) 포함', p.연도별_해석.includes('직접 비교하지 않는다') && p.공개_범위.includes('누구나 보는 공개 자료') && p.응답수_보호.includes('「자료 없음」은 0이 아닙니다') && p.연도별_기준['2026'].문항수 === 48);
  check('VM: 프롬프트 크기(문항 미포함) 20KB 미만', text.length > 12000 && text.length < 20000);
}

// 자료 없는 지역 · 비율 비공개 지역 · 세종 미러 안내
{
  const { text } = runAi(['경북/경상북도울릉교육지원청', '충북/충청북도보은교육지원청']);
  const p = payloadOf(text);
  check('VM(울릉·보은): 자료 없는 지역은 모든 항목 값이 「자료 없음」(0 아님)', p.비교항목.every(r => r.값[0] === '자료 없음') && !/"0(?:\.0)?"/.test(text));
  check('VM(울릉·보은): 비율 비공개 셀 = 「자료 없음 (비율 비공개 · n_schools=)」 · 지표가 없으면 「자료 없음」',
    p.비교항목.filter(r => r.연도 === 2023 && r.단계 === '③ 2023~2025 대표 지표' && r.항목.startsWith('Q')).every(r => r.값[1] === '자료 없음 (비율 비공개 · n_schools=1)') &&
    p.비교항목.filter(r => r.연도 === 2025 && r.단계 === '③ 2023~2025 대표 지표' && r.항목.startsWith('Q')).every(r => r.값[1] === (r.항목.startsWith('Q30 · 대체 지표') ? '자료 없음 (비율 비공개 · n_schools=1)' : '자료 없음')) &&
    p.비교항목.some(r => r.연도 === 2025 && r.항목.startsWith('Q30 · 대체 지표')));
  check('VM(울릉·보은): 공개된 값은 그대로(보은 2024 Q02 100.0% · n_schools=2)', p.비교항목.some(r => r.연도 === 2024 && r.항목.startsWith('Q02 · ') && r.값[1] === '100.0% · 「1점: 안한다」 (n_schools=2)'));
  const sejong = payloadOf(runAi(['세종', '세종/세종특별자치시교육청']).text);
  check('VM(세종): 교육지원청 미러 안내 문구', sejong.비교대상[1].안내 && sejong.비교대상[1].안내.includes('세종') && sejong.비교항목.filter(r => r.단계 === '② 2026 분야별 지수 8종').every(r => r.값[1] === '자료 없음'));
  const low = payloadOf(runAi(['national', '강원/강원특별자치도동해교육지원청']).text).비교항목.find(r => r.단계 === '② 2026 분야별 지수 8종' && r.항목.startsWith('교직관행'));
  check('VM(소표본): low_sample 셀은 「소표본(low_sample)」 표기', low.값[1] === '자료 없음' || low.값[1].includes('소표본(low_sample)'), low);
}

// 문항별 상세 포함 (2026 · 2025)
{
  const y26 = payloadOf(runAi(THREE, { questions, questionsStatus: 'ready', detailYear: 2026 }).text);
  const list = y26.문항별_상세.문항;
  check('VM(2026 문항): 48문항 · 단계 제목 · ordinal 평균+가까운 보기+n_schools/n_answered', y26.문항별_상세.포함 === true && y26.문항별_상세.연도 === 2026 && list.length === 48 && list[0].문항.startsWith('Q01 · ') && list[0].단계 === '1단계 · 필수 핵심 문항' && list[0].측정 === '서열형 5점' &&
    list[0].행[0].값[0] === '4.17 · 그렇다 (n_schools=1,150, n_answered=1,628)' && list[0].행[0].값[2] === '3.79 · 그렇다 (n_schools=21, n_answered=24)');
  const q19 = list.find(q => q.문항.startsWith('Q19 · '));
  check('VM(2026 문항): 시간형 Q19 = HH:MM · 평균 분', q19.측정 === '시간 평균(분)' && q19.행[0].값[0] === '08:33 · 평균 512.5분 (n_schools=1,136, n_answered=1,581)');
  const q27 = list.find(q => q.문항.startsWith('Q27 · '));
  check('VM(2026 문항): 선택형은 상위 보기 + 인원 + n_schools', q27.측정 === '단일선택 · 상위 보기' && q27.행[0].값[0] === '없다 48.5% (765명) / 있다 48.0% (757명) (n_schools=1,135, n_answered=1,576)');
  const multi = list.find(q => q.행.length > 1);
  check('VM(2026 문항): 여러 행 문항은 구분(row_label)마다 행 분리', !!multi && multi.행.every(row => typeof row.구분 === 'string' && row.값.length === 3));
  const lowCell = list.find(q => q.행.some(row => row.값.some(v => v.includes('소표본(low_sample)'))));
  check('VM(2026 문항): 소표본은 표기를 유지', !!lowCell);
  const y25 = payloadOf(runAi(THREE, { questions, questionsStatus: 'ready', detailYear: 2025 }).text);
  check('VM(2025 문항): 48문항 · 보기별 학교 평균 비율 상위 5개 · 전체 보기 수', y25.문항별_상세.연도 === 2025 && y25.문항별_상세.문항.length === 48 &&
    y25.문항별_상세.문항[0].행[0].값[0].startsWith('1 그런 일이 존재한다는 게 믿을 수 없다 66.6% / ') && y25.문항별_상세.문항[0].행[0].값[0].includes('(n_schools=1,408, 전체 44개 보기 중 상위 5개)'));
  const y24 = payloadOf(runAi(['national', '부산'], { questions, questionsStatus: 'ready', detailYear: 2024 }).text);
  check('VM(2024 문항): 13문항 · 연도별 문항 번호 체계 분리 안내', y24.문항별_상세.연도 === 2024 && y24.문항별_상세.문항.length === 13 && y24.문항별_상세.비고.includes('2023') );
}
{
  const { api } = runAi(THREE);
  const before = api.buildText().length;
  check('VM: 선택 2개 미만(1개)에도 조립은 되고 빈 질문 자리는 유지', (() => { const one = payloadOf(runAi(['national']).text); return one.비교대상.length === 1 && one.비교항목.every(r => r.값.length === 1); })() && before > 0);
}

console.log(`PASS: v20270101 region-compare AI panel contract — 패널 위치·Lv.2 잠금·공유 레벨 소스·프롬프트 조립(실데이터 VM)·폴백·문항 상세·캐시 키 (${passed} checks)`);
