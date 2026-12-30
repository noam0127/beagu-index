// v2.02.34a 로컬 배치 37차 계약 테스트 — #1472 홈 피드 교원 비율 분모 3곳 일치 · 스킨 적용 아바타 중첩 <svg> 수정
'use strict';
const fs = require('fs'), path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 300) : '')); } };
const SKIN_KEY = '20261230-v202238p', ROWS_KEY = '20261230-v202238p';

const rows = read('js/beagu-home-topic-rows-v1.js');
const home = read('home.html');
const skins = read('js/beagu-bolly-skins-v1.js');
const method = read('methodology.html');

// ── #1472 분모 3곳 일치 (초등 정교사 수) ─────────────────────────────────────
check('#1472 홈 주제 행에 「전체 교원 수」 분모 문구 0건', !rows.includes('전체 교원 수'));
check('#1472 school-male-high — 초등 정교사 가운데 남자 선생님 비율 + 분모 초등 정교사 수',
  rows.includes("addRanked('school-male-high',52,'남자 선생님이 많은 학교','2026년 학교알리미 공시 기준 초등 정교사 가운데 남자 선생님 비율이 높은 순서예요. 분모는 초등 정교사 수이며, 교원 구성을 확인하는 자료일 뿐 학교의 좋고 나쁨을 뜻하지 않아요.'"));
check('#1472 school-male-low — 초등 정교사 가운데 남자 선생님 비율 낮은 순 + 분모 초등 정교사 수',
  rows.includes("addRanked('school-male-low',54,'여자 선생님이 많은 학교','2026년 학교알리미 공시 기준 초등 정교사 가운데 남자 선생님 비율이 낮은 순서(여교사 비율이 높은 순)예요. 분모는 초등 정교사 수이며, 교원 구성을 확인하는 자료일 뿐 학교의 좋고 나쁨을 뜻하지 않아요.'"));
check('#1472 region-teacher-mix — 2급 자격 교사 수 ÷ 초등 정교사 수 · 학교마다 같은 비중 평균',
  rows.includes("2급 정교사 비율은 2급 자격 교사 수 ÷ 초등 정교사 수예요. 각 학교의 초등 정교사 중 2급 정교사인 비율을 구하고, 학교마다 같은 비중으로 평균했어요. 학교평균이라 초등 정교사를 합산한 비율과는 달라요."));
check('#1472 분모 기준이 methodology.html·공식 프로필 산식과 같은 초등 정교사(teacher_total, ELEMENTARY_TEACHER_CERTIFIED)',
  method.includes('교사 수는 초등 정교사 수입니다. 남교사와 2급 정교사 비율은 각각 해당 인원을 초등 정교사 수로 나눈 뒤 100을 곱합니다.') &&
  read('supabase/functions/_shared/official-school-profile-2026.mjs').includes("safe.ratio_basis=verified&&p.ratio_basis==='ELEMENTARY_TEACHER_CERTIFIED'?'ELEMENTARY_TEACHER_CERTIFIED':null;") &&
  read('supabase/functions/_shared/official-school-profile-2026.mjs').includes('safe.male_teacher_ratio=Math.round(m*10000/t)/100;') &&
  read('supabase/functions/_shared/official-school-profile-2026.mjs').includes('safe.second_grade_teacher_ratio=second!==null&&second<=t?Math.round(second*10000/t)/100:null;'));
check('#1472 연도 2026 일치 — 세 설명 모두 2026년 학교알리미 공시 기준',
  rows.includes("addRanked('school-male-high',52,'남자 선생님이 많은 학교','2026년 학교알리미 공시 기준") &&
  rows.includes("addRanked('school-male-low',54,'여자 선생님이 많은 학교','2026년 학교알리미 공시 기준") &&
  rows.includes("description:'2026년 학교알리미 공시의 교육지원청별 「학교별 비율 평균 2급 정교사 비율」"));
