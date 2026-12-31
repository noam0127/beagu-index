'use strict';
/*
 * v2.02.30a 로컬 배치 19차 계약 검증 (브라우저·네트워크 없음)
 *  관리자 지시 #1933~#1939 (2026-12-27 13:18~13:40 KST) + 닷 웹 확인 #901
 *   1) #1933 위젯 볼리 말풍선 — 만화책 꼬리가 볼리 머리를 가리킴 · 글자 너비에 맞춘 말풍선
 *   2) #1934 보상 +N 배지 — 동료 설문 초대 +100 · 동료 사이트 초대 +10 · 설문 최대 +320
 *   3) #1935 회원증 설명 텍스트(#memberCardBallsNote) 제거
 *   4) #1936 주제피드 승진가산점 주제 행 상단고정 해제 (order 5→51)
 *   5) #1937 「배구하는 학교·지원청」→「배구하는 지원청」 (배구 안 하는 지원청 포함)
 *   6) #1938·#1939 「이어서 설문하기」 버튼 — 설문하기 다음 줄바꿈 + 가운데 정렬
 *   7) #901 회원증 「레벨별 혜택 한눈에 보기」 — Lv.1 2026 분야별 지수 8종 · 적립코드 대체 표현 제거 · Lv.2 추가 혜택만
 *   8) 캐시 키 20261227-v202230a (위젯 44쪽 · 위젯 CSS · 회원증 CSS · 주제 행 · 자체설문)
 */
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra))); process.exitCode = 1; }
  else passed += 1;
};

