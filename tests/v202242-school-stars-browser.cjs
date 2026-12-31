'use strict';
// v2.02.43 로컬 후보 Playwright 검증 — 상세조회 학교 만족도 별점 (2026-12-31, 로컬 전용)
// usage: node tests/v202242-school-stars-browser.cjs [screenshotDir]
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), origin = 'https://preview.invalid';
const outDir = process.argv[2] || '';
const allow = new Set(['beagu-school-subscription-v1','beagu-game-rank-ui-v12304','beagu-game-rank-snapshot-v12304','beagu-game-medal-placement-v12304','beagu-game-medals-v12304','beagu-honor-core-v12310','beagu-honor-ui-v12311','beagu-first-participation-v1','beagu-region-honor-v1','school-search-card-v1',
 'master-percentiles-v1.2','beagu-card-report-analysis-v1','beagu-report-action-dock-v1','beagu-detail-rails-v1','beagu-rotary-picker-v1',
 '2026-approved-question-results','2026-questionnaire-options-v1.2','public-school-basics-2026-v1','beagu-survey-fold-v1',
 'beagu-school-stars-v1','historical-questionnaire-choices','historical-original-questions','beagu-history-question-v1','school-facilities-v11126']);
const LABEL = { 5: '매우 그렇다', 4: '그렇다', 3: '보통이다', 2: '그렇지 않다', 1: '전혀 그렇지 않다' };
let total = 0;
const ok = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 300))); throw new Error(name); } total += 1; };

