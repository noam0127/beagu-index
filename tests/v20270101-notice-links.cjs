'use strict';
/*
 * 2027-01-01 로컬 후보 — 공지 메뉴 링크 토큰 3종 계약 검증 (브라우저·네트워크 없음)
 *  - beagu:search  → search.html      ([학교 검색하기 →])
 *  - beagu:compare → statistics.html  ([지역·학교비교 열기 →])
 *  - beagu:schools → home.html        ([대상 학교 찾기 →] · 둘러보기 주제피드)
 * 기존 토큰 beagu:member-finder · beagu:participate 동작은 그대로다.
 * 렌더러는 NOTICE_LINK 정규식(beagu:[a-z-]+)만 버튼으로 바꾸며 상대 경로·외부 URL은 링크로 만들지 않는다.
 * 공지 스크립트 캐시 키는 41쪽 모두 20270101-v202244n 로 올렸고 옛 키(20261231-v202242n)는 남기지 않았다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { assert.ok(cond, name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); passed += 1; };

const SCRIPT = 'js/beagu-home-notice-public-v1.js';
const KEY = '20270101-v202244n';
const OLD = '20261231-v202242n';
const renderer = read(SCRIPT);
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html')).sort();
const withKey = htmlFiles.filter((f) => read(f).includes(SCRIPT + '?v=' + KEY + '"'));
const withOld = htmlFiles.filter((f) => read(f).includes(SCRIPT + '?v=' + OLD + '"'));
const recoveryFiles = ['publications/human/guide-sources/culture-reports.html', 'publications/human/guide-sources/faq.html'];
const withRecovery = recoveryFiles.filter((f) => fs.existsSync(path.join(root, f)) && read(f).includes(SCRIPT + '?v=2026-notice-recovery"'));

// ── 1. 렌더러 동작 ────────────────────────────────────────────────────────────
let branches = [];
{
  check('렌더러: beagu:search → search.html', renderer.includes('else if(act==="beagu:search")location.href="search.html";'));
  check('렌더러: beagu:compare → statistics.html', renderer.includes('else if(act==="beagu:compare")location.href="statistics.html";'));
  check('렌더러: beagu:schools → home.html', renderer.includes('else if(act==="beagu:schools")location.href="home.html";'));
  check('렌더러: 기존 member-finder·participate 유지', renderer.includes('if(act==="beagu:member-finder")openMemberFinder();') && renderer.includes('else if(act==="beagu:participate")location.href="participate.html";'));
  check('렌더러: 새 토큰 주석', renderer.includes('[학교 검색하기 →](beagu:search)') && renderer.includes('[지역·학교비교 열기 →](beagu:compare)') && renderer.includes('[대상 학교 찾기 →](beagu:schools)'));
  check('렌더러: NOTICE_LINK 는 beagu: 토큰만 허용(상대경로·외부 URL 링크화 없음)', renderer.includes('const NOTICE_LINK=/\\[([^\\[\\]\\n]{1,60})\\]\\((beagu:[a-z-]+)\\)/g;') && !/NOTICE_LINK\/[^\n]*https?:/.test(renderer));
  check('렌더러: 안전 렌더 유지(HTML 주입 없음 · button + textContent)', renderer.includes('document.createElement("button")') && renderer.includes('b.textContent=m[1]') && !renderer.includes('innerHTML'));
  check('렌더러: 목적지는 모두 코드 안 고정 문자열(토큰 값이 URL 로 쓰이지 않음)', renderer.includes('location.href="search.html"') && renderer.includes('location.href="statistics.html"') && renderer.includes('location.href="home.html"') && !renderer.includes('location.href=act') && !renderer.includes('location.href=m['));
  // 정의된 동작 5개 외의 beagu: 토큰은 클릭해도 이동하지 않는다(else if 사슬).
  branches = [...renderer.matchAll(/act===\"(beagu:[a-z-]+)\"/g)].map((m) => m[1]);
  check('렌더러: 처리하는 스킴은 member-finder·participate·search·compare·schools 5개', JSON.stringify([...new Set(branches)].sort()) === JSON.stringify(['beagu:compare', 'beagu:member-finder', 'beagu:participate', 'beagu:schools', 'beagu:search']), branches);
}

// ── 2. 6건 승인 문안과 토큰 매핑 ──────────────────────────────────────────────
{
  const NOTICE_LINK = /\[([^\[\]\n]{1,60})\]\((beagu:[a-z-]+)\)/g;
  const EXPECT = [
    ['설문 참여하기 →', 'beagu:participate'],
    ['회원번호 찾기 →', 'beagu:member-finder'],
    ['새로 발급받기 →', 'beagu:member-finder'],
    ['학교 검색하기 →', 'beagu:search'],
    ['지역·학교비교 열기 →', 'beagu:compare'],
    ['대상 학교 찾기 →', 'beagu:schools'],
  ];
  const sample = EXPECT.map(([label, act], i) => (i + 1) + '. 문장 [' + label + '](' + act + ')').join('\n\n');
  const got = [...sample.matchAll(NOTICE_LINK)].map((m) => [m[1], m[2]]);
  check('승인 6건 라벨·스킴이 정규식으로 그대로 추출', JSON.stringify(got) === JSON.stringify(EXPECT), got);
  check('라벨 길이 모두 60자 이하', EXPECT.every(([l]) => [...l].length <= 60));
  check('모든 스킴이 렌더러가 처리하는 5개 안에 있음', EXPECT.every(([, a]) => branches.includes(a)));
}

// ── 3. 대상 페이지 실재·제목 ──────────────────────────────────────────────────
{
  check('search.html 제목: 지역검색', read('search.html').includes('<title>지역검색 | 배구지수</title>'));
  check('statistics.html 제목: 학교 비교', read('statistics.html').includes('<title>학교 비교 | 배구지수</title>'));
  check('participate.html 존재', fs.existsSync(path.join(root, 'participate.html')));
  check('home.html 은 둘러보기(주제피드) · 공지 푸터 없음', read('home.html').includes('둘러보기') && !read('home.html').includes('id="beaguHomeNoticeBody"'));
  // 6번 「대상 학교 찾기」 도착지: home.html 이 불러오는 주제 행 스크립트에 연구학교·교육실습학교 승진가산점 주제가 있다.
  const home = read('home.html');
  check('home.html 이 주제 행 스크립트(beagu-home-topic-rows-v1.js)를 불러온다', /js\/beagu-home-topic-rows-v1\.js\?v=/.test(home));
  const rows = read('js/beagu-home-topic-rows-v1.js');
  check('주제 행: 연구학교·교육실습학교 승진가산점(school-promotion-extended·research·practicum)', rows.includes("id:'school-promotion-extended'") && rows.includes("id:'school-promotion-research'") && rows.includes("id:'school-promotion-practicum'"));
  check('search.html 공개 화면 제목·검색 입력 존재', read('search.html').includes('id="searchInput"') && read('search.html').includes('id="results"'));
  check('statistics.html 에 지역·교육지원청 비교 탭 존재', read('statistics.html').includes('지역 · 교육지원청 비교'));
}

// ── 4. 캐시 키 (41쪽) ─────────────────────────────────────────────────────────
{
  check('41쪽 모두 ' + KEY + ' 로 공지 스크립트 로드', withKey.length === 41, withKey.length);
  check('옛 키 ' + OLD + ' 남지 않음', withOld.length === 0, withOld);
  check('?v=2026-notice-recovery 2쪽은 그대로', withRecovery.length === 2, withRecovery);
  check('index.html·statistics.html·search.html·school-report.html 새 키', ['index.html', 'statistics.html', 'search.html', 'school-report.html'].every((f) => read(f).includes(SCRIPT + '?v=' + KEY + '"')));
}

// ── 5. 작업공간 준비 SQL(있을 때만) ──────────────────────────────────────────
{
  const w = '/workspace/work';
  const apply = path.join(w, 'notice-rev43-apply.sql');
  const roll = path.join(w, 'notice-rev43-rollback.sql');
  const apply44 = path.join(w, 'notice-rev44-after-deploy.sql');
  const roll44 = path.join(w, 'notice-rev44-rollback.sql');
  const backup = path.join(w, 'backups/notice-rev42-backup.json');
  if ([apply, roll, apply44, roll44, backup].every((f) => fs.existsSync(f))) {
    const a43 = fs.readFileSync(apply, 'utf8'), r43 = fs.readFileSync(roll, 'utf8'), a44 = fs.readFileSync(apply44, 'utf8'), r44 = fs.readFileSync(roll44, 'utf8');
    const b = JSON.parse(fs.readFileSync(backup, 'utf8'));
    check('백업: rev 42 · 837자', Array.isArray(b) && b.length === 1 && b[0].revision === 42 && [...b[0].body].length === 837);
    check('rev 43 SQL: audience=all · revision 42 → 43 조건절 · published=true', a43.includes("where audience = 'all' and revision = 42") && a43.includes('revision = 43') && a43.includes('published = true') && a43.includes('updated_at = now()'));
    const bodyOf = (sql, tag) => { const parts = sql.split('$' + tag + '$'); return parts.length >= 3 ? parts[1] : ''; };
    const body43 = bodyOf(a43, 'n43'), body44 = bodyOf(a44, 'n44'), body43r = bodyOf(r44, 'n43');
    check('rev 43 본문(387자): 링크 토큰은 participate 1 · member-finder 2 뿐', [...body43].length === 387 && (body43.match(/\(beagu:participate\)/g) || []).length === 1 && (body43.match(/\(beagu:member-finder\)/g) || []).length === 2 && !/beagu:(search|compare|schools)/.test(body43) && !/\]\([^)]*html\)/.test(body43));
    check('rev 43 본문: 6항목 · 4·5·6번에는 링크 대괄호 없음', body43.split('\n\n').length === 6 && [3, 4, 5].every((k) => !body43.split('\n\n')[k].includes('[') && !body43.split('\n\n')[k].includes('→')));
    check('rev 43 되돌리기 SQL: rev 42 원문 복원 · 조건 revision = 43', r43.includes(b[0].body) && r43.includes('revision = 42') && r43.includes('and revision = 43'));
    check('rev 44 SQL: 조건 revision = 43 → 44 · 4·5·6번 토큰 3종 포함', a44.includes("where audience = 'all' and revision = 43") && a44.includes('revision = 44') && body44.includes('[학교 검색하기 →](beagu:search)') && body44.includes('[지역·학교비교 열기 →](beagu:compare)') && body44.includes('[대상 학교 찾기 →](beagu:schools)'));
    check('rev 44 본문(471자): 링크 토큰 6개(participate 1 · member-finder 2 · search/compare/schools 각 1)', [...body44].length === 471 && [...(body44.matchAll(/\[([^\[\]\n]{1,60})\]\((beagu:[a-z-]+)\)/g))].length === 6 && (body44.match(/\(beagu:compare\)/g) || []).length === 1 && (body44.match(/\(beagu:schools\)/g) || []).length === 1 && (body44.match(/\(beagu:search\)/g) || []).length === 1);
    check('rev 44: 1~3번은 rev 43 과 글자 그대로 · 4·5·6번만 링크 문구 추가', body43.split('\n\n').slice(0, 3).every((x, k) => body44.split('\n\n')[k] === x) && body44.split('\n\n').slice(3).every((x, k) => x.startsWith(body43.split('\n\n')[k + 3] + ' [')));
    check('rev 44 되돌리기 SQL: rev 43 본문 복원 · 조건 revision = 44', r44.includes('revision = 43') && r44.includes('and revision = 44') && [...body43r].length === 387 && !/beagu:(search|compare|schools)/.test(body43r));
  } else {
    console.log('SKIP: 작업공간 SQL/백업 파일 없음(저장소 단독 검증)');
  }
}

console.log('PASS 2027-01-01 notice links — beagu:search·compare·schools (' + passed + ' checks)');
