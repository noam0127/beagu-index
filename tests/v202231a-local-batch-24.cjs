'use strict';
/*
 * v2.02.31a 로컬 배치 24차 계약 검증 (브라우저·네트워크 없음)
 *  자정 통합 배포 v2.02.31(fa0707f0, Lv.3 실웹 오픈) 직후 남은 웹 로컬 미비 4건 + 위젯 HUD Lv.3 오픈
 *  1) 회원증 Lv.3 옛 문구 현행화 — 레벨 축 Lv.0~Lv.3 눈금 4개 · 진행 막대 400 EXP 기준 ·
 *     최고 레벨(Lv.3) 안내 · 혜택 카드 data-tier=3 · 용어 안내 400=Lv.3
 *  2) 스토어 LEVEL3_REQUIRED 잠금 안내 + 카탈로그 card_neon_smash 프리뷰 Lv.3
 *  3) REASON_LABELS.SUBJECTIVE_COMMENT (회원증 · 포인트 위젯)
 *  4) 위젯 JS 번역투 개선 8건(W1~W8) + 받침에 따른 이에요/예요 + HUD_LV3_OPEN=true
 *  5) 캐시 키 20261228-v202233b (위젯 45쪽 · 회원증 CSS/JS · 스토어 CSS/JS · 카탈로그 · 포인트 위젯)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));

const member = stripComments(read('member-card.html'));
const memberRaw = read('member-card.html');
const mcJs = read('js/beagu-member-card-v1.js');
const mcCss = read('styles/beagu-member-card-v1.css');
const storeHtml = stripComments(read('store.html'));
const storeJs = read('js/beagu-store-v1.js');
const storeCss = read('styles/beagu-store-v1.css');
const catalogJs = read('js/beagu-store-catalog-v1.js');
const pointsJs = read('js/beagu-points-widget-v1.js');
const levelsHtml = read('levels.html');
const widget = read('js/beagu-bolly-widget-v1.js');
const helper = read('tests/helpers/member-stage2-contract.cjs');

function extractFunction(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) return '';
  const brace = src.indexOf('{', start);
  let depth = 0;
  for (let j = brace; j < src.length; j++) {
    if (src[j] === '{') depth += 1;
    else if (src[j] === '}') { depth -= 1; if (depth === 0) return src.slice(start, j + 1); }
  }
  return '';
}

// ── 1. 회원증 Lv.3 옛 문구 현행화 ──────────────────────────────────────────────
{
  check('회원증: 「Lv.3(400 EXP)은 준비 중」 문구 삭제', !member.includes('준비 중') && !mcJs.includes('준비 중'));
  check('회원증: 레벨 축 Lv.0~Lv.3 4눈금 + Lv.3 혜택(네온 스매시·역대 주관식 정보) — 댓글 기능 삭제',
    member.includes('aria-label="레벨 축 (Lv.0에서 Lv.3까지)"') &&
    ['0', '1', '2', '3'].every((n) => member.includes('<li class="beagu-mc-axis-stop" data-level="' + n + '">')) &&
    member.includes('<span class="beagu-mc-axis-lv">Lv.3</span>') &&
    member.includes('네온 회원증 디자인(네온 스매시)') &&
    member.includes('역대 주관식 정보') && !member.includes('댓글'));
  check('회원증: Lv.2 설명에서 「최고 단계」 제거', !member.includes('최고 단계, Lv.3') && member.includes('설문 2~6스테이지 또는 동료 초대 1명(+100 EXP) · 경험치 200 EXP (적립코드로도 200까지)'));
  check('회원증: 기본 힌트에 400 EXP면 Lv.3', member.includes('100 EXP면 Lv.1, 200 EXP면 Lv.2, 400 EXP면 Lv.3입니다.'));
  check('회원증: 진행 막대 400 EXP 기준 · 눈금 4개(0/100/200/400)', member.includes('aria-valuemax="400"') &&
    member.includes('<span>0 EXP · Lv.0</span><span>100 EXP · Lv.1</span><span>200 EXP · Lv.2</span><span>400 EXP · Lv.3</span>'));
  check('회원증 JS: 진행률 400 기준 · aria-valuemax 400 · aria-valuetext Lv.3 기준',
    mcJs.includes('Math.round((earned / 400) * 100)') &&
    mcJs.includes("progressEl.setAttribute('aria-valuemax', '400');") &&
    mcJs.includes("' (Lv.3 기준 400 EXP 중 ' + pct + '%)'"));
  check('회원증 JS: 레벨 0..3 클램프 · 다음 기준 100/200/400 · 최고 레벨 Lv.3 문구',
    mcJs.includes('Math.max(0, Math.min(3, Number(level) || 0))') &&
    mcJs.includes('lv === 0 ? 100 : lv === 1 ? 200 : 400') &&
    mcJs.includes("'최고 레벨(Lv.3)이에요 · 네온 회원증 디자인과 역대 주관식 정보가 열려 있어요.'"));
  // v2.02.33c(배치 34차 #119): Lv.3 명칭을 「내게 맞는 배구지수」로 통일.
  check('회원증: 혜택 카드 Lv.3(data-tier=3) + 안내문 400이면 Lv.3', member.includes('<article class="beagu-mc-benefit" data-tier="3">') &&
    member.includes('<h3>Lv.3 · 내게 맞는 배구지수</h3>') && member.includes('400이면 Lv.3이 열립니다.'));
  check('회원증 CSS: 혜택 2열 그리드 · tier 3 색 · 눈금 라벨 비율 위치(25%/50%)',
    mcCss.includes('.beagu-mc-benefits-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }') &&
    mcCss.includes('.beagu-mc-benefit[data-tier="3"] { background: #f5f1ff; border-color: #c9b8f0; }') &&
    mcCss.includes('.beagu-mc-track-labels span:nth-child(2) { left: 25%; }') &&
    mcCss.includes('.beagu-mc-track-labels span:nth-child(3) { left: 50%; }'));
  check('회원증: 용어 안내 100=Lv.1, 200=Lv.2, 400=Lv.3 + 경험치 적립 경로(댓글 삭제)',
    member.includes('경험치 100=Lv.1, 200=Lv.2, 400=Lv.3이고') && member.includes('설문 1~6단계·적립코드·동료 초대에서만 쌓이고') && !member.includes('댓글'));
}

// ── 2. 스토어 LEVEL3_REQUIRED + 카탈로그 프리뷰 Lv.3 ────────────────────────────
{
  check('카탈로그: card_neon_smash preview Lv.3 (Lv.2 아님)', /id: 'card_neon_smash'[\s\S]*?preview: \{ level: 'Lv\.3', balls: '210개' \}/.test(catalogJs) &&
    !/id: 'card_neon_smash'[\s\S]{0,400}preview: \{ level: 'Lv\.2'/.test(catalogJs));
  check('스토어 JS: NEON_ITEM_ID·NEON_MIN_LEVEL 3·neonLocked·LEVEL3_REQUIRED 잠금 안내 문구',
    storeJs.includes("const NEON_ITEM_ID = 'card_neon_smash';") &&
    storeJs.includes('const NEON_MIN_LEVEL = 3;') &&
    storeJs.includes('function neonLocked()') &&
    storeJs.includes('function level3RequiredMessage(name, action, level)') &&
    storeJs.includes("'」는 Lv.3(경험치 400 EXP)부터 ' + action + ' 수 있어요. 지금은 Lv.' + lv + '이에요.'"));
  check('스토어 JS: 구매·적용 모두 LEVEL3_REQUIRED 처리 + 사전 잠금 안내',
    (storeJs.match(/error === 'LEVEL3_REQUIRED'/g) || []).length === 2 &&
    storeJs.includes("level3RequiredMessage(design.name, '구매할', res.data.level)") &&
    storeJs.includes("level3RequiredMessage(neon ? neon.name : '네온 스매시', '적용할', res.data.level)") &&
    storeJs.includes("level3RequiredMessage(design.name, '구매할'), true)") &&
    storeJs.includes("level3RequiredMessage(neon ? neon.name : '네온 스매시', '적용할'), true)"));
  check('스토어 JS: 디자인 카드·인벤토리에 Lv.3 필요 잠금 배지', (storeJs.match(/beagu-store-badge locked', 'Lv\.3 필요'/g) || []).length === 2);
  // v2.02.45(2027-01-01): 네온 스매시 Lv.3 안내는 카드 ⓘ 요약 설명 템플릿으로 옮겼다.
  check('스토어 HTML: 네온 스매시 Lv.3 잠금 안내 — 카드 ⓘ 요약 설명 템플릿(#storeDesignNeonHint)',
    storeHtml.includes('<template id="storeDesignNeonHint">') && storeHtml.includes('Lv.3(경험치 400 EXP)부터 구매·적용할 수 있어요.') &&
    storeHtml.includes('<template id="storeDesignHint">'));
  check('스토어 CSS: 잠금 배지 스타일', storeCss.includes('.beagu-store-badge.locked { background: #fff4e6; color: #9a5b00; border-color: #f1d3a6; }'));
  {
    const fnSrc = extractFunction(storeJs, 'level3RequiredMessage');
    check('VM: level3RequiredMessage 문장(구매·적용·응답 level 우선)', fnSrc.length > 0 && (() => {
      const state = { summary: { level: 2 } };
      const run = new Function('state', 'return function level3RequiredMessage(name, action, level) {' +
        fnSrc.slice(fnSrc.indexOf('{') + 1, -1) + '};')(state);
      const buy = run('네온 스매시', '구매할');
      const equip = run('네온 스매시', '적용할', 1);
      return buy === '「네온 스매시」는 Lv.3(경험치 400 EXP)부터 구매할 수 있어요. 지금은 Lv.2이에요.'
        && equip === '「네온 스매시」는 Lv.3(경험치 400 EXP)부터 적용할 수 있어요. 지금은 Lv.1이에요.';
    })());
  }
}

// ── 3. REASON_LABELS.SUBJECTIVE_COMMENT 제거 (v2.02.37c 로컬 배치 40차 · Lv.3 댓글 삭제) ─────────
{
  check('회원증 REASON_LABELS: SUBJECTIVE_COMMENT 라벨 삭제', !mcJs.includes('SUBJECTIVE_COMMENT') && !mcJs.includes('역대 주관식 정보 댓글 보상'));
  check('포인트 위젯 REASON_LABELS: SUBJECTIVE_COMMENT 라벨 삭제', !pointsJs.includes('SUBJECTIVE_COMMENT') && !pointsJs.includes('역대 주관식 정보 댓글 보상'));
  check('두 파일 모두 댓글 보상 라벨 0건', (mcJs.match(/SUBJECTIVE_COMMENT/g) || []).length === 0 && (pointsJs.match(/SUBJECTIVE_COMMENT/g) || []).length === 0);
}

// ── 4. 위젯 JS 번역투 8건 + 받침 이에요/예요 + HUD_LV3_OPEN ─────────────────────
{
  const w = widget;
  check('W1 새해 첫날 띄어쓰기', w.includes("'새해 첫날이에요. 올 한 해 부담 갖지 마세요.'") && !w.includes('새해첫날이에요'));
  check('W2 선생님 곁에서 돕는 비서, 볼리예요!', w.includes("() => '선생님 곁에서 돕는 비서, 볼리예요!',") && !w.includes('선생님의 비서 볼리예요'));
  check('W3 챌린지 문장', w.includes("() => '메뉴에서 챌린지를 열면 동료를 초대하고 미션을 할 수 있어요!',") && !w.includes('메뉴의 챌린지에서는'));
  check('W4 배구공 잡아 모아 보세요', w.includes("() => '가끔 페이지를 떠도는 배구공을 잡아 모아 보세요!',") && !w.includes('페이지에서 돌아다니는 배구공'));
  check('W5 스토어에서 산 아이템은 인벤토리에서', w.includes("() => '스토어에서 산 아이템은 인벤토리에서 볼 수 있어요 🎒',") && !w.includes('인벤토리에서 스토어에서 구입한'));
  check('W5 HUD 인벤토리 링크 aria-label 정리', w.includes('aria-label="스토어에서 산 아이템을 보는 인벤토리로 이동"'));
  check('W6 스토어에서 전자책도 곧 만나요', w.includes("() => '스토어에서 전자책도 곧 만나요 📚',") && !w.includes('나중에는 스토어에서 전자책도'));
  check('W7 회원번호 확인 문장 해요체', w.includes("'예요. 이 번호로 로그인하고 회원증도 확인하니 꼭 적어 두세요. ' + MEMBER_NUMBER_REMINDER;") && !w.includes('이 번호로 로그인·회원증 확인이 가능하니'));
  check('W8 받침 도우미 copulaEoyo + dailyGreeting 적용', w.includes('function copulaEoyo(word)') &&
    w.includes("return hasBatchim ? '이에요' : '예요';") && w.includes("const bits = [head + copulaEoyo(head) + '.'];") &&
    !w.includes("const bits = [head + '이에요.'];"));
  check('W8 스몰토크의 공휴일·다음 절기에도 copulaEoyo 적용', w.includes("'오늘은 ' + c.holiday + copulaEoyo(c.holiday) + '. 푹 쉬세요.'") &&
    w.includes("'다음 절기는 ' + c.nextTerm + copulaEoyo(c.nextTerm) + '. 계절이 또 한 걸음 옮겨 가요.'"));
  {
    const fnSrc = extractFunction(w, 'copulaEoyo');
    check('VM: copulaEoyo — 설 연휴예요 · 추석 연휴예요 · 신정이에요 · 지방선거예요 · 화요일이에요', fnSrc.length > 0 && (() => {
      const run = new Function('return function copulaEoyo(word) {' + fnSrc.slice(fnSrc.indexOf('{') + 1, -1) + '};')();
      return run('설 연휴') === '예요' && run('추석 연휴') === '예요' && run('신정') === '이에요'
        && run('지방선거') === '예요' && run('화요일') === '이에요' && run('토요일 주말') === '이에요'
        && run('설날') === '이에요' && run('어린이날') === '이에요' && run('성탄절') === '이에요';
    })());
  }
  check('위젯 HUD Lv.3 오픈: HUD_LV3_OPEN=true · 「Lv.3 준비 중」 문구 없음',
    w.includes('const HUD_LV3_OPEN = true;') && !w.includes('Lv.3 준비 중'));
  {
    const fnSrc = extractFunction(w, 'hudExpBar');
    const fmt = (n) => Number(n).toLocaleString('ko-KR');
    const bar = new Function('fmtNum', 'HUD_EXP_TIERS', 'HUD_LV3_OPEN', fnSrc + '; return hudExpBar;')(fmt, [0, 100, 200, 400, 1000], true);
    const lv3 = bar(450, 3);
    const lv2 = bar(320, 2);
    check('VM: hudExpBar Lv.3 450 → 50 / 600 EXP (8%) · Lv.2 320 → 120 / 200 EXP (60%)',
      lv3.level === 3 && lv3.start === 400 && lv3.span === 600 && lv3.shown === 50 && lv3.pct === 8 && lv3.text === '50 / 600 EXP' && lv3.note === ''
      && lv2.level === 2 && lv2.shown === 120 && lv2.pct === 60 && lv2.text === '120 / 200 EXP');
  }
}

// ── 5. 캐시 키 (v2.02.37c 배치 40차 현행) ──────────────────────────────────────
{
  const KEY = '20261230-v202238p'; // v2.02.37c(배치 40차): 위젯·회원증 JS·스토어 JS·포인트 위젯 키를 올림
  const MCC = '20261230-v202238p'; // 회원증 CSS는 이번 배치에서 변경 없음
  const SKEY = '20270101-storecopy1'; // v2.02.45 스토어 CSS·JS(요약 설명 팝오버)
  const CAT = '20261228-v202233b'; // 카탈로그 유지
  const widgetPages = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + KEY));
  const widgetOld = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261227-v202230d'));
  check('위젯 스크립트 키 ' + KEY + ' 45쪽 · 옛 키 잔존 0', widgetPages.length === 45 && widgetOld.length === 0, { n: widgetPages.length, old: widgetOld.length });
  check('위젯 내 CSS 키 20261230-v202238p(배치 44차)', widget.includes('/styles/beagu-bolly-widget-v1.css?v=20261230-v202238p'));
  check('member-card.html: 회원증 CSS·JS·카탈로그·위젯 키',
    memberRaw.includes('styles/beagu-member-card-v1.css?v=' + MCC) && memberRaw.includes('js/beagu-member-card-v1.js?v=' + KEY) &&
    memberRaw.includes('js/beagu-store-catalog-v1.js?v=' + CAT) && memberRaw.includes('js/beagu-bolly-widget-v1.js?v=' + KEY));
  check('store.html: 회원증 CSS·스토어 CSS·JS·카탈로그·위젯 키',
    storeHtml.includes('styles/beagu-member-card-v1.css?v=' + MCC) && storeHtml.includes('styles/beagu-store-v1.css?v=' + SKEY) &&
    storeHtml.includes('js/beagu-store-v1.js?v=' + SKEY) && storeHtml.includes('js/beagu-store-catalog-v1.js?v=' + CAT) &&
    storeHtml.includes('js/beagu-bolly-widget-v1.js?v=' + KEY));
  check('levels.html: 포인트 위젯 키 ' + KEY, levelsHtml.includes('js/beagu-points-widget-v1.js?v=' + KEY));
  check('helper 복원 규칙: 새 키를 이전 키로 되돌린다',
    ['js/beagu-bolly-widget-v1.js?v=' + KEY, 'js/beagu-store-v1.js?v=' + SKEY, 'js/beagu-store-catalog-v1.js?v=' + CAT,
      'js/beagu-member-card-v1.js?v=' + KEY, 'styles/beagu-store-v1.css?v=' + SKEY,
      'js/beagu-points-widget-v1.js?v=' + KEY].every((k) => helper.includes(k)));
}

console.log('PASS v202231a local batch 24 (' + passed + ' checks)');