async function openReport(browser, width, sat, with2025) {
  const school_id = 'X123456';
  const school = { school_id, school_name: '가상봄초등학교', address: '강원특별자치도 가상시 봄길 12', support_office: '가상솔교육지원청', sido: '강원', establishment: '공립', status: '운영' };
  const axis = [54, 62, 74];
  const satLabel = sat === 'none' ? null : LABEL[sat];
  const q49 = satLabel ? [{ questionId: 'Q49', row: 0, values: [satLabel] }, { questionId: 'Q49', row: 1, values: ['그렇다'] }] : [{ questionId: 'Q49', row: 1, values: ['그렇다'] }];
  const data = {
    'data/public-school-basics-2026-v1.json': { version: 'schoolinfo-2026-certified-v1', source_year: 2026, rows: Array.from({ length: 6277 }, (_, i) => [i ? 'Z' + String(i).padStart(6, '0') : school_id, 312, 28, 8, 4]) },
    'data/public-school-reports-v1.json': {},
    'data/public-2023-2025-school-records-v2.json': { schoolIdsByYear: { 2023: [school_id], 2024: [school_id], 2025: [school_id] } },
    'data/public-lv0-percentiles-v1.2.json': { data_version: 'public-lv0-20261120-all-regions-verified-percentiles-v1.4', publication_status: 'LV0_EXISTING_PUBLIC_SCOPE', rows: [{ school_id, percentiles: axis, statuses: axis.map(() => 'EXISTING_PUBLIC_VALUE_PRESERVED') }] },
    'rest/v1/beagu_home_cumulative_stats': [{ participation2026: { year: 2026, scope: 'public_valid_school_participation_v1', status: 'complete', revision: '1'.repeat(32), schoolIds: [school_id] } }]
  };
  const level = 1, mobile = width <= 768;
  const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : 844 }, deviceScaleFactor: width === 390 ? 2 : 1, hasTouch: mobile, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push('console: ' + msg.text().slice(0, 210)); });
  page.setDefaultTimeout(35000);
  await page.addInitScript(({ school, level, axis }) => {
    if (level) localStorage.setItem('beagu-level-session-v1', 'test-token');
    window.SUPABASE_URL = 'https://preview.invalid'; window.SUPABASE_PUBLISHABLE_KEY = 'fixture';
    window.supabaseClient = { from: table => {
      const data = table === 'schools' ? school : table === 'beagu_2025_empirical_percentiles' ? { national_percentile: axis[2] } : table === 'beagu_school_report_yearly' ? axis.map((percentile, i) => ({ survey_year: 2023 + i, percentile })) : [];
      const query = new Proxy({ then: resolve => resolve({ data, error: null }) }, { get: (t, key) => key in t ? t[key] : () => query }); return query;
    } };
    window.BeaguSchoolLikes = { create() { const b = document.createElement('button'); b.innerHTML = '<span class="school-like-glyph">♡</span><span class="school-like-count">0</span>'; b.className = 'school-like-button'; return b; }, refreshCards() {} };
    window.BeaguSchoolViewCounts = { refreshOne(b) { b.querySelector('strong').textContent = '6'; } };
    window.BeaguOfficialSchoolRankReader = async () => ({ scope: 'verified_complete', categories: { total: [{ schoolId: school.school_id, schoolName: school.school_name, rank: 1, value: 520 }], volleyFastest: [], volleyScore: [], runScore: [] } });
    window.BeaguSchoolGamePoints = { readTotals: async () => new Map([[school.school_id, 520]]), refreshCards() {}, refreshOne() {} };
  }, { school, level, axis });
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname.slice(1);
    const json = d => route.fulfill({ json: d });
    if (url.origin !== origin) return route.fulfill({ status: 200, body: '', contentType: req.resourceType() === 'stylesheet' ? 'text/css' : 'text/plain' });
    if (p === 'school-report.html') {
      const read = file => fs.readFileSync(path.join(root, file), 'utf8');
      const html = read(p).replace(/<link [^>]*href="(styles\/[.\w-]+\.css)[^"]*"[^>]*>/gi, (tag, css) => '<style>' + read(css) + '</style>')
        .replace(/<script [^>]*src="([^"]?[^"]*)"[^>]*><\/script>/gi, (tag, file) => allow.has(path.basename(file.split('?')[0], '.js')) ? tag : '');
      return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    }
    if (Object.hasOwn(data, p)) return json(data[p]);
    if (/^data\/[.\w-]+\.json$/.test(p) && fs.existsSync(path.join(root, p))) return route.fulfill({ path: path.join(root, p) });
    if (p.startsWith('functions/v1/')) {
      const body = req.postDataJSON();
      if (body.action === 'verify') return json({ level, provisional: false, expires_at: '2099-01-01T00:00:00Z' });
      if (body.action === 'school' && body.scope === 'history') return json({ scope: 'history', school_id, level, edited2026: true, editedPercentile: 86, schoolQuestionModes: with2025 ? [{ year: 2025, questionId: 'Q17', modeOption: '② ★★★★☆' }] : [], schoolQuestionSelections: [], historyStatus: 'OK', rows: [], participationYears: [2025] });
      if (body.action === 'school') return json({ scope: body.scope, school_id, level, edited2026: true, editedPercentile: 86, schoolQuestionResults2026: q49, schoolQuestionModes: [], historyStatus: 'OK', rows: [], participationYears: [2025] });
      if (body.action === 'percentiles') return json({ honorParticipation2026: { scope: 'approved_registered_edition_membership_v1', basis: 'current_approved_visible_edition', level: 1, year: 2026, status: 'complete_batch', schools: [{ schoolId: school_id, participated: true }] }, housingPricesStatus: 'OK', housingPrices: { [school_id]: 203000000 }, remoteSchoolDesignations2026: {}, septemberParticipationRate2023: { [school_id]: 80 }, septemberParticipationStatus: 'OK', values: {} });
      if (body.action === 'survey_comparisons') return json({ year: body.year, region: body.region, items: {} });
      return json({});
    }
    if (/^(styles|js)\/[.\w-]+\.(css|js)$/.test(p) && fs.existsSync(path.join(root, p)) && (!p.endsWith('.js') || allow.has(path.basename(p, '.js')))) return route.fulfill({ path: path.join(root, p) });
    return route.fulfill({ body: '', contentType: p.endsWith('.js') ? 'application/javascript' : 'text/plain' });
  });
  await page.goto(origin + '/school-report.html?school_id=' + school_id);
  await page.waitForFunction(level => document.querySelector('#tier' + level)?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#mainContent').hidden, level);
  const dockHistory = page.locator('#reportDockHistory');
  if (await dockHistory.count()) await dockHistory.click().catch(() => {});
  await page.waitForTimeout(1000);
  await page.evaluate(() => { for (const d of document.querySelectorAll('#historyYears>details')) d.open = true; });
  await page.waitForFunction(() => document.querySelectorAll('[id^="reportOutcomes-"]').length >= 4 && document.querySelector('#reportOutcomes-2026')?.hidden === false, null, { timeout: 20000 });
  await page.waitForTimeout(1800);
  return { page, errors };
}