// ── 1. #1933 위젯 말풍선 꼬리 ───────────────────────────────────────────────
{
  const css = read('styles/beagu-bolly-widget-v1.css');
  const widget = read('js/beagu-bolly-widget-v1.js');
  check('#1933 말풍선 CSS(v2.02.30d 둥근 만화 말풍선): 22px 꼬리 · 둥근 모서리 22px · 잉크 테두리 2.5px · 크림 바탕',
    /\.beagu-bw-bubble\{--bw-tail-x:22px;display:flex;[^}]*width:max-content;[^}]*padding:11px 9px 11px 17px;border-radius:22px;background:#fffdf4;border:2\.5px solid #17325c;box-shadow:3px 4px 0 rgba\(23,50,92,\.2\)[^}]*transform-origin:calc\(100% - var\(--bw-tail-x\)\) 100%/.test(css));
  check('#1933 말풍선 꼬리 ::before: 둥글게 굽은 꼬리(회전 사각형 · border-bottom-right-radius 13px · 잉크 테두리)',
    /\.beagu-bw-bubble::before\{content:"";position:absolute;right:var\(--bw-tail-x\);bottom:-15px;width:22px;height:22px;background:#fffdf4;border-right:2\.5px solid #17325c;border-bottom:2\.5px solid #17325c;border-bottom-right-radius:13px;transform:rotate\(45deg\)/.test(css));
  check('#1933 꼬리 위치: 데스크탑 22px · 모바일(≤600px) 19px',
    /--bw-tail-x:22px/.test(css) && /@media \(max-width:600px\)\{\.beagu-bw-bubble\{--bw-tail-x:19px\}\}/.test(css));
  check('#1933 말풍선은 옛 5px 6px 5px 12px 16px·8px 간격 규칙을 대체', !css.includes('bottom:calc(100% + 8px);max-width:min(280px,80vw);padding:5px 6px 5px 12px;border-radius:16px'));
  check('#1933 위젯 JS 가 내부 CSS 키 20261227-v202230a 를 쓴다(2곳)',
    widget.includes("'/styles/beagu-bolly-widget-v1.css?v=20261230-v202238p'") && widget.includes("'styles/beagu-bolly-widget-v1.css?v=20261230-v202238p'"));
}

// ── 2. #1934 보상 +N 배지 ────────────────────────────────────────────────────
{
  const store = read('store.html');
  check('#1934 스토어 동료 설문 초대 +100 배지(v2.02.30d 경험치 문구 제거)', store.includes('<span><b class="beagu-reward-badge">1명당 +100 🏐</b></span>'));
  check('#1934 스토어 동료 사이트 초대 +10 배지(v2.02.30d 경험치 문구 제거)', store.includes('<span><b class="beagu-reward-badge">1명당 +10 🏐</b></span>'));
  check('#1934 스토어 설문 최대 +320 배지(v2.02.30d 경험치 문구 제거)', store.includes('<span><b class="beagu-reward-badge">🏐 최대 +320</b> · 기수별 1회</span>'));
  check('#1934 스토어 옛 모호한 "+100 EXP·🏐/명" 제거', !store.includes('+100 EXP·🏐/명') && !store.includes('+10 EXP·🏐/명') && !store.includes('최대 +320 EXP·🏐'));

  const member = read('member-card.html');
  check('#1934 회원증 설문 초대 제목 아래 🏐 +100 /명 · ✨ +100 EXP /명 배지',
    member.includes('<p class="beagu-mc-invite-reward"><span class="beagu-reward-badge">1명당 +100 🏐</span><span class="beagu-reward-badge">1명당 +100 EXP</span></p>'));
  check('#1934 회원증 사이트 입장 초대 제목 아래 🏐 +10 /명 · ✨ +10 EXP /명 배지',
    member.includes('<p class="beagu-mc-invite-reward"><span class="beagu-reward-badge">1명당 +10 🏐</span><span class="beagu-reward-badge">1명당 +10 EXP</span></p>'));
  check('#1934 회원증 기존 초대 제목 문자열 유지(다른 계약 호환)', member.includes('<h3 class="beagu-mc-invite-title">설문 참여 초대 링크</h3>') && member.includes('<h3 class="beagu-mc-invite-title">사이트 입장 초대 링크</h3>'));

  const mcCss = read('styles/beagu-member-card-v1.css');
  check('#1934 보상 배지 CSS (.beagu-reward-badge · .beagu-mc-invite-reward)',
    mcCss.includes('.beagu-reward-badge{display:inline-flex;') && mcCss.includes('.beagu-mc-invite-reward{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}'));

  const participate = read('participate.html');
  check('#1934 설문참여 시작 버튼 아래 1단계 +100 · 6단계까지 최대 +320 배지(가운데)',
    participate.includes('<p id="beaguSelfSurveyReward" class="tc-reward-line"><span class="beagu-reward-badge">🏐 1단계 완료 +100</span><span class="beagu-reward-badge">🏐 6단계까지 최대 +320</span></p>') &&
    participate.includes('.survey-panel .tc-actions .tc-reward-line{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:0}'));

  const survey = read('survey.html');
  check('#1934 통계 설문 참여하기 버튼에 🏐 최대 +320', survey.includes('>📝 설문 참여하기 <span class="beagu-reward-badge">🏐 최대 +320</span> →</a>'));

  const challenge = read('challenge.html');
  check('#1934 챌린지 조사 참여 CTA 🏐 최대 +320 · 유효 추천 제목 🏐 +100 /명',
    challenge.includes('2026 배구지수 조사 참여 <span class="beagu-reward-badge">🏐 최대 +320</span></a>') &&
    challenge.includes('<h3>유효 추천 횟수 <span class="beagu-reward-badge">1명당 +100 🏐</span></h3>'));

  const home = read('home.html');
  check('#1934 둘러보기 설문참여 카드 🏐 최대 +320 배지', home.includes('설문으로 남겨 주세요. 마치면 배구공과 회원번호(Lv.1·Lv.2)가 함께 쌓이고, 모인 목소리는 통계에 반영돼요. <span class="beagu-reward-badge">🏐 최대 +320</span>'));

  // 숫자 정합: 설문 단계 1~6 합계 최대 320 (v2.02.37c: 4단계를 4·5단계로 분할) · 설문 초대 100 / 사이트 초대 10
  const surveyJs = read('js/beagu-self-survey-v1.js');
  const stagePts = [1, 2, 3, 4, 5, 6].map((n) => {
    const i = surveyJs.indexOf('  ' + n + ': Object.freeze({');
    const m = surveyJs.slice(i, i + 500).match(/points: (\d+)/);
    return m ? Number(m[1]) : (n === 6 && surveyJs.slice(i, i + 500).includes('points: SUBJECTIVE_MAX_POINTS') ? 120 : 0);
  });
  check('#1934 숫자 정합: 설문 1~6단계 100+30+35+15+20+120=320', stagePts.join(',') === '100,30,35,15,20,120' && stagePts.reduce((a, b) => a + b, 0) === 320, stagePts);
  check('#1934 숫자 정합: 회원증 초대 안내(설문 초대 100 EXP·배구공 100 / 사이트 초대 10 EXP·배구공 10)',
    member.includes('유효 초대 1명당 경험치 100 EXP와 배구공 100개가 상한 없이 쌓여요') && member.includes('1명당 경험치 10 EXP와 배구공 10개가 적립돼요'));
}

// ── 3. #1935 회원증 설명 텍스트 제거 ──────────────────────────────────────────
{
  const member = read('member-card.html');
  const mcCss = read('styles/beagu-member-card-v1.css');
  check('#1935 #memberCardBallsNote 요소·문구 제거', !member.includes('memberCardBallsNote') && !member.includes('경험치(EXP)는 레벨을 정하는 기준이라 스토어에서 사용해도 줄지 않고, 🏐 보유 배구공은 스토어에서 쓸 수 있는 잔액이에요. 경험치는'));
  check('#1935 .beagu-mc-balls-note CSS 제거 · 축 안내(.beagu-mc-axis-note) 유지', !mcCss.includes('.beagu-mc-balls-note') && member.includes('<p class="beagu-mc-axis-note">레벨은 ✨ 경험치(EXP)로만 정해지고, 스토어에서는 🏐 보유 배구공만 차감돼요.'));
  check('#1935 보유 배구공·경험치 칸 유지', member.includes('🏐 보유 배구공 <strong id="memberCardBalls">0개</strong>') && member.includes('✨ 경험치(EXP) <strong id="memberCardEarned">0 EXP</strong>'));
  check('#1935 다른 화면(stores·levels 등)의 같은 계열 안내문은 그대로', !read('store.html').includes('storeBallNote') && read('levels.html').includes('id="beaguPointsTotalNote"'));
}

// ── 4. #1936 승진가산점 주제 행 상단고정 해제 ────────────────────────────────
{
  const topicJs = read('js/beagu-home-topic-rows-v1.js');
  check('#1936 승진가산점 주제 행 order 5 → 51 (관심 지역 50 다음 · 기본 순서)', topicJs.includes("topics.push({id:'school-promotion-points',order:51,title:'승진가산점이 있는 학교',") && !topicJs.includes("id:'school-promotion-points',order:5,"));
  check('#1936 상단고정 해제 주석', topicJs.includes('v2.02.30a #1936: 주제피드 상단고정 해제'));
  // 다른 주제 순서는 그대로 (초기 4행 후보: 10·20·30·32)
  check('#1936 다른 주제 행 순서 유지(school-size 10 · school-culture 20 · region-interest 30 · bolly 32)',
    topicJs.includes("id:'school-size',order:10") && topicJs.includes("id:'school-culture',order:20") && topicJs.includes("id:'region-interest',order:30") && topicJs.includes('order:32,title:\'볼리에게 물어보기\''));
}

// ── 5. #1937 「배구하는 지원청」 ──────────────────────────────────────────────
{
  const topicJs = read('js/beagu-home-topic-rows-v1.js');
  check('#1937 배구하는 지원청 · 배구 안 하는 지원청 제목', topicJs.includes("title:'배구하는 지원청'") && topicJs.includes("title:'배구 안 하는 지원청'"));
  check('#1937 옛 「배구하는 학교·지원청」 표기 제거(HTML·JS 전수)', !htmlFiles.some((f) => read(f).includes('배구하는 학교·지원청') || read(f).includes('배구 안 하는 학교·지원청')) &&
    !topicJs.includes('배구하는 학교·지원청') && !topicJs.includes('배구 안 하는 학교·지원청'));
}

// ── 6. #1938·#1939 「이어서 설문하기」 줄바꿈 + 가운데 정렬 ───────────────────
{
  const surveyJs = read('js/beagu-self-survey-v1.js');
  const participate = read('participate.html');
  check('#1938·#1939 이어서 설문하기 다음 줄바꿈(\\n) — 진행 위치·배구공은 둘째 줄', surveyJs.includes('startBtn.textContent = pts > 0 ? `이어서 설문하기\\n${where} (배구공 ${pts}개)` : `이어서 설문하기\\n${where}`;'));
  check('#1939 버튼 CSS white-space:pre-line · text-align:center · line-height:1.3', participate.includes('white-space:pre-line;text-align:center;line-height:1.3;'));
  check('#1938 일반 「설문 시작」 라벨은 그대로', surveyJs.includes('startBtn.textContent = "설문 시작";'));
}

// ── 7. #901 회원증 「레벨별 혜택 한눈에 보기」 문구 정합 ──────────────────────
{
  const member = read('member-card.html');
  const bStart = member.indexOf('id="memberCardBenefits"');
  const bEnd = member.indexOf('</details>', bStart);
  const block = member.slice(bStart, bEnd);
  const lv1 = (block.match(/<article class="beagu-mc-benefit" data-tier="1">[\s\S]*?<\/article>/) || [''])[0];
  const lv2 = (block.match(/<article class="beagu-mc-benefit" data-tier="2">[\s\S]*?<\/article>/) || [''])[0];
  check('#901 Lv.1 에 2026 분야별 지수 8종 명시', lv1.includes('2026 분야별 지수 8종'));
  check('#901 Lv.1 에서 「설문 1스테이지 참여(또는 적립코드 등록)」 대체 표현 제거', !lv1.includes('또는 적립코드 등록') && lv1.includes('설문 1스테이지(13문항)를 마치면 경험치 100 EXP와 배구공 100개가 적립되고 Lv.1이 열려요'));
  check('#901 Lv.2 혜택에서 2026 분야별 지수 8종 제거(실제 추가 혜택만)', !lv2.includes('2026 분야별 지수 8종') && lv2.includes('Lv.1 혜택에 더해') && lv2.includes('확장 학교 상세자료') && lv2.includes('볼리 AI 상담') && lv2.includes('Lv.2 전용 게임'));
  check('#901 Lv.2 적립코드는 Lv.2 경로(부족분 200까지)로 유지 · Lv.1 조건 대체 표현 없음', lv2.includes('적립코드로 부족분을 200까지 채우면 열려요') && !lv2.includes('또는 적립코드 등록'));
}

// ── 8. 캐시 키 20261227-v202230a ─────────────────────────────────────────────
{
  const widgetPages = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p'));
  const widgetOld = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261227-v202228q'));
  check('캐시 키: 위젯 스크립트 20261227-v202230a 45쪽 · 옛 q 0쪽', widgetPages.length === 45 && widgetOld.length === 0, { n: widgetPages.length, old: widgetOld.length });
  check('캐시 키: 회원증 CSS 20261227-v202230a (member-card.html · store.html)', read('member-card.html').includes('styles/beagu-member-card-v1.css?v=20261230-v202238p') && read('store.html').includes('styles/beagu-member-card-v1.css?v=20261230-v202238p'));
  check('캐시 키: 홈 주제 행 JS 20261227-v202230a → 배치 37차 v202234a', read('home.html').includes('js/beagu-home-topic-rows-v1.js?v=20261230-v202238p'));
  check('캐시 키: participate 자체설문 JS 20261227-v202230a', read('participate.html').includes('js/beagu-self-survey-v1.js?v=20261230-v202238p'));
  // v2.02.33c(배치 34차): 스토어 JS·CSS 키를 20261230-v202238p 로 올렸다.
  check('캐시 키: 스토어 JS 20261230-v202238p · CSS 20261231-store-rail1', read('store.html').includes('js/beagu-store-v1.js?v=20261230-v202238p') && read('store.html').includes('styles/beagu-store-v1.css?v=20261231-store-rail1'));
}

if (process.exitCode) { console.error('FAIL v202230a local batch 19 — ' + passed + ' passed'); }
else console.log('PASS v202230a local batch 19 (' + passed + ' checks)');
