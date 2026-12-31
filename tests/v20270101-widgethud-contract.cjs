'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 석담님 지시 #68455 · #68493 정적 계약.
 *   ① 위젯 볼리 HUD 항목(경험치 EXP % · 🏐 보유 배구공) 클릭·탭·Enter/Space → 위젯 볼리가 무엇이고 어디에 쓰이는지 자세히 답한다.
 *   ② 위젯 볼리가 메뉴·화면을 설명하는 답이면 답 말풍선 아래에 그 메뉴로 바로 가는 링크 칩을 함께 붙인다(최대 2개 · 중복 금지 · 잡담/인사/오류 제외).
 * 브라우저 실측은 tests/v20270101-widgethud-browser.cjs.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); assert.ok(cond, name); }
  passed += 1;
};

const WIDGET_KEY = '20270101-bollyfold1';
const DWELL_KEY = '20270101-v202244a';
const SKINS_KEY = '20261231-v202243';

const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort();
const widgetJs = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const htmlHud = widgetJs.slice(widgetJs.indexOf('<div class="beagu-bw-hud" id="beaguBwHud"'), widgetJs.indexOf('<div class="beagu-bw-hud-exp-track"'));

// ── 0. 캐시 키 — 위젯 JS·CSS만 새 키, z-index 2000·다른 스크립트 키 유지 ──────────────
{
  const widgetTag = 'js/beagu-bolly-widget-v1.js?v=' + WIDGET_KEY;
  const withWidget = htmlFiles.filter((f) => read(f).includes(widgetTag));
  check('위젯 JS 새 캐시 키 ' + WIDGET_KEY + ' — 46쪽 모두 정확히 1번', withWidget.length === 46 && withWidget.every((f) => read(f).split(widgetTag).length === 2), withWidget.length);
  check('옛 위젯 키(20270101-v202244a) 잔존 0', !htmlFiles.some((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20270101-v202244a')));
  check('위젯 JS 안의 CSS 로더 키도 ' + WIDGET_KEY + ' (2곳)', widgetJs.includes('/styles/beagu-bolly-widget-v1.css?v=' + WIDGET_KEY) && widgetJs.includes("'styles/beagu-bolly-widget-v1.css?v=" + WIDGET_KEY + "'") && !widgetJs.includes('beagu-bolly-widget-v1.css?v=20270101-v202244a'));
  check('체류 배구공 키는 그대로 ' + DWELL_KEY, htmlFiles.filter((f) => read(f).includes('js/beagu-dwell-ball-v1.js?v=' + DWELL_KEY)).length === 48);
  check('스킨 키는 그대로 ' + SKINS_KEY, widgetJs.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + SKINS_KEY + "';"));
  const z = (widgetCss.match(/\.beagu-bw-root\{[^}]*z-index:(\d+)/) || [])[1];
  check('위젯 루트 z-index 2000 그대로', Number(z) === 2000, z);
  check('위젯 CSS 머리 주석에 v2.02.44 z-index 2000 설명 유지 + v2.02.45 추가', widgetCss.includes('z-index 2000') && widgetCss.includes('v2.02.44') && widgetCss.includes('v2.02.45'));
  check('새 마이그레이션 없음(운영 DB 변경 없음)', !fs.readdirSync(path.join(root, 'supabase/migrations')).some((f) => /20270101|widgethud/.test(f)));
}

// ── 1. 지시 1 — HUD 경험치·배구공이 버튼(접근 가능) ──────────────────────────────────
{
  check('HUD 마크업: EXP 는 <button type="button"> — data-hud-explain="exp" · aria-label · 기본 「EXP 0%」', /<button type="button" class="beagu-bw-hud-exp-text beagu-bw-hud-help" id="beaguBwHudExpText" data-hud-explain="exp"[^>]*aria-label="경험치 설명 보기">EXP 0%<\/button>/.test(htmlHud), htmlHud.slice(0, 400));
  check('HUD 마크업: 보유 배구공도 <button type="button"> — data-hud-explain="balls" · aria-label · 🏐 <strong id="beaguBwHudBallsValue">0</strong>', /<button type="button" class="beagu-bw-hud-balls beagu-bw-hud-help" id="beaguBwHudBalls" data-hud-explain="balls"[^>]*aria-label="보유 배구공 설명 보기">🏐 <strong id="beaguBwHudBallsValue">0<\/strong><\/button>/.test(htmlHud));
  check('HUD 아랫줄 순서 유지: EXP 버튼 · 배구공 버튼 · 🎒 인벤토리 링크(기존 href 그대로)', htmlHud.indexOf('id="beaguBwHudExpText"') < htmlHud.indexOf('id="beaguBwHudBalls"') && htmlHud.indexOf('id="beaguBwHudBalls"') < htmlHud.indexOf('id="beaguBwHudInventory"') && htmlHud.includes('id="beaguBwHudInventory" href="store.html#inventory" aria-label="스토어에서 산 아이템을 보는 인벤토리로 이동">🎒 인벤토리</a>'));
  check('Lv. 배지·회원번호 복사 버튼은 기존 기능 그대로', htmlHud.includes('id="beaguBwHudLevel">Lv.0</span>') && widgetJs.includes("hudMember.addEventListener('click'") && widgetJs.includes('navigator.clipboard.writeText(memberId)') && widgetJs.includes("HUD_IDENTITY_LABEL + '를 복사했어요'"));
  check('HUD 옛 <span> 마크업 제거', !htmlHud.includes('<span class="beagu-bw-hud-exp-text"') && !htmlHud.includes('<span class="beagu-bw-hud-balls"'));
  check('renderHud: 버튼 aria-label·title 을 현재 값으로 갱신(경험치 % · 배구공 개수)', widgetJs.includes("hudExpText.setAttribute('aria-label', '경험치 ' + bar.short + ' — 누르면 설명 보기');") && widgetJs.includes("hudBalls.setAttribute('aria-label', '보유 배구공 ' + fmtNum(points.balls) + '개 — 누르면 설명 보기');"));
  check('CSS: HUD 도움 버튼 — cursor:pointer · hover · active · focus-visible', /\.beagu-bw-hud-help\{[^}]*cursor:pointer[^}]*\}/.test(widgetCss) && /\.beagu-bw-hud-help:hover\{/.test(widgetCss) && /\.beagu-bw-hud-help:active\{/.test(widgetCss) && /\.beagu-bw-hud-help:focus-visible\{/.test(widgetCss));
  check('CSS: 44px 터치 영역(::after 투명 히트 영역 height:44px)', /\.beagu-bw-hud-help::after\{[^}]*height:44px/.test(widgetCss));
  check('EXP 바(.beagu-bw-hud-exp-track)도 클릭 가능(cursor:pointer + 클릭 핸들러)', /\.beagu-bw-hud-exp-track\{[^}]*cursor:pointer/.test(widgetCss) && widgetJs.includes("hudExpTrack.addEventListener('click', () => explainHudItem('exp'));"));
  check('클릭 핸들러 3개: EXP 버튼 · 배구공 버튼 · EXP 바', widgetJs.includes("hudExpText.addEventListener('click', () => explainHudItem('exp'));") && widgetJs.includes("hudBalls.addEventListener('click', () => explainHudItem('balls'));"));
  check('게임 중(widgetTossActive())에는 방해하지 않는다', /function explainHudItem\(kind\) \{\s*if \(widgetTossActive\(\)\) return;/.test(widgetJs));
  check('대화창이 닫혀 있으면 열고(open) 대화 로그에 남긴다(pushUser + pushBot + render)', /function explainHudItem\(kind\)[\s\S]{0,400}if \(!state\.open\) open\(\);[\s\S]{0,200}if \(!state\.chat\.length\) startChat\(\);[\s\S]{0,200}pushUser\(info\.userText\);[\s\S]{0,120}pushBot\(\{ text: info\.text, links: info\.links, hudExplain: which \}\);[\s\S]{0,40}render\(\);/.test(widgetJs));
  check('열린 직후 이전 대화(history)를 불러와도 새 설명 말풍선을 지우지 않는다', widgetJs.includes('if (state.chat.length > 1) state.chat = [restoredIntro, ...restored, restoredOutro, ...state.chat.slice(1)];'));
}

// ── 2. 지시 1 — 설명 내용은 코드에서 확인한 실제 정책 숫자 ────────────────────────────
{
  const expMsg = widgetJs.slice(widgetJs.indexOf('function hudExplainMessage(kind)'), widgetJs.indexOf('function explainHudItem(kind)'));
  check('경험치 설명: 레벨 기준 Lv.1 100 · Lv.2 200 · Lv.3 400 EXP', expMsg.includes('레벨 기준: Lv.1 100 EXP · Lv.2 200 EXP · Lv.3 400 EXP'));
  check('경험치 설명: 설문 6스테이지(+30/+35/+15/+20 · 6스테이지 주관식 최대 +120) · 적립코드(회원당 1회 · 200까지 부족분) · 동료 초대(+100) · 게임/체류는 경험치 없음', expMsg.includes('2~5스테이지 +30/+35/+15/+20') && expMsg.includes('현장의 목소리') && expMsg.includes('최대 +120 EXP') && expMsg.includes('적립코드(회원당 1회 · Lv.2 기준 200까지 부족분)') && expMsg.includes('동료 초대(1명당 +100 EXP·배구공 +100개)') && expMsg.includes('경험치 없이 배구공만 늘어요'));
  check('경험치 설명: 내 현재 EXP·다음 레벨까지 남은 EXP (hudExpBar().end 기준)', expMsg.includes("const end = hudExpBar(exp, lv).end;") && expMsg.includes("'까지 ' + fmtNum(remain) + ' EXP 남았어요.'") && expMsg.includes('Lv.3(최고 레벨)'));
  check('경험치 설명: 스토어에서 써도 경험치는 줄지 않는다', expMsg.includes('스토어에서 배구공을 써도 경험치는 줄지 않아 레벨도 그대로예요'));
  check('경험치 설명: Lv.0·비로그인에는 설문 1스테이지/로그인·회원증 안내를 곁들인다', expMsg.includes('Lv.1이 되려면 설문 1스테이지(13문항)를 마치거나 적립코드를 등록해야 해요') && expMsg.includes('회원번호로 로그인하면 내 경험치와 다음 레벨까지 남은 EXP를 보여 드려요. 회원증에서 회원번호를 만들거나 로그인해 주세요.'));
  check('경험치 설명 링크 칩: levels.html', expMsg.includes("links: [{ label: '📊 레벨·경험치 안내로 가기', href: 'levels.html' }]"));
  check('배구공 설명: 스토어 재화 · 쓰는 곳(볼리 스킨 60·90·120·150 · 회원증 디자인 60·90·120·150 · 질문권 30개 +5회 · 비교 칸 80개 최대 5칸 · 피드카드 50·50·80개 7일)', expMsg.includes('배구지수 스토어에서 쓰는 재화') && expMsg.includes('볼리 캐릭터 스킨(60·90·120·150개), 회원증 디자인(60·90·120·150개)') && expMsg.includes('볼리 질문권(30개 · 오늘 볼리 질문 +5회)') && expMsg.includes('비교 칸 확장권(80개 · 학교·지역 비교 칸 +1칸, 최대 5칸)') && expMsg.includes('피드카드 꾸미기(50·50·80개 · 7일)'));
  check('배구공 설명: 스토어에서 써도 EXP·레벨은 줄지 않음 · 🎒 인벤토리 · 모으는 곳(설문·초대·게임 1,000점당 +1·체류 +1 하루 12개) · 내 보유 수', expMsg.includes('스토어에서 배구공을 써도 경험치(EXP)와 레벨은 줄지 않아요') && expMsg.includes('「🎒 인벤토리」') && expMsg.includes('게임(1,000점당 +1개 · 경험치 없음)') && expMsg.includes('체류 배구공(잡으면 +1개 · 하루 12개까지 · 경험치 없음)') && expMsg.includes("'지금 보유 배구공은 ' + fmtNum(balls) + '개예요."));
  check('배구공 설명 링크 칩: store.html', expMsg.includes("links: [{ label: '🏪 스토어로 가기', href: 'store.html' }]"));
  // 사실 근거가 실제 화면 정책과 같은지(회귀 방지)
  const levels = read('levels.html');
  check('근거: levels.html 정책 문구와 일치(100/200/400 · 2~5스테이지 +30/+35/+15/+20 · 최대 +120)', levels.includes('100 EXP') && levels.includes('200 EXP') && levels.includes('400 EXP') && levels.includes('+30/+35/+15/+20') && levels.includes('최대 +120'));
  const catalog = read('js/beagu-store-catalog-v1.js');
  check('근거: store 카탈로그 가격과 일치(60/90/120/150 · 질문권 30 · 비교 칸 80 · 피드카드 50/50/80 · 7일)', catalog.includes('price_points: 60') && catalog.includes('price_points: 150') && catalog.includes("name: '볼리 질문권', tagline: '보관 후 사용 · 오늘 볼리 질문 한도 +5회', price_points: 30") && catalog.includes("price_points: 80, max_unlocks: 3") && catalog.includes('price_points: 50, days: 7'));
}

// ── 3. 지시 2 — 메뉴 바로가기 칩 유틸(menuLinksForText) ───────────────────────────────
{
  const rulesSrc = widgetJs.slice(widgetJs.indexOf('const MENU_LINK_RULES = ['), widgetJs.indexOf('// 문장 하나에서 메뉴 바로가기 칩을 고른다'));
  const hrefs = [...rulesSrc.matchAll(/href: '([^']+)'/g)].map((m) => m[1]);
  check('매핑 규칙에 실제 페이지 11개: store·levels·participate·member-card·region-finder·search·statistics·culture-reports·games·challenge·index', ['store.html', 'levels.html', 'participate.html', 'member-card.html', 'region-finder.html', 'search.html', 'statistics.html', 'culture-reports.html', 'games.html', 'challenge.html', 'index.html'].every((h) => hrefs.includes(h)) && hrefs.length === 11, hrefs);
  check('없는 메뉴로는 칩을 만들지 않는다 — 모든 href 가 저장소에 실제 파일', hrefs.every((h) => fs.existsSync(path.join(root, h))));
  check('최대 2개로 제한', /if \(out\.length >= 2\) break;/.test(widgetJs));
  check('인사·잡담·오류 문구에는 붙이지 않는다(제외 규칙)', widgetJs.includes("if (/^(?:안녕|반가|하이|고마워|고맙|감사|잘\\s*지내|뭐\\s*해|누구)/.test(t)) return [];") && widgetJs.includes('받지\\s*못했') && widgetJs.includes('연결이\\s*잠시\\s*끊겼') && widgetJs.includes('잠시\\s*후\\s*다시\\s*(?:시도|물어)'));
  check('attachMenuLinks: 이미 링크가 붙은 답이면 중복으로 붙이지 않는다', /function attachMenuLinks\(m\) \{\s*if \(!m \|\| m\.role !== 'bot'\) return m;\s*if \(Array\.isArray\(m\.links\) && m\.links\.length\) return m;/.test(widgetJs));
  check('pushBot 모든 결정적 안내에 자동 적용(이미 링크 있으면 그대로 · noMenuLinks 로 접수 대화 제외)', widgetJs.includes('if (skipMenu !== true) attachMenuLinks(m);') && widgetJs.includes('const skipMenu = f.noMenuLinks === true;') && (widgetJs.match(/noMenuLinks: true/g) || []).length === 4);
  check('AI/FAQ 답(askBolly)에도 링크 없는 안내 답이면 자동 적용 · 서버 answer_links · 실패 대안 링크는 그대로', widgetJs.includes("else if (res.status === 403 && data.error === 'level_required') { botMsg.text = data.message || '이 정보는 더 높은 레벨에서 열려요.'; attachMenuLinks(botMsg); }") && widgetJs.includes("botMsg.links = Array.isArray(data.answer_links) ? data.answer_links.filter((l) => l && typeof l.href === 'string' && typeof l.label === 'string').slice(0, 3) : [];") && widgetJs.includes('if (!botMsg.links.length && (data.status === \'provider_unavailable\' || data.status === \'error\' || !String(data.message || data.answer || data.assistant_reply || \'\').trim())) botMsg.links = QA_FAILURE_LINKS;') && widgetJs.includes('attachMenuLinks(botMsg);'));
  check('불러온 이전 대화의 볼리 답에도 메뉴 칩(링크 없는 답)', widgetJs.includes('attachMenuLinks(bm);'));
  check('링크 칩 렌더: 기존 .beagu-bw-link 경로 · target="_blank" 유지', widgetJs.includes('<div class="beagu-bw-links">${m.links.map((l) => `<a class="beagu-bw-link" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join(\'\')}</div>'));
  check('CSS: 링크 칩 모양(inline-flex · border-radius:999px · min-height:34px · hover · focus-visible) — 밑줄 링크 아님', /\.beagu-bw-link\{[^}]*display:inline-flex[^}]*border-radius:999px[^}]*text-decoration:none/.test(widgetCss) && /\.beagu-bw-link:hover\{/.test(widgetCss) && /\.beagu-bw-link:focus-visible\{/.test(widgetCss) && !/\.beagu-bw-link\{[^}]*text-decoration:underline/.test(widgetCss));
  check('시험용 export: explainHud · menuLinksForText · hudExplainText', widgetJs.includes('explainHud: (kind) => explainHudItem(kind),') && widgetJs.includes('menuLinksForText: (text) => menuLinksForText(text),') && widgetJs.includes('hudExplainText: (kind) => hudExplainMessage(kind === \'balls\' ? \'balls\' : \'exp\'),'));
}

console.log('PASS: v2.02.45 widgethud contract (' + passed + ' checks)');
