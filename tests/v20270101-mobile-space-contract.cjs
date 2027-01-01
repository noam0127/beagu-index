'use strict';
/*
 * 2027-01-01 로컬 후보 — 모바일(안드로이드 Chrome + 삼성 키보드/Gboard) 스페이스바 예시 문장 자동 입력 계약 검증
 *  (정적 · 브라우저/네트워크 없음)
 *
 * 대상: js/beagu-chat-example-space-v1.js · index.html · school-qa.html
 *  1) 데스크탑 keydown(Space) 동작 보존
 *  2) beforeinput 폴백(안드로이드 IME: key='Unidentified', keyCode=229 로 와도 data=' ' 로 잡는다)
 *  3) input 폴백(구형 IME: 직전 값 '' → ' ' 한 글자만, 삭제·붙여넣기 제외, 재귀 방지 플래그)
 *  4) #exampleSpaceHint 를 <button type="button"> 으로 바꿔 모바일 탭 지원(기존 스타일·위치·aria-describedby 유지)
 *  5) 캐시 키 20270101-mspace1 통일
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400)));
  assert.ok(cond, name);
  passed += 1;
};

const SCRIPT = 'js/beagu-chat-example-space-v1.js';
const KEY = '20270101-mspace1';
const OLD_KEY = '20261226-v202228c';
const js = read(SCRIPT);
const index = read('index.html');
const qa = read('school-qa.html');
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort();
const users = htmlFiles.filter((f) => read(f).includes(SCRIPT));
const oldUsers = htmlFiles.filter((f) => read(f).includes(SCRIPT + '?v=' + OLD_KEY));

// ── 1. 캐시 키 ────────────────────────────────────────────────────────────
{
  check('스크립트 파일 존재', fs.existsSync(path.join(root, SCRIPT)));
  check('index.html 이 새 키 20270101-mspace1 로 로드', index.includes('<script defer src="' + SCRIPT + '?v=' + KEY + '"></script>'));
  check('school-qa.html 이 새 키 20270101-mspace1 로 로드', qa.includes('<script defer src="' + SCRIPT + '?v=' + KEY + '"></script>'));
  check('예시 공간 스크립트를 부르는 HTML 은 index.html·school-qa.html 2쪽', JSON.stringify(users) === JSON.stringify(['index.html', 'school-qa.html']), users);
  check('옛 키(20261226-v202228c)로 부르는 HTML 0쪽', oldUsers.length === 0, oldUsers);
  for (const f of users) check(f + ': ?v= 키는 20270101-mspace1 하나만', read(f).split(SCRIPT + '?v=' + KEY + '"').length === 2);
}

// ── 2. 공통 함수 fillExampleFromSpace + 데스크탑 keydown 보존 ──────────────
{
  check('fillExampleFromSpace 함수 정의', js.includes('function fillExampleFromSpace()'));
  check('빈 입력창·비활성 아님·예시 존재 가드', js.includes('if (fillingExample) return false;') && js.includes('if (questionEl.disabled) return false;') && js.includes("if (String(questionEl.value || '') !== '') return false;") && js.includes('var example = currentExample();') && js.includes('if (!example) return false;'));
  check('값 설정 + 커서 끝 + 입력 이벤트(자동 크기 조절용)', js.includes('questionEl.value = example;') && js.includes('questionEl.setSelectionRange(example.length, example.length)') && js.includes("new Event('input', { bubbles: true })"));
  check('fillingExample 재귀 방지 플래그(try/finally 로 해제)', /var fillingExample = false;/.test(js) && js.includes('fillingExample = true;') && js.includes('} finally {\n      fillingExample = false;\n    }'));
  check('데스크탑 keydown: Space 판별·IME 조합 제외·수정키 제외·빈 값만 기존 그대로',
    js.includes("if (event.key !== ' ' && event.code !== 'Space') return;") &&
    js.includes('if (event.isComposing || event.keyCode === 229) return;') &&
    js.includes('if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) { spaceModifierGuard = true; return; }') &&
    js.includes("if (String(questionEl.value || '') !== '') return;") &&
    js.includes('event.preventDefault();\n    fillExampleFromSpace();'));
  check('데스크탑 경로에 예전 인라인 대입이 남아 있지 않다(fillExampleFromSpace 로 통일)', (js.match(/questionEl\.value = example;/g) || []).length === 1);
  check('Shift/Ctrl/Meta/Alt+Space 로 들어온 공백은 폴백도 막는다(spaceModifierGuard)', js.includes('var spaceModifierGuard = false;') && js.includes('{ spaceModifierGuard = true; return; }') && js.includes('if (guarded) return;') && js.includes('if (spaceModifierGuard) return;'));
}

// ── 3. beforeinput 폴백(모바일 IME) ─────────────────────────────────────────
{
  const before = js.slice(js.indexOf("questionEl.addEventListener('beforeinput'"), js.indexOf("questionEl.addEventListener('input'"));
  check('beforeinput 리스너 존재', before.length > 0 && before.includes('function (event)'));
  check('beforeinput: fillingExample·disabled·빈 값 가드', before.includes('if (fillingExample || !event) return;') && before.includes('if (questionEl.disabled) return;') && before.includes("if (String(questionEl.value || '') !== '') return;"));
  check("beforeinput: data === ' ' 만", before.includes("if (event.data !== ' ') return;"));
  check("beforeinput: inputType 은 insertText 또는 insertCompositionText 만", before.includes("if (event.inputType !== 'insertText' && event.inputType !== 'insertCompositionText') return;"));
  check('beforeinput: preventDefault 후 fillExampleFromSpace', before.includes('event.preventDefault();\n    fillExampleFromSpace();'));
}

// ── 4. input 폴백(구형 IME) ────────────────────────────────────────────────
{
  const inputBlock = js.slice(js.indexOf("questionEl.addEventListener('input', function (event) {"), js.indexOf("var hintEl = null;"));
  check('input 폴백 리스너 존재', inputBlock.length > 0);
  check('input 폴백: fillingExample 이면 즉시 반환(자기 dispatchEvent 재귀 방지)', inputBlock.includes('if (fillingExample) return;'));
  check("input 폴백: 직전 값이 '' 이고 현재 값이 ' ' 한 글자일 때만", inputBlock.includes('var prev = prevInputValue;') && inputBlock.includes("if (prev !== '' || current !== ' ') return;"));
  check('input 폴백: 직전 값 갱신(다음 입력 판정용)', inputBlock.includes('prevInputValue = current;'));
  check("input 폴백: inputType 이 없거나 insertText/insertCompositionText 만(삭제 계열·insertFromPaste 제외)", inputBlock.includes("var type = event && typeof event.inputType === 'string' ? event.inputType : '';") && inputBlock.includes("if (type && type !== 'insertText' && type !== 'insertCompositionText') return;"));
  check('input 폴백: disabled 제외', inputBlock.includes('if (questionEl.disabled) return;'));
  check("input 폴백: 이미 들어간 ' ' 를 지우고 fillExampleFromSpace 호출", inputBlock.includes("questionEl.value = '';") && inputBlock.includes('fillExampleFromSpace();'));
  check('prevInputValue 는 스크립트 초기값으로 시작하고 syncHint 가 실제 값과 맞춘다', js.includes("var prevInputValue = String(questionEl.value || '');") && js.includes('function syncHint() {\n    prevInputValue = String(questionEl.value || \'\');'));
}

// ── 5. #exampleSpaceHint 버튼 ──────────────────────────────────────────────
{
  check('힌트는 span 이 아니라 <button>', js.includes('hintEl = doc.createElement(\'button\');') && !js.includes("hintEl = doc.createElement('span');"));
  check('버튼 type="button" (폼 submit 방지)', js.includes('hintEl.type = \'button\';'));
  check('기존 스타일 클래스·위치 유지', js.includes("hintEl.id = 'exampleSpaceHint';") && js.includes("hintEl.className = 'example-space-hint';") && js.includes("kbd.textContent = 'Space'") && js.includes("row.insertBefore(hintEl, spacer)"));
  check('기존 aria-describedby 연결 유지', js.includes("described.push('exampleSpaceHint');") && js.includes("questionEl.setAttribute('aria-describedby', described.join(' '));"));
  check('모바일에서도 버튼 스타일 초기화·터치 영역(최소 높이) 유지', js.includes('-webkit-tap-highlight-color:transparent') && js.includes('touch-action:manipulation') && js.includes('@media (max-width:420px){.example-space-hint{font-size:11px;min-height:36px;padding:0 4px}'));
  check('mousedown 에서 preventDefault 로 포커스 유실 방지', js.includes("hintEl.addEventListener('mousedown', function (event) { event.preventDefault(); });"));
  check('click → 빈 값이면 예시 입력 + 포커스 + 커서 문장 끝', js.includes("hintEl.addEventListener('click', function (event) {") && js.includes('fillExampleFromSpace();\n      try { questionEl.focus(); } catch (_) {}') && js.includes('questionEl.setSelectionRange(len, len)'));
  check('click 핸들러도 빈 값·비활성 가드', js.includes("if (String(questionEl.value || '') !== '') return;\n      fillExampleFromSpace();") && js.includes('if (questionEl.disabled) return;'));
  check('aria-label 로 모바일에서도 버튼 이름 제공', js.includes("hintEl.setAttribute('aria-label', '예시 문장 넣기')"));
}

// ── 6. HTML 구조는 그대로 ──────────────────────────────────────────────────
{
  for (const [name, html] of [['index.html', index], ['school-qa.html', qa]]) {
    check(name + ': #question · #examples · .composer-row 유지', /id="question"/.test(html) && /id="examples"/.test(html) && html.includes('class="composer-row"'));
    check(name + ': 정적 placeholder 유지', html.includes('placeholder="서울답십리초는 어떤 학교야?"'));
    check(name + ': 예시 칩 data-question 유지', html.includes('data-question="서울답십리초는 어떤 학교야?"'));
  }
}

console.log('PASS 2027-01-01 mobile space contract — ' + passed + ' assertions');
