'use strict';
/*
 * 2027-01-01 「체류 배구공」 → 「배구공」 라벨·안내 통일 계약 검증 (브라우저·네트워크 없음)
 *  석담님 2027-01-01 10:53 승인("네") — 회원증·포인트 원장 라벨과 레벨·스토어·안내 화면에 남은
 *  사용자 노출 문구 「체류 배구공」을 「배구공」으로 통일(내부 키 STAY_CATCH·DB·SQL·위젯 파일은 그대로).
 *  1) 회원증·포인트 위젯 원장 라벨: STAY_CATCH '배구공 잡기 (배구공만)'
 *  2) 포인트 위젯 힌트: 「게임·화면 배구공은 경험치 없이 배구공만 늘어요.」
 *  3) 스토어·레벨·회원증·챌린지·FAQ·가이드·약관·공개정책 HTML: 사용자 노출 「체류 배구공」 0건
 *  4) agents 공개 가이드 6종 동기화(build-public-agent-guides --check)
 *  5) 캐시 키: 회원증 JS·포인트 위젯 JS 20270101-label1 + 헬퍼 역매핑
 *  제외(손대지 않음): js/beagu-bolly-widget-v1.js(별도 브랜치) · js/school-qa-core.mjs(볼리) · 내부 코드/DB
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 300) : '')); passed += 1; };
const KEY = '20270103-kakao1'; // 2027-01-03 「카톡 나에게 저장」 버튼에서 label1 → 20270103-kakao1
const OLD = '체류 배구공';

// ── 1. 원장 라벨 (회원증 JS · 포인트 위젯 JS) ────────────────────────────────
{
  const mc = read('js/beagu-member-card-v1.js');
  const pw = read('js/beagu-points-widget-v1.js');
  check('회원증 JS STAY_CATCH 라벨 「배구공 잡기 (배구공만)」', mc.includes("STAY_CATCH: '배구공 잡기 (배구공만)',") && !mc.includes(OLD));
  check('포인트 위젯 JS STAY_CATCH 라벨 「배구공 잡기 (배구공만)」', pw.includes("STAY_CATCH: '배구공 잡기 (배구공만)',") && !pw.includes(OLD));
  check('포인트 위젯 JS 내 키 STAY_CATCH 유지(이름 변경 없음)', mc.includes('STAY_CATCH:') && pw.includes('STAY_CATCH:'));
  check('포인트 위젯 힌트 2곳 「게임·화면 배구공은 경험치 없이 배구공만 늘어요.」', pw.split('게임·화면 배구공은 경험치 없이 배구공만 늘어요.').length === 3);
}

// ── 2. 사용자 노출 HTML — 「체류 배구공」 0건 + 새 문구 ──────────────────────
{
  const pages = ['store.html', 'levels.html', 'member-card.html', 'challenge.html', 'faq.html', 'guide-levels.html', 'release-policy.html', 'terms.html'];
  for (const p of pages) check(p + ' 사용자 노출 「체류 배구공」 0건', !read(p).includes(OLD));
  check('store.html 스토어 버튼 「🏐 배구공」 + 조건 문구 유지', read('store.html').includes('<strong>🏐 배구공</strong><span>체류 90초 누적 뒤 5분마다 +1개</span>'));
  check('levels.html 규칙 제목 「배구공 · +1 🏐 (경험치 없음)」', read('levels.html').includes('<strong>배구공 · +1 🏐 (경험치 없음)</strong>'));
  for (const p of ['levels.html', 'member-card.html', 'challenge.html', 'faq.html', 'guide-levels.html', 'release-policy.html', 'terms.html']) {
    check(p + ' 「게임·화면 배구공」 문구', read(p).includes('게임·화면 배구공'));
  }
  const mc = read('member-card.html');
  check('member-card.html 라벨 통일 문구(게임(1,000점당 1개)·화면 배구공)', mc.includes('게임(1,000점당 1개)·화면 배구공은 배구공만 적립돼요.'));
}

// ── 3. agents 공개 가이드 6종 동기화 ────────────────────────────────────────
{
  for (const f of ['agents/faq.json', 'agents/faq.md', 'agents/levels.json', 'agents/levels.md', 'agents/release-policy.json', 'agents/release-policy.md']) {
    check(f + ' 「체류 배구공」 0건', !read(f).includes(OLD));
  }
  check('agents/faq.json 「게임·화면 배구공으로는」', JSON.parse(read('agents/faq.json')).content.includes('게임·화면 배구공으로는 경험치가 오르지 않아요'));
  check('agents/levels.json 「배구공 · +1 🏐 (경험치 없음)」', JSON.parse(read('agents/levels.json')).content.includes('배구공 · +1 🏐 (경험치 없음)'));
  check('agents/levels.md 「게임·화면 배구공」', read('agents/levels.md').includes('게임·화면 배구공'));
  check('agents/release-policy.json · md 「게임·화면 배구공으로는」', JSON.parse(read('agents/release-policy.json')).content.includes('게임·화면 배구공으로는 경험치(EXP)가 오르지 않아요') && read('agents/release-policy.md').includes('게임·화면 배구공으로는 경험치(EXP)가 오르지 않아요'));
  let inSync = true;
  try { execFileSync(process.execPath, ['scripts/build-public-agent-guides.mjs', '--check'], { cwd: root, stdio: 'pipe' }); } catch (e) { inSync = false; }
  check('agents 6종 HTML 원문과 동기화(--check)', inSync);
}

// ── 4. 캐시 키: 바뀐 JS 2개만 20270101-label1 · 옛 키 잔존 0 ─────────────────
{
  const mcHtml = read('member-card.html');
  const lvHtml = read('levels.html');
  const mcKey = 'js/beagu-member-card-v1.js?v=' + KEY;
  // 2027-01-02: 포인트 위젯 초대 힌트(Lv.0부터 발급) 수정으로 위젯 키가 20270102-invitehint1로 올라갔다.
  const pwKey = 'js/beagu-points-widget-v1.js?v=20270102-invitehint1';
  check('member-card.html 회원증 JS 키 ' + KEY + ' 정확히 1번', mcHtml.includes(mcKey + '"') && mcHtml.split(mcKey).length === 2);
  check('member-card.html 옛 회원증 JS 키(label1·20261230-v202238p) 잔존 0', !mcHtml.includes('js/beagu-member-card-v1.js?v=20270101-label1') && !mcHtml.includes('js/beagu-member-card-v1.js?v=20261230-v202238p'));
  check('levels.html 포인트 위젯 키 20270102-invitehint1 정확히 1번', lvHtml.includes(pwKey + '"') && lvHtml.split(pwKey).length === 2);
  check('levels.html 옛 포인트 위젯 키(label1·polish1·v202238p) 잔존 0', !lvHtml.includes('js/beagu-points-widget-v1.js?v=20270101-label1') && !lvHtml.includes('js/beagu-points-widget-v1.js?v=20270101-polish1') && !lvHtml.includes('js/beagu-points-widget-v1.js?v=20261230-v202238p'));
  const helper = read('tests/helpers/member-stage2-contract.cjs');
  check('헬퍼: label1 → 이전 키 역매핑(회원증·포인트 위젯)', helper.includes('js/beagu-member-card-v1.js?v=20270101-label1"') && helper.includes('js/beagu-points-widget-v1.js?v=20270101-label1"') && helper.includes('js/beagu-points-widget-v1.js?v=20270101-polish1"'));
  check('다른 파일 키 변경 없음(위젯·레벨 상태·참여 인증 키 유지)', mcHtml.includes('js/beagu-participation-auth-v2.js?v=20261230-v202238p') && lvHtml.includes('js/beagu-level-state-v1.js?v=20261230-v202238p'));
}

// ── 5. 제외 파일·내부 키 불변 ───────────────────────────────────────────────
{
  check('제외: 위젯 JS·볼리 코어·dwell 모듈은 이번 변경에서 손대지 않음(옛 문구 잔존 확인)', read('js/beagu-bolly-widget-v1.js').includes(OLD) && read('js/school-qa-core.mjs').includes(OLD));
  check('DB 코드 STAY_CATCH 불변(서버 정책·SQL 변경 없음)', read('sql/20261230063000_survey_6stages_split_v1.sql').includes('STAY_CATCH'));
}

console.log('PASS v20270101 dwell-label (' + passed + ' checks)');
