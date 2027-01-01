'use strict';
/*
 * v2.02.28l 로컬 배치 11차 계약 검증 — 정적, 네트워크·브라우저 없음.
 *  1) 「통계」(survey.html)에서 설문받는 상자를 분리 → 「설문참여」 전용 페이지(participate.html) 신설
 *     · 옛 survey.html?school=…&qr / ?start=1 / ?ref= / #survey-start 링크는 participate.html로 이동(호환 유지)
 *  2) 메뉴 「📝 설문참여」 — 데스크탑 사이드바·모바일 서랍·모든 정적 내비에서 둘러보기 바로 아래(나의 페이지 위)
 *  3) robots.txt 공개 페이지 Allow 목록(가이드 10편·home·privacy·terms·participate·/js/)
 *  4) privacy.html 7절 응답 수(n) 비공개 원칙 문구 정합성
 *  5) member-card.html 2번 안내 「12/25 이전 공용참여코드(2****) → 적립코드 등록」 통합
 *  6) QR version 4-L(78바이트 용량) — /participate.html?school=ID(&qr) URL
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
const navRe = /<nav id="beagu-primary-nav"[^>]*>([\s\S]*?)<\/nav>/;

// ── 0. 구문 ────────────────────────────────────────────────────────────────
for (const [name, src] of [
  ['communication-court', read('js/beagu-communication-court-v11406.js')],
  ['pocket-court', read('js/beagu-pocket-court-v2.js')],
  ['survey-qr', read('js/beagu-school-survey-qr-v13508.js')],
  ['survey-dialog', read('js/beagu-school-survey-dialog-v1.js')],
  ['member-card', read('js/beagu-member-card-v1.js')],
  ['points-widget', read('js/beagu-points-widget-v1.js')],
]) {
  assert.doesNotThrow(() => new vm.Script(src, { filename: name + '.js' }), name);
  passed += 1;
}
check('self-survey module (type=module) updated to participate.html wording', read('js/beagu-self-survey-v1.js').includes('participate.html?school=ID') && read('js/beagu-self-survey-v1.js').includes('participate.html?start=1'));

// ── 1. participate.html · survey.html 분리 ─────────────────────────────────
{
  check('participate.html exists', fs.existsSync(path.join(root, 'participate.html')));
  const p = read('participate.html');
  const s = read('survey.html');
  check('participate.html title is 설문참여', p.includes('<title>설문참여 · 2026 배구지수 교직문화 조사 | 배구지수</title>'));
  check('participate.html is indexable (no noindex meta)', !p.includes('content="noindex'));
  check('participate.html has survey start button + self-survey app mount',
    p.includes('<button type="button" id="beaguSelfSurveyStart">설문 시작</button>') &&
    p.includes('<section id="beagu-self-survey-app" class="beagu-self-survey-app" hidden aria-live="polite" aria-label="배구지수 자체 설문"></section>'));
  check('participate.html has hero intro + anonymity note + google fallback link',
    p.includes('<p id="tc-intro">선생님의 경험이 누군가에게는 새로운 학교를 선택하는 소중한 길잡이가 됩니다.</p>') &&
    p.includes('id="beaguSelfSurveyAnonymityNote" class="tc-privacy-note">입력한 학교는 학교 단위 조사 통계에 쓰이고, 응답 내용은 개인 계정과 연결하지 않습니다. 그 밖의 개인정보는 일괄 받지 않습니다.</p>') &&
    p.includes('id="surveyFormLink" href="/go/survey/"'));
  check('participate.html keeps start-card CSS + referral notice + share/auth controls',
    p.includes('.survey-panel .tc-actions #beaguSelfSurveyStart{') && p.includes('min-height:62px;padding:14px 58px;border:0;border-radius:18px;') &&
    p.includes('id="referralNotice"') && p.includes('id="referralRetry"') && p.includes('id="tc-share"') && p.includes('id="tc-auth"') && p.includes('id="tc-share-fallback"'));
  check('participate.html loads prefill/referral/self-survey/levelup/notice scripts',
    p.includes('<script src="js/beagu-school-survey-prefill-v1.js?v=20261226-v202226"></script>') &&
    p.includes('<script src="js/beagu-referral-form-config-v1.js?v=20261120-stage2"></script>') &&
    p.includes('<script src="js/beagu-referral-form-v1.js?v=20261227-v202228n"></script>') &&
    p.includes('<script type="module" src="js/beagu-self-survey-v1.js?v=20261227-v202228n"></script>') &&
    p.includes('<script defer src="js/beagu-levelup-celebration-v1.js?v=20261226-v202228i"></script>') &&
    p.includes('id="beaguLevelState"') && p.includes('id="beaguHomeNoticeBody"'));
  check('participate.html has deadline strip + school back-link script + stats link',
    p.includes('id="tc-dday"') && p.includes('id="backToSchool"') && p.includes('href="participate.html"') &&
    p.includes("id=\"surveyParticipateLink\"") === false);
  check('participate.html share link builds participate.html URL', p.includes("const url=new URL('participate.html',location.href);url.search='';url.hash='';"));
  check('participate.html does NOT carry statistics dashboard/region map/history',
    !p.includes('id="tc-dashboard"') && !p.includes('id="tc-region-map-data"') && !p.includes('id="tc-history-archive"') && !p.includes('id="tc-research-section"'));

  check('survey.html has no survey start button / self-survey mount',
    !s.includes('id="beaguSelfSurveyStart"') && !s.includes('id="beagu-self-survey-app"') && !s.includes('beaguSelfSurveyAnonymityNote'));
  check('survey.html does not load self-survey/prefill/referral/levelup scripts',
    !s.includes('beagu-self-survey-v1.js') && !s.includes('beagu-school-survey-prefill-v1.js') && !s.includes('beagu-referral-form-v1.js') && !s.includes('beagu-levelup-celebration-v1.js'));
  check('survey.html keeps statistics content (dashboard · region map · deadline · history · research · protection)',
    s.includes('id="tc-dashboard"') && s.includes('id="tc-region-map-data"') && s.includes('id="tc-region-map-title"') &&
    s.includes('id="tc-dday"') && s.includes('id="tc-school-rate"') && s.includes('id="tc-history-archive"') && s.includes('id="tc-research-section"') &&
    s.includes('설문 응답 및 자료 보호') && s.includes('beagu-history-participation-v12802.js?v='));
  check('survey.html hero links to participate.html instead of a survey box',
    s.includes('<p class="tc-kicker">2026 배구지수 교직문화 조사 · 참여 통계</p>') &&
    s.includes('<a id="surveyParticipateLink" href="participate.html">📝 설문 참여하기 →</a>'));
  check('survey.html legacy URL redirect (school/start/ref/qr/#survey-start) to participate.html, preserving query+hash',
    s.includes('if(q.get("start")==="1"||q.get("start")==="true"||q.has("school")||q.has("ref")||q.has("qr")||h==="#survey-start"||h==="#survey"){location.replace("participate.html"+location.search+location.hash);}'));
  check('survey.html redirect does not fire for region stories links',
    !/q\.has\("region"\)|q\.get\("region"\)/.test(s.slice(s.indexOf('location.replace("participate.html"') - 400, s.indexOf('location.replace("participate.html"'))));
  check('survey.html still exposes deadline date and stats read only',
    s.includes('2027.02.15. 종료 예정') && (s.match(/supabaseClient\.from\(/g) || []).length === 1);
  check('participate.html shares the unified menu assets (l key) and survey CSS',
    p.includes('js/beagu-communication-court-v11406.js?v=20261227-v202228m') &&
    p.includes('js/beagu-pocket-court-v2.js?v=20261227-v202228l') &&
    p.includes('styles/beagu-harmonious-court-v11500.css?v=20261226-v202220') &&
    (p.includes('styles/beagu-self-survey-v1.css?v=20261226-v202226')||p.includes('styles/beagu-self-survey-v1.css?v=20261228-v202232')));
  // v2.02.28m: communication-court 는 m(구독 Lv.0 잠금), pocket-court 는 l 그대로.
  check('44 HTML pages share the communication-court m / pocket-court l key',
    htmlFiles.filter((f) => read(f).includes('js/beagu-communication-court-v11406.js?v=20261227-v202228m')).length === 44 &&
    htmlFiles.filter((f) => read(f).includes('js/beagu-pocket-court-v2.js?v=20261227-v202228l')).length === 44);
  check('no page keeps the old i menu key', htmlFiles.every((f) => !read(f).includes('beagu-communication-court-v11406.js?v=20261226-v202228i') && !read(f).includes('beagu-pocket-court-v2.js?v=20261226-v202228i')));

  // 「웹 자체설문 합산 안내」 (stats page keeps the combined note; JS adds web additions note)
  check('survey.html keeps web self-survey combined-protection note', s.includes('웹 자체 설문 응답은 비공개 데이터베이스에 저장되며, 연결된 공식 설문 응답도 함께 수집합니다.'));
  check('participation script keeps web self-survey additions note', read('js/beagu-history-participation-v12802.js').includes('웹 자체설문에서 5단계를 마친 응답'));
}

// ── 2. 메뉴 「📝 설문참여」 — 둘러보기 바로 아래(나의 페이지 위) ──────────────
{
  const ROUTES = ['index.html','home.html','participate.html','recent-schools.html','challenge.html','member-card.html','store.html','region-finder.html','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','culture-reports.html','guide.html'];
  const LABELS = ['기본대화','둘러보기','설문참여','나의 기록','챌린지','회원증','스토어','지역찾기','지역·학교비교','통계','명예의 전당','학교 MBTI','플레이','리포트','안내'];
  const comm = read('js/beagu-communication-court-v11406.js');
  const routesLine = comm.split('\n').find((l) => l.startsWith('const routes='));
  check('desktop sidebar routes: 설문참여 right after 둘러보기', JSON.stringify([...routesLine.matchAll(/\["([^"]+)", "([^"]+)",/g)].map((x) => x[1])) === JSON.stringify(ROUTES));
  check('desktop sidebar labels match', JSON.stringify([...routesLine.matchAll(/\["([^"]+)", "([^"]+)",/g)].map((x) => x[2])) === JSON.stringify(LABELS));
  check('desktop sidebar adds ask icon path', comm.includes("ask:'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5'"));
  check('desktop sidebar groups: [기본대화·둘러보기·설문참여] | 나의 페이지 [나의 기록…] | 서비스',
    comm.includes('group(...services.slice(0,3)),group(heading,...services.slice(3,7)),subscriptionSection(),group(...services.slice(7))'));
  const mobileLine = comm.split('\n').find((l) => l.startsWith('var mobileRoutes='));
  check('communication-court mobile fallback: 설문참여 after 둘러보기',
    JSON.stringify([...mobileLine.matchAll(/\['([^']+)','([^']+)'\]/g)].map((x) => x[1])) === JSON.stringify(['index.html','home.html','participate.html','recent-schools.html','region-finder.html','statistics.html','games.html','challenge.html','member-card.html','store.html','survey.html','culture-reports.html','guide.html']));
  const pocket = read('js/beagu-pocket-court-v2.js');
  check('mobile drawer: 설문참여 is the third item in the top group (after 둘러보기)',
    /const groups=\[\['',\[\['chat','기본대화','index\.html','[^']+'\],\['home','둘러보기','home\.html','[^']+'\],\['ask','설문참여','participate\.html','[^']+'\]\]\],\['나의 페이지'/.test(pocket));
  check('mobile drawer labels list matches', JSON.stringify([...pocket.matchAll(/\['(chat|home|ask|recent|compare|region|stats|honor|mbti|play|challenge|member|store|report|guide)','([^']+)','([^']+)'/g)].map((x) => x[2])) === JSON.stringify(LABELS));
  for (const page of ['index.html', 'school-qa.html']) {
    const html = read(page);
    const nav = html.match(/<nav class="bolly-side"[\s\S]*?<\/nav>/)[0];
    check(page + ' bolly side menu: 설문참여 right after 둘러보기 and before 나의 페이지 heading',
      /data-menu-route="home">[\s\S]*?<\/a><a class="item" href="participate\.html" data-menu-route="ask">[\s\S]*?<\/a><\/section><section><h3>나의 페이지<\/h3>/.test(nav));
    check(page + ' bolly side menu: 설문참여 is not inside 나의 페이지 section', !/<h3>나의 페이지<\/h3>[\s\S]*participate\.html/.test(nav));
    check(page + ' bolly side routes/labels match full menu', JSON.stringify([...nav.matchAll(/<a class="item" href="([^"]+)"/g)].map((x) => x[1])) === JSON.stringify(ROUTES) &&
      JSON.stringify([...nav.matchAll(/<a class="item"[^>]*>(?:<svg[\s\S]*?<\/svg>)([^<]+)<\/a>/g)].map((x) => x[1])) === JSON.stringify(LABELS));
    check(page + ' noscript includes 설문참여 link', html.includes('<a href="participate.html">설문참여</a>'));
  }
  const navPages = htmlFiles.filter((f) => navRe.test(read(f)));
  check('44 pages carry the static primary nav (incl. participate.html)', navPages.length === 44 && navPages.includes('participate.html'));
  const bad = [];
  for (const f of navPages) {
    const inner = (read(f).match(navRe) || ['', ''])[1];
    const brow = inner.match(/<a href="home\.html"(?: aria-current="page")?>🧭 둘러보기<\/a>/);
    const part = inner.match(/<a href="participate\.html"(?: aria-current="page")?>📝 설문참여<\/a>/);
    if (!brow || !part) { bad.push(f + ':missing'); continue; }
    if (brow.index + brow[0].length !== part.index) bad.push(f + ':not-immediately-after');
    // 설문참여 must come before member-card (나의 페이지) when present
    const mc = inner.indexOf('href="member-card.html"');
    if (mc >= 0 && part.index > mc) bad.push(f + ':after-member-card');
  }
  check('every static nav has 📝 설문참여 immediately after 🧭 둘러보기 (above 나의 페이지)', bad.length === 0, bad.slice(0, 5));
  const pnav = (read('participate.html').match(navRe) || ['', ''])[1];
  check('participate.html static nav marks itself aria-current="page"', pnav.includes('<a href="participate.html" aria-current="page">📝 설문참여</a>'));
}

// ── 3. 설문참여를 가리키는 링크들 ───────────────────────────────────────────
{
  const home = read('home.html');
  check('home #homeSurveyEntry CTA → participate.html?start=1', home.includes('<a class="beagu-home-survey-go" id="homeSurveyGo" href="participate.html?start=1">설문 시작하기 →</a>'));
  check('home static nav keeps 통계 → survey.html and adds 설문참여', home.includes('<a href="survey.html">통계</a>') && home.includes('<a href="participate.html">📝 설문참여</a>'));
  const member = read('member-card.html');
  const memberBody = member.slice(member.indexOf('<main'));
  check('member-card 설문 참여 links → participate.html (2 in main)', (memberBody.match(/href="participate\.html"/g) || []).length === 2 && !member.includes('href="survey.html"'));
  const storeHtml = read('store.html');
  check('store.html 설문 links → participate.html (2 in main)', ((storeHtml.slice(storeHtml.indexOf('<main')).match(/href="participate\.html"/g) || []).length === 2) && !storeHtml.includes('href="survey.html"'));
  check('levels.html 설문 참여 → participate.html', read('levels.html').includes('href="participate.html">설문 참여로 배구공 받기</a>'));
  check('search/search-lv1 light-touch referral link → participate.html?ref=',
    read('search.html').includes("document.getElementById('lightTouchSurveyLink').href='participate.html?ref='+encodeURIComponent(ref);") &&
    read('search-lv1.html').includes("document.getElementById('lightTouchSurveyLink').href='participate.html?ref='+encodeURIComponent(ref);"));
  check('r/index.html fallback links → ../participate.html', (read('r/index.html').match(/\.\.\/participate\.html/g) || []).length === 2);
  check('school-report school record link + share URL → participate.html?school=',
    read('school-report.html').includes('id="schoolRecordSurveyLink" class="survey-link" href="participate.html"') &&
    read('school-report.html').includes("'https://baeguindex.com/participate.html?school='+encodeURIComponent(id)") &&
    read('school-report.html').includes("$('schoolRecordSurveyLink').href='participate.html'"));
  check('AI prompt destinations for 설문 참여 → participate.html',
    ['school-report.html', 'js/beagu-ai-questions-v1.js', 'js/statistics-compare.js'].every((f) => read(f).includes('우리 학교 이야기 기록하기·설문 참여 — https://baeguindex.com/participate.html')));
  check('stats anchors (#tc-region-stories/#tc-history) stay on survey.html',
    read('school-report.html').includes('survey.html#tc-region-stories') && read('school-report.html').includes('survey.html#tc-history'));
  check('member-card JS invite URL → /participate.html?ref=', read('js/beagu-member-card-v1.js').includes("window.location.origin + '/participate.html?ref='"));
  check('points widget invite URL → /participate.html?ref=', read('js/beagu-points-widget-v1.js').includes('`${window.location.origin}/participate.html?ref=${encodeURIComponent(code)}`'));
  check('QR poster/official link uses qr().schoolURL(id,true) (now participate.html)',
    read('js/beagu-school-survey-dialog-v1.js').includes('poster.href=link.href=qr().schoolURL(id,true);'));
  check('sitemap.xml includes participate.html and keeps 23 existing URLs (24 total)',
    read('sitemap.xml').includes('<url><loc>https://baeguindex.com/participate.html</loc></url>') && (read('sitemap.xml').match(/<loc>/g) || []).length === 24);
  check('admin.html help notes 새 추천 링크는 /participate.html?ref=', read('admin.html').includes('/participate.html?ref='));
  check('survey.html in-page inline script no longer builds share URL with survey.html', !read('survey.html').includes("new URL('survey.html'"));
}

// ── 4. QR version 4-L (participate.html URL) ───────────────────────────────
{
  const qr = require('../js/beagu-school-survey-qr-v13508.js');
  check('QR URL is https://baeguindex.com/participate.html?school=ID(&qr)',
    qr.schoolURL('7832070') === 'https://baeguindex.com/participate.html?school=7832070' &&
    qr.schoolURL('7832070', true) === 'https://baeguindex.com/participate.html?school=7832070&qr');
  check('URL lengths fit 78-byte v4-L capacity (54 / 57)',
    qr.schoolURL('ABC1234').length === 54 && qr.schoolURL('ABC1234', true).length === 57);
  const m = qr.matrix('ABC1234', true);
  check('QR matrix is 33×33 (version 4)', Array.isArray(m) && m.length === 33 && m.every((r) => r.length === 33));
  check('QR SVG viewBox is 41×41 (33 + 8 quiet)', (() => { const doc = { createElementNS: (ns, tag) => ({ tag, attrs: {}, children: [], setAttribute(k, v) { this.attrs[k] = v; }, append(...n) { this.children.push(...n); } }) }; const svg = qr.makeSvg(doc, 'ABC1234'); return svg.attrs.viewBox === '0 0 41 41' && svg.children[0].attrs.width === '41'; })());
  check('QR v4 rejects oversized/invalid input', qr.matrix('bad') === null && qr.matrix('') === null);
  check('dialog poster cell sized for 33-module QR (10px)', read('js/beagu-school-survey-dialog-v1.js').includes('const cell=matrix.length>29?10:12,side=(matrix.length+8)*cell,x=(720-side)/2,y=245;'));
  check('school-report loads QR/dialog with l key',
    read('school-report.html').includes('js/beagu-school-survey-qr-v13508.js?v=20261227-v202228l') &&
    read('school-report.html').includes('js/beagu-school-survey-dialog-v1.js?v=20261227-v202228l'));
}

// ── 5. robots.txt Allow 목록 ────────────────────────────────────────────────
{
  const robots = read('robots.txt');
  const blocks = robots.split(/\n(?=User-agent: )/).map((b) => {
    const ua = (b.match(/^User-agent: (.+)$/m) || [, ''])[1].trim();
    return { ua, allow: [...b.matchAll(/^Allow: (.+)$/gm)].map((x) => x[1].trim()), disallow: [...b.matchAll(/^Disallow: (.+)$/gm)].map((x) => x[1].trim()) };
  });
  const needed = ['/guide.html$', '/guide-start.html$', '/guide-school-card.html$', '/guide-region-sort.html$', '/guide-junior-teacher.html$', '/guide-mbti.html$', '/guide-levels.html$', '/guide-honor.html$', '/guide-invite.html$', '/guide-game.html$', '/home.html$', '/privacy.html$', '/terms.html$', '/participate.html$', '/js/'];
  for (const ua of ['OAI-SearchBot', 'Claude-SearchBot', '*']) {
    const blk = blocks.find((b) => b.ua === ua);
    check('robots ' + ua + ': all 15 new Allows present under Disallow: /', !!blk && blk.disallow.includes('/') && needed.every((n) => blk.allow.includes(n)), blk && blk.allow.slice(-12));
    check('robots ' + ua + ': keeps previous allows (index · faq · agents' + (ua === '*' ? ' · survey · styles · assets' : '') + ')', !!blk && ['/index.html$', '/faq.html$', '/agents/', ...(ua === '*' ? ['/survey.html$', '/styles/', '/assets/'] : [])].every((n) => blk.allow.includes(n)));
  }
  for (const ua of ['GPTBot', 'ClaudeBot', 'Google-Extended']) {
    const blk = blocks.find((b) => b.ua === ua);
    check('robots ' + ua + ' (AI training) stays Disallow: / without Allow list', !!blk && blk.disallow.includes('/') && blk.allow.length === 0);
  }
  // 11 public sitemap guides + home + participate+privacy+terms allowed, hidden pages not allowed
  const allowStar = blocks.find((b) => b.ua === '*').allow;
  const allowed = (p) => allowStar.some((a) => a.endsWith('$') ? new RegExp('^' + a.slice(0, -1).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$').test(p) : (a.endsWith('/') ? p.startsWith(a) : a === p));
  const sitemapLocs = [...read('sitemap.xml').matchAll(/<loc>https:\/\/baeguindex\.com(\/[^<]*)<\/loc>/g)].map((x) => x[1]);
  check('every sitemap URL (24) is allowed for User-agent: *', sitemapLocs.length === 24 && sitemapLocs.every(allowed), sitemapLocs.filter((p) => !allowed(p)));
  for (const hidden of ['/recent-schools.html', '/member-card.html', '/store.html', '/school-qa.html', '/index.html', '/admin.html']) {
    // index.html was already allowed before; others must remain blocked or unchanged policy
    if (hidden !== '/index.html') check('robots * does not newly allow ' + hidden, !allowStar.includes(hidden + '$'));
  }
}

// ── 6. privacy.html 개인정보 관리 중심 간결 개정(v2.02.28o — 내부 웹 구조 제거) ─────────
{
  const p = read('privacy.html');
  const article = (p.match(/<main>[\s\S]*?<\/main>/) || [''])[0];
  check('privacy stays personal-info only without web structure details', !/localStorage|sessionStorage|beagu-visitor-v1|beagu-widget-device-v1|beagu-level-session-v1|beagu-owner-device-v1|owner-device|Supabase|API|소표본 보호 기준/.test(article));
  check('privacy has five slim sections', (article.match(/<h2 id="/g) || []).length === 5 && article.includes('<h2 id="collect">1. 수집하는 정보와 원칙</h2>') && article.includes('<h2 id="sharing">3. 제3자 제공과 처리 위탁</h2>') && article.includes('<h2 id="rights">4. 이용자의 권리와 문의 방법</h2>') && article.includes('<h2 id="changes">5. 시행일과 개정 안내</h2>'));
}

// ── 7. member-card 2번 안내 12/25 공용참여코드 통합 ─────────────────────────
{
  const m = read('member-card.html');
  const s2 = m.slice(m.indexOf('id="memberCardStepOpen"'), m.indexOf('id="memberCardStepCreate"'));
  // v2.02.28m: 12/25 날짜 기준 → 구글폼즈 설문 기준.
  check('member-card step 2 text integrates 구글폼즈 공용참여코드(2****) → 적립코드 등록',
    s2.includes('<p class="beagu-mc-guest-step-text">이미 회원번호가 있으면 입력해 회원증을 열어요. 구글폼즈로 설문에 참여하시고 공용참여코드(2****)를 받으셨다면 아래 「적립코드 등록」에 입력해 주세요. 회원번호가 자동으로 발급되고 Lv.2 회원증이 열려요.</p>') && !m.includes('12/25 이전에'));
  check('member-card guest box no longer has old step 2 sentence', !m.includes('적립코드가 있으면 아래 「적립코드 등록」에 입력하세요.'));
  check('member-card JS key o, CSS key o (v2.02.28o)', m.includes('js/beagu-member-card-v1.js?v=20261227-v202228o') && m.includes('styles/beagu-member-card-v1.css?v=20261227-v202228o'));
  check('levels points widget key l', read('levels.html').includes('js/beagu-points-widget-v1.js?v=20261227-v202228o'));
}

console.log('PASS v202228l local batch 11 — participate split · menu 설문참여 · robots · privacy n · member-card 2번 (' + passed + ' checks)');