async function checkLayout(page, width, label) {
  const res = await page.evaluate(() => {
    const doc = document.documentElement;
    const vw = innerWidth;
    const outside = [];
    for (const el of document.querySelectorAll('#historyYears .report-body, #reportOutcomes-2026, #reportOutcomes-2026 *, #historyYears [data-year="2025"] .hq-cell, #historyYears [data-year="2025"] .hq-cell *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.left < -1 || r.right > vw + 1) outside.push((el.id || el.className || el.tagName) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    }
    const clipped = [...document.querySelectorAll('#reportOutcomes-2026, #reportOutcomes-2026 *, #historyYears [data-year="2025"] .hq-cell, #historyYears [data-year="2025"] .hq-cell *')]
      .filter(el => el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible')
      .map(el => el.className || el.tagName);
    return { scrollW: doc.scrollWidth, vw, outside: outside.slice(0, 8), clipped: clipped.slice(0, 8) };
  });
  ok(label + ': 가로 넘침 0 (document scrollWidth)', res.scrollW <= res.vw + 1, res);
  ok(label + ': 별점 블록·비교표 칸이 뷰포트 밖으로 나가지 않음', res.outside.length === 0, res.outside);
  ok(label + ': 잘린 칸 없음', res.clipped.length === 0, res.clipped);
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    fs.mkdirSync(outDir, { recursive: true });
    // Real school-report page — 5.0 / 4.0 / 3.0 / 2.0 / 1.0 / 데이터 없음 at 3 widths.
    for (const width of [1440, 390, 320]) {
      for (const sat of [5, 4, 1, 'none']) {
        const { page, errors } = await openReport(browser, width, sat, true);
        const block = page.locator('#reportOutcomes-2026');
        await block.scrollIntoViewIfNeeded();
        const state = await block.evaluate(el => {
          const rating = el.querySelector('[data-beagu-star-rating]');
          const img = rating ? rating.querySelector('[role="img"]') : null;
          return {
            hidden: el.hidden,
            rating: rating ? rating.getAttribute('data-beagu-star-rating') : null,
            aria: img ? img.getAttribute('aria-label') : null,
            paths: rating ? rating.querySelectorAll('svg path').length : 0,
            gold: rating ? rating.querySelectorAll('svg path[fill="#F8DF8A"]').length : 0,
            grad: rating ? rating.querySelectorAll('svg linearGradient').length : 0,
            score: rating ? rating.querySelector('.beagu-star-score')?.textContent.replace(/\s+/g, ' ').trim() : null,
            caption: rating ? rating.querySelector('.beagu-star-caption')?.textContent : null,
            text: el.innerText.replace(/\s+/g, ' ').trim(),
            starsCount: el.querySelectorAll('.beagu-star-rating').length,
          };
        });
        ok(`${width}/${sat}: outcomes 블록 표시`, state.hidden === false && state.text.includes('2026년 학교에 대한 종합평가'), state.text.slice(0, 120));
        ok(`${width}/${sat}: 항목 2개(학교 만족도·근무 지속 의향)`, state.text.includes('학교 만족도') && state.text.includes('근무 지속 의향'), state.text.slice(0, 200));
        if (sat !== 'none') ok(`${width}/${sat}: 높을수록 만족도가 높다는 안내 · 분야별 지수 반대 방향`, state.text.includes('점수가 높을수록 만족도가 높으며') && state.text.includes('높을수록 부담'), state.text.slice(-160));
        else ok(`${width}/none: 별점이 없으면 별점 설명도 없음`, !state.text.includes('점수가 높을수록 만족도가 높으며'), state.text.slice(-160));
        if (sat === 'none') {
          ok(`${width}/none: 별점 없음 · 자료 없음 표시`, state.rating === null && state.starsCount === 0 && state.text.includes('자료 없음'), state);
        } else {
          const val = Number(sat);
          ok(`${width}/${sat}: 별점 값 ${sat} · 접근성 라벨`, state.rating === String(val) && state.aria === `학교 만족도 별점 5점 만점에 ${val.toFixed(1)}점, ${LABEL[sat]}`, state);
          ok(`${width}/${sat}: SVG 별 5개 · 금색 ${sat}개 · 그라디언트 없음`, state.paths === 5 && state.gold === val && state.grad === 0, state);
          ok(`${width}/${sat}: 숫자 평점 "${sat}.0 / 5.0" · 응답 경향 캡션`, state.score === `${sat}.0/ 5.0` && state.caption === `응답 경향 · ${LABEL[sat]}`, state.score);
          ok(`${width}/${sat}: 응답 수·1건 공개 문구 없음`, !/\d+\s*건/.test(state.text) && !state.text.includes('1건'), state.text);
        }
        // 2025 Q17 비교표 칸 별점 (Q17 modeOption ② → 4.0)
        await page.evaluate(() => document.querySelector('#historyYears [data-year="2025"] .report-body')?.scrollIntoView({ block: 'start', behavior: 'instant' }));
        await page.waitForTimeout(350);
        const q17 = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#historyYears [data-year="2025"] .question-row')];
          const row = rows.find(r => r.querySelector('.question-label')?.textContent.includes('학교 만족도'));
          if (!row) return null;
          const cell = row.querySelector('.hq-cell.school');
          const rating = cell?.querySelector('[data-beagu-star-rating]');
          return { rating: rating?.getAttribute('data-beagu-star-rating'), aria: cell?.getAttribute('aria-label'), score: rating?.querySelector('b')?.textContent, text: cell?.innerText.trim() };
        });
        ok(`${width}/${sat}: 2025 Q17 우리학교 칸 별점 4.0`, q17 && q17.rating === '4' && q17.score === '4.0' && q17.aria === '우리학교 학교 만족도 별점 5점 만점에 4.0점', q17);
        await checkLayout(page, width, `${width}/${sat}`);
        ok(`${width}/${sat}: console/page error 0`, errors.length === 0, errors);
        if (outDir) {
          await block.scrollIntoViewIfNeeded();
          await page.waitForTimeout(250);
          const name = `report-${width}-${sat === 'none' ? 'none' : sat + '.0'}`;
          await block.screenshot({ path: path.join(outDir, name + '.png') });
          if (width === 1440 && sat === 4) await page.screenshot({ path: path.join(outDir, 'report-1440-context.png') });
          if (width === 390 && sat === 5) await page.screenshot({ path: path.join(outDir, 'report-390-context.png') });
          if (width === 320 && sat === 1) await page.screenshot({ path: path.join(outDir, 'report-320-context.png') });
        }
        await page.close();
      }
    }
    // Component states fixture: 5.0 / 3.5 / 1.0 / no data (the half-star state needs a 0.5-step value the live approved data cannot give yet).
    const starsJs = fs.readFileSync(path.join(root, 'js/beagu-school-stars-v1.js'), 'utf8');
    const starsCss = fs.readFileSync(path.join(root, 'styles/beagu-school-stars-v1.css'), 'utf8');
    for (const width of [1440, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : 800 }, deviceScaleFactor: width === 390 ? 2 : 1, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.setContent(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>body{margin:0;background:#f4f7fb;font-family:Pretendard,sans-serif;color:#172b4d}main{max-width:680px;margin:24px auto;padding:0 16px}section{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:15px 17px;margin:12px 0}.beagu-report-outcomes-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin:12px 0}.beagu-report-outcomes-grid>div{min-width:0;display:flex;flex-direction:column;gap:4px;padding:8px 0;border-top:1px solid #e2e8f0}.beagu-report-outcomes-grid span{font-size:13px;color:#234361}.beagu-outcomes h4{font-size:18px;margin:0 0 8px}</style><style>${starsCss}</style></head><body><main id="app"></main><script>${starsJs}</script><script>
const S=window.BeaguSchoolStars;const rows=[['5.0',{value:5,label:'매우 그렇다'}],['3.5',{value:3.5,label:null}],['1.0',{value:1,label:'전혀 그렇지 않다'}],['none',null]];
for(const [name,r] of rows){const el=document.createElement('section');el.className='beagu-outcomes';el.dataset.state=name;el.innerHTML='<h4>2026년 학교에 대한 종합평가</h4><div class="beagu-report-outcomes-grid"><div class="beagu-outcome-item beagu-outcome-satisfaction"><span>학교 만족도</span>'+(r?S.outcomeMarkup(r,{name:'학교 만족도'}):'<strong>자료 없음</strong>')+'</div><div class="beagu-outcome-item"><span>근무 지속 의향</span><strong>그렇다</strong></div></div><p class="beagu-analysis-note">Q49 독립 문항 · 공개 승인 대표 보기 · 응답 수·응답 비율·평균은 제공되지 않습니다.</p>'+(r?'<p class="beagu-analysis-note beagu-star-note">별점은 응답 경향(공개 승인 대표 보기)을 5점 척도로 옮긴 값이에요. 점수가 높을수록 만족도가 높으며, 2026 분야별 지수 8종(높을수록 부담)과는 방향이 반대입니다.</p>':'');document.getElementById('app').append(el);}
</script></body></html>`);
      const fx = await page.evaluate(() => [...document.querySelectorAll('section')].map(el => {
        const r = el.querySelector('[data-beagu-star-rating]');
        return { state: el.dataset.state, rating: r?.getAttribute('data-beagu-star-rating') ?? null, grad: r?.querySelectorAll('svg linearGradient').length ?? 0, offset: r?.querySelector('svg linearGradient stop')?.getAttribute('offset') ?? null, gold: r?.querySelectorAll('svg path[fill="#F8DF8A"]').length ?? 0, aria: r?.querySelector('[role="img"]')?.getAttribute('aria-label') ?? null, score: r?.querySelector('.beagu-star-score')?.textContent.replace(/\s+/g, ' ').trim() ?? null, text: el.innerText.replace(/\s+/g, ' ') };
      }));
      const f = Object.fromEntries(fx.map(x => [x.state, x]));
      ok(`${width}/fixture: 5.0 — 별 5개 금색 · 숫자 5.0 / 5.0`, f['5.0'].rating === '5' && f['5.0'].gold === 5 && f['5.0'].score === '5.0/ 5.0', f['5.0']);
      ok(`${width}/fixture: 3.5 — 별 3개 금색 + 반 채움 그라디언트(offset 0.5) · 숫자 3.5 / 5.0`, f['3.5'].rating === '3.5' && f['3.5'].gold === 3 && f['3.5'].grad === 1 && f['3.5'].offset === '0.5000' && f['3.5'].score === '3.5/ 5.0' && f['3.5'].aria === '학교 만족도 별점 5점 만점에 3.5점', f['3.5']);
      ok(`${width}/fixture: 1.0 — 별 1개 금색 · 숫자 1.0 / 5.0`, f['1.0'].rating === '1' && f['1.0'].gold === 1 && f['1.0'].score === '1.0/ 5.0', f['1.0']);
      ok(`${width}/fixture: 데이터 없음 — 별점 없음 · 자료 없음`, f.none.rating === null && f.none.text.includes('자료 없음') && !f.none.text.includes('별점은 응답 경향'), f.none.text.slice(0, 120));
      const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth }));
      ok(`${width}/fixture: 가로 넘침 0`, ov.sw <= ov.vw + 1, ov);
      ok(`${width}/fixture: console/page error 0`, errors.length === 0, errors);
      if (outDir) await page.screenshot({ path: path.join(outDir, `states-${width}.png`), fullPage: true });
      await page.close();
    }
    console.log('PASS school satisfaction stars — ' + total + ' browser assertions');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
