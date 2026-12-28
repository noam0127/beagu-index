'use strict';
/*
 * v2.02.31e 로컬 배치 28차 계약 검증 (2026-12-28, 브라우저·네트워크 없음)
 *  robots.txt 의 와일드카드 `Allow: /guide-*.html$` 를 sitemap.xml 순서의
 *  공개 가이드 9개 경로로 명시(OAI-SearchBot · Claude-SearchBot · * 세 블록 모두).
 *  - 기존 `Allow: /guide.html$` 은 그대로 유지
 *  - sitemap.xml 의 24개 URL 전부가 User-agent: * 에서 허용되는지
 *  - AI 학습 봇(GPTBot · ClaudeBot · Google-Extended)은 Disallow: / 그대로
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };

const robots = read('robots.txt');
const sitemap = read('sitemap.xml');
const GUIDES = ['guide-start', 'guide-school-card', 'guide-region-sort', 'guide-junior-teacher', 'guide-mbti', 'guide-levels', 'guide-honor', 'guide-invite', 'guide-game'];
const GUIDE_ALLOWS = GUIDES.map((g) => '/' + g + '.html$');
const blocks = robots.split(/\n(?=User-agent: )/).map((b) => ({
  ua: (b.match(/^User-agent: (.+)$/m) || [, ''])[1].trim(),
  allow: [...b.matchAll(/^Allow: (.+)$/gm)].map((x) => x[1].trim()),
  disallow: [...b.matchAll(/^Disallow: (.+)$/gm)].map((x) => x[1].trim()),
}));

// ── 1. 와일드카드 제거 · 9개 경로 명시 ─────────────────────────────────────────
{
  check('robots.txt: 와일드카드 /guide-*.html$ 제거', !robots.includes('/guide-*.html$') && !robots.includes('guide-*'));
  const sitemapGuides = [...sitemap.matchAll(/<loc>https:\/\/baeguindex\.com\/(guide-[^<]+\.html)<\/loc>/g)].map((x) => x[1]);
  check('sitemap.xml: guide-*.html 9개가 명시 순서와 같다', JSON.stringify(sitemapGuides) === JSON.stringify(GUIDES.map((g) => g + '.html')), sitemapGuides);
  for (const g of GUIDES) check('guide page exists: ' + g + '.html', fs.existsSync(path.join(root, g + '.html')));
  for (const ua of ['OAI-SearchBot', 'Claude-SearchBot', '*']) {
    const blk = blocks.find((b) => b.ua === ua);
    check('robots ' + ua + ': Disallow: / 유지', !!blk && blk.disallow.includes('/'));
    const i = blk ? blk.allow.indexOf('/guide.html$') : -1;
    check('robots ' + ua + ': /guide.html$ 뒤에 9개 경로가 sitemap 순서로 연속', i >= 0 && JSON.stringify(blk.allow.slice(i + 1, i + 10)) === JSON.stringify(GUIDE_ALLOWS), blk && blk.allow.slice(i, i + 10));
    check('robots ' + ua + ': 허용 목록에 다른 와일드카드 없음', !!blk && blk.allow.every((a) => !a.includes('*')));
  }
}

// ── 2. sitemap 24개 전부 허용 · 학습 봇 차단 유지 ───────────────────────────────
{
  const allowStar = blocks.find((b) => b.ua === '*').allow;
  const allowed = (p) => allowStar.some((a) => a.endsWith('$') ? new RegExp('^' + a.slice(0, -1).replace(/\./g, '\\.') + '$').test(p) : (a.endsWith('/') ? p.startsWith(a) : a === p));
  const locs = [...sitemap.matchAll(/<loc>https:\/\/baeguindex\.com(\/[^<]*)<\/loc>/g)].map((x) => x[1]);
  check('sitemap.xml 24개 URL 모두 User-agent: * 허용', locs.length === 24 && locs.every(allowed), locs.filter((p) => !allowed(p)));
  for (const bot of ['GPTBot', 'ClaudeBot', 'Google-Extended']) {
    const blk = blocks.find((b) => b.ua === bot);
    check('robots ' + bot + ': AI 학습 차단(Disallow: / · Allow 없음) 유지', !!blk && blk.disallow.includes('/') && blk.allow.length === 0);
  }
  check('robots.txt: Sitemap 줄 유지', robots.includes('Sitemap: https://baeguindex.com/sitemap.xml'));
}

console.log('PASS v202231e local batch 28 — robots.txt guide 9개 명시 (' + passed + ' checks)');