// 합성 시험: 전체 교원 25명, 초등 정교사 20명, 2급 정교사 4명, 초등 정교사 중 남교사 5명 → 20%·25% (16%·20% 아님)
{
  const t = 20, m = 5, second = 4;
  const male = Math.round(m * 10000 / t) / 100, secondRatio = Math.round(second * 10000 / t) / 100;
  check('#1472 합성 산식: 초등 정교사 20명 기준 2급 20% · 남교사 25% (전체 교원 25명 기준 16%·20% 아님)', male === 25 && secondRatio === 20 && 4 / 25 * 100 === 16 && 5 / 25 * 100 === 20, { male, secondRatio });
}
check('#1472 홈 주제 행 캐시 키 ' + ROWS_KEY + ' · 옛 33d 키 없음',
  home.includes('js/beagu-home-topic-rows-v1.js?v=' + ROWS_KEY) && !home.includes('js/beagu-home-topic-rows-v1.js?v=20261228-v202233d'));

// ── 스킨 적용 채팅 상단 아바타: 중첩 <svg> 없이 한 겹으로 ─────────────────────
check('스킨: svgString 바깥 <svg>를 벗겨 안쪽 그림만 페이지 <svg>에 옮긴다(skinFragment)',
  skins.includes("var holder = d.createElementNS(SVG_NS, 'svg');") && skins.includes('var rootSvg = holder.firstChild, frag = d.createDocumentFragment();') && skins.includes('while (rootSvg && rootSvg.firstChild) frag.appendChild(rootSvg.firstChild);') &&
  skins.includes('svgEl.appendChild(skinFragment(root.document, skin, expression));'));
check('스킨: applyToDocument 가 avatarSvg.innerHTML = svgString(...) 로 중첩 svg 를 만들지 않는다',
  !skins.includes('avatarSvg.innerHTML = svgString') && skins.includes("paintAvatar(avatarSvg, st, skin, expressionFromFace(st.use ? st.use.getAttribute('href') : ''));"));
check('스킨: 표정 변경(#bolly-face href)을 MutationObserver 로 지켜보며 다시 그리고, 기본 볼리는 원래 노드를 되돌린다',
  skins.includes("if (n && n.nodeType === 1 && n.id === 'bolly-face') { st.use = n; break; }") &&
  skins.includes("st.observer.observe(st.use, { attributes: true, attributeFilter: ['href'] });") &&
  skins.includes('function restoreAvatar(svgEl, st) {') && skins.includes('for (var i = 0; i < st.base.length; i++) svgEl.appendChild(st.base[i]);'));
check('스킨: 노트북 클래스(bolly-laptop · bolly-laptop-inner)는 스킨 마크업에도 그대로 있어 CSS 로 보인다(배치 44차 laptopSvg)',
  skins.includes('return \'<g class="bolly-laptop" aria-hidden="true">\' +') && skins.includes('class="beagu-bw-laptop-inner bolly-laptop-inner"') && skins.includes("ornament(s) + laptopSvg('url(#bs-lid-' + s.id + ')') + '</svg>'"));
check('스킨 JS 캐시 키 ' + SKIN_KEY + ' — index·school-qa·store·teacher-bolly-toss',
  ['index.html', 'school-qa.html', 'store.html', 'teacher-bolly-toss.html'].every((p) => read(p).includes('js/beagu-bolly-skins-v1.js?v=' + SKIN_KEY)) &&
  !['index.html', 'school-qa.html', 'store.html', 'teacher-bolly-toss.html'].some((p) => read(p).includes('js/beagu-bolly-skins-v1.js?v=20261230-v202238p')));
check('스킨: 위젯 지연 로더 키 20261230-v202238p(배치 44차 · 위젯 아이콘은 <span> 안에 그려 중첩 svg 없음)', read('js/beagu-bolly-widget-v1.js').includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=20261230-v202238p'"));
check('스킨 JS 구문', (() => { new (require('vm').Script)(skins); return true; })());

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS: v2.02.34a local batch 37 contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
