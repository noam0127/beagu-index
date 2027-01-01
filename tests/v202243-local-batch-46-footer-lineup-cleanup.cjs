'use strict';
/*
 * v2.02.43 로컬 배치 46차 계약 검증 (2026-12-31 · 로컬 커밋만, 실웹 배포·DB 쓰기 없음)
 *
 *  석담님 지시 「안내하단 리포트하단 정리 · 줄세우지마세요 설명 모두 삭제 · 줄세우다 관련 예시문항 삭제」
 *
 *  ① 공개 HTML·데이터·에이전트 안내에서 「줄 세우지 마세요」 계열 문장 삭제
 *     - beagu-reading-conclusion 의 「숫자로 학교를 줄 세우지 마세요.」 / 실전 가이드 blockquote
 *     - guide-game TOP10 문장 · about '공식 학교평가가 아니에요' · terms 금지행위 문장 정리
 *  ② 예시 문항 삭제: data/bolly-home-examples-v1.json tip-04(45 → 44) + index.html·school-qa.html 인라인 폴백
 *     + js/school-qa-core.mjs SERVICE_FAQ_EXTRAS 후속 질문 칩 6곳
 *     (직접 타이핑한 질문에 답하는 SERVICE_FAQ not-a-ranking 항목의 제목·키워드는 유지)
 *  ③ 안내(읽기) 페이지 하단: guide-hub-more + footer 두 줄 → beagu-reading-footer-links 한 줄 푸터
 *     (개인정보처리방침·이용약관 유지)
 *  ④ 교직문화 리포트 하단: 「조회수와 하트 집계를 확인했습니다.」 등 자동 성공 상태 문구 제거,
 *     안내 문장·링크 정리 + culture-reading-footer 한 블록
 *  ⑤ (석담님 [#67839] 추가) 조회수·하트 집계 원문 안내 문구 · 자동 진단 문구 완전 삭제 — 연결 실패 시 .culture-status 빈칸,
 *     JS 캐시 키 footer2 · 실전 가이드 지역 정렬 카드 제목 「비교해 볼까요?」
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};
const LINEUP = /줄 ?세우/;

// ── ① 공개 HTML·데이터·에이전트 안내에 「줄 세우」 0건 ─────────────────────────
{
  const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  const hits = htmlFiles.filter((f) => LINEUP.test(read(f)));
  check('루트 HTML(' + htmlFiles.length + ')에 줄 세우 0건', hits.length === 0, hits);

  const dataText = read('data/bolly-home-examples-v1.json');
  check('홈 예시 JSON에 줄 세우 0건', !LINEUP.test(dataText));
  const dataItems = JSON.parse(dataText).items;
  check('홈 예시 JSON 44개 · tip 7개 · tip-04 없음', dataItems.length === 44 && dataItems.filter((it) => it.kind === 'tip').length === 7 && !dataItems.some((it) => it.id === 'tip-04'), dataItems.length);

  const agentHits = fs.readdirSync(path.join(root, 'agents')).filter((f) => /\.(json|md)$/.test(f) && LINEUP.test(read('agents/' + f)));
  check('agents/*.json|md 에 줄 세우 0건', agentHits.length === 0, agentHits);

  for (const f of ['guide.html', 'methodology.html', 'research.html', 'faq.html', 'about.html', 'ai-guide.html', 'release-policy.html']) {
    check(f + ': 「숫자로 학교를 줄 세우지 마세요」 없음', !read(f).includes('숫자로 학교를 줄 세우지 마세요'));
  }
  for (const f of ['guide-start.html', 'guide-school-card.html', 'guide-region-sort.html', 'guide-junior-teacher.html', 'guide-mbti.html', 'guide-levels.html']) {
    check(f + ': 「공식 학교평가가 아니에요」 blockquote 삭제', !read(f).includes('<blockquote><p>배구지수는 공식 학교평가가 아니에요'));
  }
  check('guide-game.html: TOP10 문장 정리', read('guide-game.html').includes('전국 학교 전체를 평가한 순위가 아니고, 분야마다 기준이 달라요. 포인트(9P·3P)도 훈장에 붙는 감사 표시로만 읽어 주세요.'));
  check('terms.html: 금지행위 문장 정리', read('terms.html').includes('자료와 AI 답변은 참고자료로 쓰고, 학교나 개인을 비방하는 근거로 쓰지 않습니다.'));
  check('guide.html: 우열 문맥 문장은 유지', read('guide.html').includes('학교의 우열을 나타내는 숫자가 아니니, 제목의 숫자만으로 학교를 판단하지 말아 주세요.'));
  check('about.html: 「한 줄로 세우는 점수」 문장 삭제', !read('about.html').includes('한 줄로 세우는'));
}

// ── ② 예시 문항·후속 질문 칩 ──────────────────────────────────────────────────
{
  for (const file of ['index.html', 'school-qa.html']) {
    const html = read(file);
    check(file + ': 인라인 폴백에 줄 세우 예시문항 0건', !LINEUP.test(html));
    check(file + ': 볼리 인사말 정리', html.includes('"안녕하세요, 선생님. 볼리예요. 어떤 학교를 고를지, 기준을 하나씩 세워 드릴게요. 오늘은 어떤 학교가 궁금하세요?"'));
    const start = html.indexOf('const HOME_EXAMPLE_FALLBACK_ITEMS = [');
    const end = html.indexOf('\n];', start);
    const block = html.slice(start, end);
    const count = [...block.matchAll(/\{ kind: "/g)].length;
    check(file + ': 인라인 폴백 44개', start > 0 && end > start && count === 44, count);
  }
  const a = read('index.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1].replace(' (school-qa.html과 같은 계약)', '');
  const b = read('school-qa.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  check('index.html · school-qa.html 인라인 앱 동기 유지', a === b);

  (async () => {
    const mod = await import(require('node:url').pathToFileURL(path.join(root, 'js', 'school-qa-core.mjs')).href);
    const extras = mod.SERVICE_FAQ_EXTRAS;
    const block = read('js/school-qa-core.mjs').slice(read('js/school-qa-core.mjs').indexOf('export const SERVICE_FAQ_EXTRAS'), read('js/school-qa-core.mjs').indexOf('export function buildServiceFaqExtras'));
    check('core: SERVICE_FAQ_EXTRAS 블록에 줄 세우 0건', !LINEUP.test(block));
    const built = Object.keys(extras).flatMap((k) => mod.buildServiceFaqExtras({ id: k, url: 'methodology.html', urlLabel: '안내' }).followUps || []);
    check('core: 모든 후속 질문 칩(42항목)에 줄 세우 0건', built.length > 0 && built.every((fu) => !LINEUP.test(String(fu.label) + String(fu.question))));
    check('core: history 후속 칩에 「역대자료는 어디서 봐요?」 대체 유지', extras.history.followUps.length === 2 && extras.history.followUps.some((fu) => fu[0] === '역대자료는 어디서 봐요?'));
    check('core: small-sample 후속 칩 2개 유지', extras['small-sample'].followUps.length === 2);
    check('core: not-a-ranking 후속 칩 2개·줄 세우 없음', extras['not-a-ranking'].followUps.length === 2 && extras['not-a-ranking'].followUps.every((fu) => !LINEUP.test(fu.join(' '))));
    const coreText = read('js/school-qa-core.mjs');
    const lines = coreText.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => LINEUP.test(l));
    check('core: 남은 줄 세우는 직접 질문용 SERVICE_FAQ not-a-ranking 제목·키워드 2줄뿐', lines.length === 2 && lines[0][1].includes('title: "배구지수는 결국 학교를 평가하고 줄 세우는 것 아닌가요?"') && lines[1][1].includes('keywords:'), lines.map(([n, l]) => n + ':' + l.slice(0, 50)));
    check('core: 인사말·금지 규칙·해석 안내에 줄 세우 없음', !coreText.includes('숫자로 학교를 줄 세우지도 않아요') && !coreText.includes('하지 않는 말: 학교 줄 세우기') && !coreText.includes('순위·점수·평균으로 줄 세우지 않습니다'));
    console.log('PASS: v202243 local batch 46 footer-lineup cleanup (' + passed + ' checks)');
  })().catch((e) => { console.error(e); process.exit(1); });
}

// ── ③ 읽기 페이지 하단 한 줄 푸터 ──────────────────────────────────────────────
{
  const pages = ['guide.html', 'methodology.html', 'research.html', 'ai-guide.html', 'release-policy.html', 'teacher-transfer.html', 'work-environment.html', 'democratic-culture.html', 'school-culture.html', 'about.html', 'faq.html'];
  for (const f of pages) {
    const h = read(f);
    check(f + ': guide-hub-more 중복 줄 삭제', !h.includes('class="guide-hub-more"'));
    const ft = (h.match(/<footer><nav class="beagu-reading-footer-links"[\s\S]*?<\/nav><\/footer>/) || [''])[0];
    check(f + ': 단일 푸터 줄(beagu-reading-footer-links)', ft.length > 0);
    check(f + ': 개인정보처리방침·이용약관 링크 유지', ft.includes('href="/privacy.html"') && ft.includes('href="/terms.html"'));
    check(f + ': 자료 해석·인용 안내(ai-guide) 링크 유지', ft.includes('href="ai-guide.html"'));
    check(f + ': 공통 공지 푸터는 그대로', /<footer class="beagu-common-footer" aria-label="배구지수 공통 하단">/.test(h));
    check(f + ': 가이드 허브 CSS 캐시 키 hub3', h.includes('styles/beagu-guide-hub-v1.css?v=20261231-hub3'));
  }
  const gh = read('guide.html');
  check('guide.html: 푸터에 안내 허브 4링크 포함', ['about.html', 'methodology.html', 'release-policy.html', 'faq.html'].every((u) => gh.slice(gh.indexOf('<footer><nav class="beagu-reading-footer-links"'), gh.indexOf('</nav></footer>')).includes('href="' + u + '"')));
  const hubCss = read('styles/beagu-guide-hub-v1.css');
  check('guide-hub CSS: .beagu-reading-footer-links 정의', hubCss.includes('.beagu-reading-footer-links{') && hubCss.includes('.beagu-reading-footer-links a{color:inherit;text-decoration:underline'));
  check('guide-hub CSS: 읽기 페이지 plain footer 폭 보정', hubCss.includes('html[data-beagu-reading-page] body > footer:not(.beagu-common-footer){'));
}

// ── ④ 교직문화 리포트 하단 ────────────────────────────────────────────────────
{
  const cr = read('culture-reports.html');
  check('culture-reports: culture-reading-footer 한 블록', cr.includes('</main><footer class="culture-reading-footer"><nav class="beagu-reading-footer-links"'));
  check('culture-reports: 필수 링크 유지', cr.includes('href="/privacy.html"') && cr.includes('href="/terms.html"') && cr.includes('href="methodology.html"') && cr.includes('href="ai-guide.html"'));
  check('culture-reports: 안내 문장은 main 안에 유지', /<p class="culture-footer-note">배구지수는 공식 학교평가가 아닙니다\. 자발적 인식조사이므로 표본, 학교급, 조사 시기와 비교 방법에 따라 해석이 달라질 수 있습니다\.<\/p>\n<\/main>/.test(cr));
  check('culture-reports: 상태 영역은 푸터 안에', cr.includes('<p class="culture-status" id="culture-live-status" role="status" aria-live="polite"></p></footer>'));
  check('culture-reports: 자체발행 CSS·JS 캐시 키 갱신', cr.includes('styles/beagu-culture-magazine-v1.css?v=20261231-v202243-footer1') && cr.includes('js/beagu-culture-magazine-v1.js?v=20261231-v202243-footer2'));
  const js = read('js/beagu-culture-magazine-v1.js');
  check('culture JS: 자동 성공 상태 문구 제거', !js.includes('조회수와 하트 집계를 확인했습니다.') && !js.includes('읽은 기록을 반영했습니다.'));
  check('culture JS: 조회수·하트 집계 연결/원문 안내 문구 완전 삭제', !/조회수와 하트 집계|원문은 정상적으로|공개 원문은 계속|집계 연결|하트 집계 연결/.test(js));
  check('culture JS: 집계 실패 catch는 상태만 바꾸고 문구 없음', js.includes('}catch{state.available=false;}') && js.includes('}catch{if(!listed)state.available=false;}'));
  check('culture JS: 자동 목록 실패 진단 문구 삭제', !/최근 발행 목록을 불러오지 못했습니다|기존 글은 계속|함께 읽는 연구는 계속|교직문화 리포트는 계속/.test(js));
  const statusCalls = [...js.matchAll(/safeStatus\('([^']*)'\)/g)].map((m) => m[1]);
  check('culture JS: 상태 문구는 사용자 액션 피드백 4개뿐(자동 진단 0)', statusCalls.length === 4 && statusCalls.includes('공감이 반영되었습니다.') && statusCalls.includes('공유할 글 주소를 복사했습니다.') && statusCalls.includes('하트 기록을 이용할 수 없습니다.') && statusCalls.includes('지금은 공감을 반영하지 못했습니다. 다시 시도해 주세요.'), statusCalls);
  const guideHtml = read('guide.html');
  const regionItem = JSON.parse(read('data/guide-index-v1.json')).items.find((i) => i.slug === 'guide-region-sort');
  check('guide.html: 지역 정렬 카드 제목 「비교해 볼까요?」', guideHtml.includes('href="guide-region-sort.html">우리 지역 학교를 기준별로 비교해 볼까요?</a>') && !guideHtml.includes('줄 세워 볼까요?'));
  check('guide-index JSON: 지역 정렬 제목 「비교해 볼까요?」', regionItem && regionItem.title === '우리 지역 학교를 기준별로 비교해 볼까요?', regionItem && regionItem.title);
  const css = read('styles/beagu-culture-magazine-v1.css');
  check('culture CSS: culture-reading-footer·빈 상태 숨김 정의', css.includes('.culture-reading-footer{') && css.includes('.culture-reading-footer .culture-status:empty{display:none}') && css.includes('.beagu-reading-footer-links{'));
}
