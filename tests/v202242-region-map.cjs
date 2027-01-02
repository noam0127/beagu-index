'use strict';
/*
 * v2.02.42 로컬 후보 — 지역찾기 「지도로 찾기」 (2026-12-31, 로컬 전용·배포 없음)
 *
 *  - region-finder.html 의 시도 선택·교육지원청 선택 아래에 접기/펴기 가능한 지도(기본 펼침)를 둔다.
 *  - 1단계: 전국 17개 시·도 경계 → 클릭하면 해당 시·도의 교육지원청 지도로 viewBox 확대.
 *  - 2단계: 시·도 안의 교육지원청 구역(기존 regionSelect/officeSelect 옵션 값과 100% 동일)을 클릭하면
 *    기존 텍스트 필터·결과 목록이 그대로 갱신되고, 텍스트 선택을 바꾸면 지도도 따라간다.
 *  - 경계: KOSTAT 2013 시군구 경계(southkorea/southkorea-maps, 1% 단순화)를 공개 학교 명부의
 *    실제 support_office 관할로 묶어 만든 로컬 정적 데이터. 외부 CDN 없음.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) {
    console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500)));
    assert.ok(cond, name);
  }
  passed += 1;
};

// 2027-01-02 #73796 전국 화면 중복 「전국」 경로 줄 숨김(로컬 후보)과 함께 캐시 키를 갱신했다.
const KEY = '20270102-redundant1';
const html = read('region-finder.html');
const js = read('js/beagu-region-map-v1.js');
const css = read('styles/beagu-region-map-v1.css');
const dataRaw = read('data/region-map-v1.json');
const data = JSON.parse(dataRaw);
const SIDO_ORDER = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];

// ── 0. region-finder.html 에서 기존 선택 옵션(값)을 그대로 읽어 기준으로 삼는다 ──────────────
const OFFICE_NAMES = JSON.parse(/const OFFICE_NAMES = (\{.*?\});/s.exec(html)[1].replace(/'/g, '"'));
const OFFICE_PREFIX = JSON.parse(/const OFFICE_PREFIX = (\{.*?\});/s.exec(html)[1].replace(/'/g, '"'));
const expectedValues = [];
for (const region of SIDO_ORDER) {
  if (region === '세종') { expectedValues.push('세종특별자치시교육청'); continue; }
  const prefix = OFFICE_PREFIX[region] || '';
  for (const nm of OFFICE_NAMES[region].split(' ').filter(Boolean)) {
    if (region === '경남' && nm === '창원') continue;
    expectedValues.push(prefix + nm + '교육지원청');
  }
  if (region === '경남') expectedValues.push('창원교육지원청', '창원교육지원청(마산센터)', '창원교육지원청(진해센터)');
}
check('기준: 기존 officeSelect 옵션 값 179개', expectedValues.length === 179 && new Set(expectedValues).size === 179, expectedValues.length);

// ── 1. 연결 · 캐시 키 ────────────────────────────────────────────────────────────
check('html: 지도 CSS 연결 + 캐시 키', html.includes('<link rel="stylesheet" href="styles/beagu-region-map-v1.css?v=' + KEY + '">'));
check('html: 지도 JS 연결 + 캐시 키(defer)', html.includes('<script defer src="js/beagu-region-map-v1.js?v=' + KEY + '"></script>'));
check('html: 스크립트가 인라인 region 스크립트 뒤에 로드', html.indexOf('js/beagu-region-map-v1.js') > html.indexOf('const OFFICE_NAMES'));
check('html: 「지도로 찾기」 details 기본 펼침(open)', /<details id="beaguRegionMapSection" class="beagu-region-map" open\b/.test(html));
check('html: 지도 섹션 제목 지도로 찾기', html.includes('class="beagu-region-map-title" id="beaguRegionMapTitle">지도로 찾기<'));
check('html: 지도 섹션은 두 텍스트 선택(시도·교육지원청) 바로 아래', html.indexOf('id="officeSelect"') < html.indexOf('id="beaguRegionMapSection"') && html.indexOf('id="beaguRegionMapSection"') < html.indexOf('class="beagu-region-selection"'));
check('html: 기존 텍스트 선택 요소 그대로', html.includes('id="regionSelect"') && html.includes('id="officeSelect"') && html.includes('id="beaguRegionReset"') && html.includes('id="resultCount"') && html.includes('id="results"'));
check('html: 지도 SVG·툴팁·상태·칩·돌아가기 버튼 요소', ['beaguRegionMapSvg', 'beaguRegionMapTip', 'beaguRegionMapStatus', 'beaguRegionMapChips', 'beaguRegionMapBack', 'beaguRegionMapBreadcrumb'].every(id => html.includes('id="' + id + '"')));
check('html: 상태 영역 role=status aria-live=polite', /id="beaguRegionMapStatus"[^>]*role="status"[^>]*aria-live="polite"/.test(html));
check('html: 머리 오른쪽 보기 알약 「전국」 유지', html.includes('id="beaguRegionMapView">전국<'));
check('html: 전국으로 돌아가기 버튼', html.includes('id="beaguRegionMapBack"') && html.includes('← 전국으로 돌아가기'));
check('html: SVG 는 group · aria-label · 초기 viewBox(1000 1060)', html.includes('id="beaguRegionMapSvg" class="beagu-region-map-svg" viewBox="0 0 1000 1060" role="group" aria-label="대한민국 시·도 지도"'));
// 2027-01-01 석담님 지시(04:32): 지도 카드 아래 KOSTAT 경계 안내(beagu-region-map-credit)를 삭제했다.
check('html: 지도 아래 KOSTAT 경계 안내 문구 삭제', !html.includes('beagu-region-map-credit') && !html.includes('KOSTAT 2013 시군구 경계'));

// ── 2. JS·CSS 정적 조건 ──────────────────────────────────────────────────────────
check('js: 자료는 로컬 정적 파일(캐시 키 포함)', js.includes("const DATA_URL = 'data/region-map-v1.json?v=" + KEY + "';"));
check('js: 외부 CDN/원격 URL 없음(SVG 네임스페이스 제외)', !/https?:\/\//.test(js.replace('http://www.w3.org/2000/svg', '')));
check('css: 외부 URL 없음', !/https?:\/\//.test(css));
check('js: 접근성 role=button · tabindex=0 · aria-label', js.includes("role: 'button', tabindex: '0'") && js.includes("'aria-label': sido.name") && js.includes("'aria-label': office.name"));
check('js: Enter · Space(키보드) 선택', js.includes("ev.key === 'Enter'") && js.includes("ev.key === ' '") && js.includes('ev.preventDefault(); fn(ev)'));
check('js: prefers-reduced-motion 존중', js.includes("matchMedia('(prefers-reduced-motion: reduce)')") && js.includes('if (reducedMotion() || same)'));
check('js: viewBox 확대 애니메이션(requestAnimationFrame)', js.includes('requestAnimationFrame') && js.includes("el.svg.setAttribute('viewBox'"));
check('js: 툴팁 호버(포인터)·포커스', js.includes("'pointerenter'") && js.includes("'pointermove'") && js.includes("'focus'") && js.includes("'pointerleave'") && js.includes("'blur'"));
check('js: 텍스트 선택(change) 감지 양방향 동기화', js.includes("rs.addEventListener('change', () => syncFromSelects())") && js.includes("os.addEventListener('change', () => syncFromSelects())"));
check('js: 지도 클릭 → 기존 select 값 변경 + change 이벤트 발행', js.includes("rs.value = key; rs.dispatchEvent(new Event('change', { bubbles: true }));") && js.includes("os.value = value; os.dispatchEvent(new Event('change', { bubbles: true }));"));
check('js: 초기화 버튼 변경도 반영', js.includes("$('beaguRegionReset')") );
check('js: 브레드크럼 구분자 ›와 전국 버튼', js.includes("s.textContent = '›'") && js.includes("all.textContent = '전국'"));
// 2027-01-02 #73796: 전국 화면(깊이 0)에서는 머리 오른쪽 보기 알약과 겹치는 「전국」 경로 줄을 비우고 숨긴다.
check('js: 전국 화면(깊이 0) 경로 줄 비움·숨김, 시도 선택 뒤 되살림', js.includes('nav.hidden = true; return;') && js.includes('nav.hidden = false;') && js.includes("const cur = document.createElement('span'); cur.className = 'beagu-region-map-crumb-current'"));
check('css: 전국 화면 툴바(경로 줄) 숨김 + 경로 줄 hidden 규칙', css.includes('.beagu-region-map[data-map-mode="national"] .beagu-region-map-toolbar { display: none; }') && css.includes('.beagu-region-map-breadcrumb[hidden] { display: none !important; }'));
check('js: aria-pressed 로 선택 상태 노출', js.includes("p.setAttribute('aria-pressed', sel ? 'true' : 'false')") && js.includes("b.setAttribute('aria-pressed', pressed ? 'true' : 'false')"));
check('js: 재외한국학교는 지도 밖 안내', js.includes('재외한국학교는 지도에 표시하지 않아요'));
check('js: 자료 실패 시 텍스트 선택 안내 폴백', js.includes('지도 자료를 불러오지 못했어요. 위 선택 목록에서 시·도와 교육지원청을 고를 수 있어요.'));
check('js: 공개 버전 키', js.includes("version: '" + KEY + "'"));
check('js: 라벨 겹침 회피(넓은 시도에서 축소 후 숨김)', js.includes('const sizes = [1, .94, .88, .82]') && js.includes('t.style.display = hide.has(val)'));
check('js: 재방문/뒤로가기 초기값은 현재 select 값을 따른다', js.includes('state.ready = true;') && js.includes('syncFromSelects();'));
check('css: 배구지수 블루 #2563eb · 테두리 #e2e8f0 · 화이트 카드', css.includes('#2563eb') && css.includes('#e2e8f0') && css.includes('background: #fff'));
check('css: 선택 강조·호버·포커스', css.includes('.beagu-region-map-region:hover') && css.includes('.beagu-region-map-office.is-selected') && css.includes('.beagu-region-map-region:focus-visible'));
check('css: 모바일(coarse pointer) 칩 최소 36px', css.includes('@media (pointer: coarse)') && css.includes('min-height: 36px'));
check('css: 지도 비율 고정(1000 / 1060)으로 레이아웃 흔들림 방지', css.includes('aspect-ratio: 1000 / 1060'));
check('css: region feed detail/browse 뷰에서는 지도 숨김', css.includes('html[data-region-feed-view]:not([data-region-feed-view="legacy"]) #beaguRegionMapSection { display: none !important; }'));
check('css: 칩 가로 넘침 방지(nowrap·flex-wrap)', css.includes('flex-wrap: wrap') && css.includes('.beagu-region-map-chips'));
check('본인 학교명 없음: 새 파일·자료에 명주초/유천초 없음', !/명주초|유천초/.test(js + css + dataRaw + html.slice(html.indexOf('beaguRegionMapSection') - 200, html.indexOf('beaguRegionMapSection') + 2500)));

// ── 3. 지도 자료 ────────────────────────────────────────────────────────────────
check('자료: schema', data.schema === 'beagu-region-map-v1');
check('자료: 출처(KOSTAT, southkorea/southkorea-maps)와 라이선스 표기', /KOSTAT/.test(data.source.name) && data.source.url.includes('southkorea/southkorea-maps') && /KOSTAT:\s*Free to share or remix/.test(data.source.license));
check('자료: 단순화·투영 방식·관할 도출 기록', /shapely simplify/.test(data.source.simplify) && data.projection && data.projection.cos_lat > 0 && data.viewBox.width === 1000 && data.viewBox.height > 0);
check('자료: 관할 도출 기록(운영 6,369교 · 읽기전용)', data.source.office_mapping.includes('6,369교') && data.source.office_mapping.includes('읽기전용'));
check('자료: counts 17 / 179 / 251', data.counts.sidos === 17 && data.counts.offices === 179 && data.counts.districts_2013 === 251, data.counts);
check('자료: 가벼운 크기(로컬 JSON < 100KB)', Buffer.byteLength(dataRaw) < 100000, Buffer.byteLength(dataRaw));
check('자료: 시도 17개, 기존 선택 순서와 같음', Array.isArray(data.sidos) && data.sidos.length === 17 && data.sidos.map(s => s.key).join(',') === SIDO_ORDER.join(','));
const sidoHtmlOptions = [...html.match(/<select id="regionSelect"[^>]*>([\s\S]*?)<\/select>/)[1].matchAll(/<option(?: value="([^"]*)")?[^>]*>([^<]*)<\/option>/g)]
  .map(m => m[1] || m[2]).filter(v => v && v !== '재외한국학교');
check('자료: 시도 키 = regionSelect 옵션 값', sidoHtmlOptions.slice(1).join(',') === SIDO_ORDER.join(','), sidoHtmlOptions.slice(0, 5));
for (const s of data.sidos) {
  const ok = typeof s.name === 'string' && s.name.length >= 2 && typeof s.short === 'string' && s.short.length >= 2 &&
    typeof s.path === 'string' && /^M-?\d+ -?\d+l/.test(s.path) && s.path.endsWith('z') && !/NaN|undefined/.test(s.path) &&
    Array.isArray(s.point) && s.point.length === 2 && s.point.every(Number.isFinite) &&
    Array.isArray(s.bbox) && s.bbox.length === 4 && s.bbox[2] > s.bbox[0] && s.bbox[3] > s.bbox[1] &&
    Array.isArray(s.zoomBox) && s.zoomBox.length === 4 && s.zoomBox[2] > 0 && s.zoomBox[3] > 0;
  check('자료: 시도 ' + s.key + ' 경계·라벨·bbox·zoomBox', ok, s.key);
}
check('자료: 전국 경로(14KB+) · 교육지원청 경로(29KB+)가 비어 있지 않음', data.sidos.reduce((n, s) => n + s.path.length, 0) > 12000 && data.sidos.reduce((n, s) => n + data.offices[s.key].reduce((m, o) => m + o.path.length, 0), 0) > 25000);

const allOffices = data.sidos.flatMap(s => data.offices[s.key].map(o => ({ ...o, sido: s.key })));
check('자료: 교육지원청 179개', allOffices.length === 179);
check('자료: 교육지원청 값이 기존 officeSelect 옵션 값 집합과 정확히 일치', (() => {
  const a = allOffices.map(o => o.value).sort();
  const b = expectedValues.slice().sort();
  return a.length === b.length && a.every((v, i) => v === b[i]);
})());
check('자료: 값 중복 없음', new Set(allOffices.map(o => o.value)).size === 179);
for (const o of allOffices) {
  const ok = typeof o.label === 'string' && o.label.length > 0 && typeof o.name === 'string' && o.name.length > 0 &&
    typeof o.path === 'string' && /^M-?\d+ -?\d+l/.test(o.path) && o.path.endsWith('z') && !/NaN|undefined/.test(o.path) &&
    Array.isArray(o.point) && o.point.length === 2 && o.point.every(Number.isFinite) &&
    Array.isArray(o.district) && o.district.length > 0 && o.area > 0;
  if (!ok) check('자료: 교육지원청 항목 ' + o.value, false, o.value);
}
check('자료: 179개 교육지원청 항목 필수 필드', allOffices.every(o => o.label && o.name && o.path.startsWith('M') && Array.isArray(o.district) && o.district.length > 0));

// 2013 시군구 251개가 빠짐·중복 없이 교육지원청에 배정됐는지 (시군구 코드 기준 — 동명이구 이름은 중복 가능)
const allDistricts = allOffices.flatMap(o => o.district);
const allDistrictCodes = allOffices.flatMap(o => o.districtCodes || []);
check('자료: 2013 시군구 251개 중복·누락 없음(코드 기준)', allDistricts.length === 251 && allDistrictCodes.length === 251 && new Set(allDistrictCodes).size === 251, [allDistricts.length, allDistrictCodes.length, new Set(allDistrictCodes).size]);
check('자료: 모든 지원청에 districtCodes가 district와 같은 수', allOffices.every(o => Array.isArray(o.districtCodes) && o.districtCodes.length === o.district.length));
const office = (sido, value) => data.offices[sido].find(o => o.value === value);
// 현(2026) 관할과 맞춘 보정 내역
check('매핑: 대구 군위군(2023 대구 편입)', office('대구', '대구광역시군위교육지원청')?.district.includes('군위군') && !data.offices['경북'].some(o => o.district.includes('군위군')));
check('매핑: 충북 청원군→청주 통합(3개 구역)', ['청원군', '청주시상당구', '청주시흥덕구'].every(d => office('충북', '충청북도청주교육지원청').district.includes(d)));
check('매핑: 경기 부천시오정구→부천', office('경기', '경기도부천교육지원청').district.includes('부천시오정구'));
check('매핑: 세종 단일 시도(교육청 하나)', data.offices['세종'].length === 1 && data.offices['세종'][0].value === '세종특별자치시교육청' && data.offices['세종'][0].district.join(',') === '세종시');
check('매핑: 인천 2013 구→2026 지원청(남부·서부·동부·북부·강화)', (() => {
  const d = v => office('인천', v).district;
  return d('인천광역시남부교육지원청').join(',') === ['남구', '동구', '옹진군', '중구'].join(',') &&
    d('인천광역시서부교육지원청').join(',') === '서구' &&
    d('인천광역시동부교육지원청').slice().sort().join(',') === ['남동구', '연수구'].join(',') &&
    d('인천광역시북부교육지원청').slice().sort().join(',') === ['계양구', '부평구'].join(',') &&
    d('인천광역시강화교육지원청').join(',') === '강화군';
})());
check('매핑: 서울 11개 지원청(강남서초=강남·서초 / 중부=중구·종로·용산)', data.offices['서울'].length === 11 &&
  office('서울', '서울특별시강남서초교육지원청').district.slice().sort().join(',') === ['강남구', '서초구'].join(',') &&
  office('서울', '서울특별시중부교육지원청').district.slice().sort().join(',') === ['용산구', '종로구', '중구'].join(','));
check('매핑: 부산 5개 지원청(해운대=기장·수영·해운대)', data.offices['부산'].length === 5 && office('부산', '부산광역시해운대교육지원청').district.slice().sort().join(',') === ['기장군', '수영구', '해운대구'].join(','));
check('매핑: 경남 창원 3구분(본청·마산센터·진해센터)', office('경남', '창원교육지원청').district.slice().sort().join(',') === ['창원시성산구', '창원시의창구'].join(',') &&
  office('경남', '창원교육지원청(마산센터)').district.slice().sort().join(',') === ['창원시마산합포구', '창원시마산회원구'].join(',') &&
  office('경남', '창원교육지원청(진해센터)').district.slice().sort().join(',') === '창원시진해구');
check('매핑: 강원 17개 지원청 · 속초양양=속초시+양양군', data.offices['강원'].length === 17 && office('강원', '강원특별자치도속초양양교육지원청').district.slice().sort().join(',') === ['속초시', '양양군'].join(','));
check('매핑: 경기 25개 지원청 · 화성오산=오산시+화성시', data.offices['경기'].length === 25 && office('경기', '경기도화성오산교육지원청').district.slice().sort().join(',') === ['오산시', '화성시'].join(','));
check('매핑: 경북 22개 지원청', data.offices['경북'].length === 22 && data.offices['전남'].length === 22 && data.offices['충남'].length === 14 && data.offices['충북'].length === 10);
check('zoomBox: 경북 확대은 울릉도(먼 섬)를 제외해 본토를 크게', data.sidos.find(s => s.key === '경북').zoomBox[0] + data.sidos.find(s => s.key === '경북').zoomBox[2] < 900);
check('zoomBox: 인천 확대은 백령도 등 먼 서쪽 섬을 제외', data.sidos.find(s => s.key === '인천').zoomBox[0] > 200);

// ── 3b. 인셋 (울릉도·독도 / 서해5도) ─────────────────────────────────────────────
const gbSido = data.sidos.find(s => s.key === '경북');
const icSido = data.sidos.find(s => s.key === '인천');
const gbInset = (gbSido.insets || [])[0], icInset = (icSido.insets || [])[0];
check('인셋: 경북 울릉도·독도 1개 · 인천 서해5도 1개', !!gbInset && !!icInset && gbSido.insets.length === 1 && icSido.insets.length === 1);
check('인셋: 라벨·대상 지원청', gbInset.id === 'ulleung' && gbInset.label === '울릉도·독도' && gbInset.office === '경상북도울릉교육지원청' && icInset.id === 'seohae5' && icInset.label === '서해5도' && icInset.office === '인천광역시남부교육지원청');
check('인셋: 대상 지원청은 해당 시·도 officeSelect 값과 같은 항목', data.offices['경북'].some(o => o.value === gbInset.office) && data.offices['인천'].some(o => o.value === icInset.office));
check('인셋: zoomBox 확장 뒤에도 울릉(966~)·연평(179~184) 실제 위치는 확대 박스 밖', gbSido.zoomBox[0] + gbSido.zoomBox[2] < 966 && icSido.zoomBox[0] > 184);
const shapeBBox = d => { const n = d.match(/-?\d+(?:\.\d+)?/g).map(Number); const xs = [], ys = []; for (let i = 0; i < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); } return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
for (const [sido, ins] of [['경북', gbInset], ['인천', icInset]]) {
  const z = data.sidos.find(s => s.key === sido).zoomBox;
  check('인셋: ' + sido + ' 박스·라벨 좌표가 zoomBox 안', Array.isArray(ins.box) && ins.box.length === 4 && ins.box[0] >= z[0] && ins.box[1] >= z[1] && ins.box[0] + ins.box[2] <= z[0] + z[2] && ins.box[1] + ins.box[3] <= z[1] + z[3] && ins.labelAt[0] >= ins.box[0] && ins.labelAt[0] <= ins.box[0] + ins.box[2] && ins.labelAt[1] >= ins.box[1] && ins.labelAt[1] <= ins.box[1] + ins.box[3] && ins.labelSize > 0);
  check('인셋: ' + sido + ' 모든 섬 경로가 박스 안', ins.shapes.length > 0 && ins.shapes.every(sh => {
    if (!/^M-?\d+(\.\d+)? -?\d+(\.\d+)?(L-?\d+(\.\d+)? -?\d+(\.\d+)?)+z$/.test(sh.d)) return false;
    const n = sh.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    for (let i = 0; i < n.length; i += 2) if (n[i] < ins.box[0] || n[i] > ins.box[0] + ins.box[2] || n[i + 1] < ins.box[1] || n[i + 1] > ins.box[1] + ins.box[3]) return false;
    return true;
  }), ins.shapes.map(sh => sh.name));
}
check('인셋: 경북 = 울릉도(원천 KOSTAT) + 독도 동도·서도(실제 좌표 보조)', gbInset.shapes.length === 3 && gbInset.shapes[0].name === '울릉도' && gbInset.shapes[0].source === 'kostat2013' && gbInset.shapes.slice(1).map(s => s.name).join(',') === '독도 동도,독도 서도' && gbInset.shapes.slice(1).every(s => s.source === 'coord-dokdo'));
check('인셋: 독도는 울릉도 오른쪽 아래', (() => { const u = shapeBBox(gbInset.shapes[0].d); return gbInset.shapes.slice(1).every(s => { const b = shapeBBox(s.d); const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return cx > u[2] && cy > (u[1] + u[3]) / 2; }); })());
// ── 3c. 독도 확대 표기 (2026-12-31, [#66498] 「독도를 실제보다 크게 표시해줘」) ─────────────────
const dokEast = gbInset.shapes.find(s => s.name === '독도 동도');
const dokWest = gbInset.shapes.find(s => s.name === '독도 서도');
const ulleungB = shapeBBox(gbInset.shapes[0].d), eastB = shapeBBox(dokEast.d), westB = shapeBBox(dokWest.d);
const wOf = b => b[2] - b[0];
check('독도 확대: 두 섬 폭이 울릉도 폭의 22~30%(실제보다 크게)', wOf(eastB) >= wOf(ulleungB) * 0.22 && wOf(eastB) <= wOf(ulleungB) * 0.30 && wOf(westB) >= wOf(ulleungB) * 0.22 && wOf(westB) <= wOf(ulleungB) * 0.30, { ulleung: wOf(ulleungB), east: wOf(eastB), west: wOf(westB) });
check('독도 확대: 동도가 서도보다 크고(실제 비) 오른쪽에 있음', wOf(eastB) > wOf(westB) && eastB[0] > westB[2]);
check('독도 확대: 두 섬 사이 간격이 구분될 만큼 띄워짐(3 이상)', eastB[0] - westB[2] >= 3, eastB[0] - westB[2]);
check('독도 확대: 울릉도와 겹치지 않음(bbox 분리)', westB[0] > ulleungB[2], { ulleungRight: ulleungB[2], westLeft: westB[0] });
check('독도 확대: 섬이 라벨 글자 영역 위에 머묾', Math.max(eastB[3], westB[3]) < gbInset.labelAt[1] - gbInset.labelSize, Math.max(eastB[3], westB[3]));
check('독도 확대: 자료에 확대 비율 기록(4.5배)과 인셋 보충 설명', /4\.5배/.test(data.source.dokdo) && /4\.5배/.test(data.source.insets['경북']) && /4\.5배/.test(gbInset.supplement) && /울릉도 폴리곤은 .*이동/.test(gbInset.supplement));
// 삭제된 지도 안내 문구 안에 있던 독도 확대 표기 설명(독도 자체 표기는 자료·인셋에 남는다).
check('문구: 지도 아래 독도 확대 안내 문구 삭제', !html.includes('보기 쉽게 확대'));
check('인셋: 인천 = 서해5도 원천 섬 3개(백령·대청·연평)', icInset.shapes.map(s => s.name).join(',') === '백령도,대청도,연평도' && icInset.shapes.every(s => s.source === 'kostat2013'));
check('자료: 인셋 출처 기록 — 독도 부재·보조 표기, 소청도·소연평도 부재', /원천 GeoJSON에 없어/.test(data.source.dokdo || '') && /실제 좌표/.test(data.source.dokdo || '') && /보조 표기/.test(data.source.dokdo || '') && /독도.*포함되지 않음/.test(data.source.insets['경북']) && /백령도.*대청도.*연평도/.test(data.source.insets['인천']) && /소청도·소연평도.*포함되지 않음/.test(data.source.insets['인천']));
check('문구: 지도 안내 문단 삭제 · 옛 빠짐 안내도 없음', !html.includes('별도 칸으로 표시해요') && !html.includes('확대 보기에서 빠지는'));
check('js: 인셋 렌더·선택 동기화·오프스크린 경로 정리', ['function buildInsets', "'data-map-inset'", "'data-map-inset-hit'", "'data-map-inset-office'", 'clipPath', 'is-offscreen', "ins.el.classList.toggle('is-selected'", "ins.hit.setAttribute('aria-pressed'", "inset.label + ' — ' + (office ? office.name : inset.office) + ' 선택'"].every(s => js.includes(s)));
check('css: 인셋 카드·섬·라벨·호버·선택·포커스·오프스크린 숨김', ['.beagu-region-map-inset-bg', '.beagu-region-map-inset-island', '.beagu-region-map-inset-label', '.beagu-region-map-inset-hit', '.beagu-region-map-inset:hover', '.beagu-region-map-inset.is-selected', '.beagu-region-map-inset-hit:focus-visible', '.beagu-region-map-office.is-offscreen { display: none; }'].every(s => css.includes(s)));
check('zoomBox: 일반 시도는 bbox를 포함', (() => { const s = data.sidos.find(x => x.key === '강원'); return s.zoomBox[0] <= s.bbox[0] && s.zoomBox[1] <= s.bbox[1] && s.zoomBox[0] + s.zoomBox[2] >= s.bbox[2] && s.zoomBox[1] + s.zoomBox[3] >= s.bbox[3]; })());

// ── 4. CSS·JS 크기·마무리 ────────────────────────────────────────────────────────
check('크기: js < 40KB · css < 12KB', Buffer.byteLength(js) < 40000 && Buffer.byteLength(css) < 12000, [Buffer.byteLength(js), Buffer.byteLength(css)]);
check('텍스트 선택 값·결과 목록 갱신 경로: 기존 인라인 스크립트의 change 처리 유지', html.includes("regionSelect.addEventListener('change',event=>{") && html.includes("officeSelect.addEventListener('change',()=>loadSchools(true));"));

console.log('PASS v2.02.42 region-finder map — ' + passed + ' assertions');
