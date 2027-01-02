'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 전보 급지 표시 UI · 부산 2025 연결 · 3단계 열람 규칙 정적 계약.
 *   ① data/transfer-tiers-v1.json — 부산 2025 별표3 297교(가53·나103·다99·라42) · 미연결 1(가산초) · 규정 메타
 *   ② Edge 공유 모듈 — transfer-tiers-v1.mjs 신규(Lv.1+) · promotion-extended [2,3] · remote-school-designations [2,3]
 *   ③ 클라이언트 transfer-tier-v1.js — 서버 게이트 transfer_tiers · 메모리 전용 · accessLevel>=1 가드
 *   ④ 3단계 열람 규칙 — 비회원/Lv.0 없음 · Lv.1 급지만 · Lv.2 이상 둘 다 (기본카드·상세·추천피드·교육지원청 피드)
 *   ⑤ 캐시 키 20270101-tiers2 · Edge 패치 초안·병합 스크립트·스키마 문서 존재
 *   ⑥ 명주초·유천초 공개 문구 0
 *   ⑦ v2.02.45b 7가지 UI 수정 — 배치(공시가격 하단)·해당 없음 숨김·개인별 문구 삭제·전보 규정 인라인 링크 삭제·
 *      급지 상자 버튼+팝오버·2026년 기준 라벨 삭제·최하단 공통 안내문
 * 브라우저 실측은 tests/v20270101-transfer-tiers-browser.cjs.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); assert.ok(cond, name); } passed += 1; };

const KEY = '20270101-tiers2';
// v2.02.45c(2027-01-02): transfer-tier-v1.js만 「자료 없는 학교도 전보 급지 행을 표시」로 고쳐 별도 키로 올렸다.
// v2.02.47 후보(석담님 2027-01-02 12:53·12:55 지시): 빈 값 문구를 「확인된 자료 없음」→「미확인」으로 줄여 transfer-tier-v1.js 키를 다시 올렸다.
const TT_KEY = '20270102-tierlabel1';
const TT = JSON.parse(read('data/transfer-tiers-v1.json'));
const DIR = JSON.parse(read('data/public-compare-school-directory-v1.json')).rows;
const dirById = new Map(DIR.map((r) => [r[0], r]));
const EXT = JSON.parse(read('data/promotion-designation-extended-v1.json'));

// ── 1. 데이터 ──────────────────────────────────────────────────────────────────
{
  check('data: schema beagu.transfer-tiers.v1 · count 5668 (35,592행 정규화 후보)', TT.schema === 'beagu.transfer-tiers.v1' && TT.count === 5668 && Object.keys(TT.schools).length === 5668, [TT.schema, TT.count]);
  check('data: years [2023,2024,2025,2026,2027] · 2027 현행 값 아님 문구', JSON.stringify(TT.years) === '[2023,2024,2025,2026,2027]' && /2027학년도 현행 값이 아니다/.test(TT.basis));
  check('data: visibility Lv.1 이상 · 비회원·Lv.0 비공개', /Lv\.1 이상/.test(TT.visibility) && /Lv\.0/.test(TT.visibility));
  check('data: 승진가산점·도서벽지와 별개 명시', /승진가산점/.test(TT.basis) && /별개|다른 제도/.test(TT.basis) && /도서·벽지/.test(TT.basis));
  const grade = {};
  for (const rec of Object.values(TT.schools)) for (const e of rec.entries) if (e.source_region === '부산' && e.school_year === 2025) grade[e.tier] = (grade[e.tier] || 0) + 1;
  check('data: 부산 2025 가53·나103·다99·라42 (연결 297, 후보에서도 보존)', grade['가'] === 53 && grade['나'] === 103 && grade['다'] === 99 && grade['라'] === 42 && Object.keys(grade).length === 4, grade);
  const cov = TT.coverage['부산']['2025'];
  check('coverage: matched 297 · unmatched 1 · grade_count 일치', cov.matched === 297 && cov.unmatched === 1 && cov.grade_count['가'] === 53 && cov.grade_count['나'] === 103 && cov.grade_count['다'] === 99 && cov.grade_count['라'] === 42, cov);
  const gasan = TT.unmatched.find((u) => u.name === '가산초등학교' && u.school_year === 2025);
  check('unmatched: 57건(기존 12 + 신규 45) · 가산초등학교(부산2025 라)는 학교로 넣지 않음', TT.unmatched.length === 57 && !!gasan && gasan.tier === '라' && gasan.school_year === 2025 && gasan.mapping_status === 'unmatched' && !Object.values(TT.schools).some((s) => s.name === '가산초등학교' && s.region === '부산'));
  check('schools: 모든 id·이름이 공개 명부와 정확 일치(5611)', Object.entries(TT.schools).every(([id, rec]) => dirById.get(id) && dirById.get(id)[1] === rec.name && dirById.get(id)[2] === rec.region && dirById.get(id)[3] === rec.office));
  const busan2025 = []; for (const rec of Object.values(TT.schools)) for (const e of rec.entries) if (e.source_region === '부산' && e.school_year === 2025) busan2025.push(e);
  check('schools: 부산 2025 entries 297건 · 별표3·근거 url·record_id·source_title 포함', busan2025.length === 297 && busan2025.every((e) => e.source_section === '제7조·별표3' && e.source_title === '2025학년도 유·초등교원 인사관리세부기준' && /^https:\/\/www\.pen\.go\.kr\//.test(e.source_url) && /^[a-f0-9]{32}$/.test(e.record_id) && Number.isInteger(e.source_pdf_page) && e.scope === 'local' && e.tier_text === e.tier + '급지'));
  const reg = TT.regulations['부산'];
  check('regulations.부산.transfer: 2027 공식 원문 · max_years_by_tier(가4·나4·다3·라3)·status verified_official', !!reg && !!reg.transfer && reg.transfer.title === '2027학년도 유·초등교원 인사관리세부기준' && /^https:\/\/www\.pen\.go\.kr\/.+\.pdf$/.test(reg.transfer.url) && JSON.stringify(reg.transfer.max_years_by_tier) === JSON.stringify({ '가': 4, '나': 4, '다': 3, '라': 3 }) && reg.transfer.effective_year === 2027 && reg.transfer.status === 'verified_official');
  check('regulations.부산.promotion: 2027 승진규정 원문 verified_official', !!reg.promotion && reg.promotion.status === 'verified_official' && /^https:\/\/www\.pen\.go\.kr\//.test(reg.promotion.url));
  check('data: 규정은 17개 시도+국가 공통 · 세종 전보 규정 verified_official · 나머지 16시도는 바이럴/verified 또는 후보', Object.keys(TT.regulations).length === 18 && !!TT.regulations['세종'].transfer && TT.regulations['세종'].transfer.status === 'verified_official' && !!TT.regulations._national && Object.keys(TT.regulations).filter((k) => k !== '_national' && TT.regulations[k].transfer).length === 17);
  check('data: 전보 급지 tier 값에 승진가산점·연구학교·교육실습 혼입 0 (강원·경남 원문의 벽지·준벽지 급지 라벨은 원문 표기 그대로)', !Object.values(TT.schools).some((rec) => rec.entries.some((e) => /승진|연구학교|교육실습/.test(String(e.tier_text || e.tier) + ''))));
  check('data: scope 범례·coverage·unmatched 최상위 키 보존', !!TT.scope_legend && !!TT.scope_legend.local && !!TT.coverage['강원']['2027'] && Array.isArray(TT.unmatched));
}

// ── 2. Edge 공유 모듈 ────────────────────────────────────────────────────────────
function loadMjs(src, names) {
  const mod = { exports: {} };
  const code = src.replace(/export const /g, 'const ').replace(/export function /g, 'function ') + '\nmodule.exports={' + names.join(',') + '};';
  vm.runInNewContext(code, { module: mod });
  return mod.exports;
}
{
  const ttSrc = read('supabase/functions/_shared/transfer-tiers-v1.mjs');
  check('mjs: TRANSFER_TIERS_V1 · projectTransferTiersV1/ForIds export', /export const TRANSFER_TIERS_V1=Object\.freeze\(/.test(ttSrc) && /export function projectTransferTiersV1\(tier\)/.test(ttSrc) && /export function projectTransferTiersForIds\(tier,ids\)/.test(ttSrc));
  check('mjs: Lv.1+ 게이트([1,2,3]) · Lv.0·비회원 빈 객체', ttSrc.includes('if(![1,2,3].includes(Number(tier)))return {schools:{},count:0,regulations:{},coverage:{},years:[]};') && ttSrc.includes("if(![1,2,3].includes(Number(tier))||!Array.isArray(ids))return {};"));
  const m = loadMjs(ttSrc, ['TRANSFER_TIERS_V1', 'projectTransferTiersV1', 'projectTransferTiersForIds']);
  check('mjs: 데이터 = JSON (5668교)', m.TRANSFER_TIERS_V1.count === 5668 && Object.keys(m.TRANSFER_TIERS_V1.schools).length === 5668 && JSON.stringify(m.TRANSFER_TIERS_V1.regulations) === JSON.stringify(TT.regulations));
  check('mjs: tier 0/null → 빈 객체 · tier 1/"1" → 5668교 · tier2 → 5668교', m.projectTransferTiersV1(0).count === 0 && Object.keys(m.projectTransferTiersV1(null).schools).length === 0 && m.projectTransferTiersV1(1).count === 5668 && m.projectTransferTiersV1('1').count === 5668 && m.projectTransferTiersV1(2).count === 5668);
  const one = Object.keys(TT.schools)[0];
  check('mjs: ForIds tier0 {} · tier1 요청 학교만', Object.keys(m.projectTransferTiersForIds(0, [one])).length === 0 && Object.keys(m.projectTransferTiersForIds(1, [one, 'NOPE123'])).join() === one);

  const extSrc = read('supabase/functions/_shared/promotion-designation-extended-v1.mjs');
  check('mjs(promotion extended): 게이트 [2,3] (Lv.1 제외)', extSrc.includes('if(![2,3].includes(Number(tier)))return {schools:{},count:0};') && extSrc.includes('if(![2,3].includes(Number(tier))||!Array.isArray(ids))return {};') && !extSrc.includes('[1,2,3]'));
  const em = loadMjs(extSrc, ['PROMOTION_EXTENDED_V1', 'projectPromotionExtendedV1', 'projectPromotionExtendedForIds']);
  check('mjs(promotion extended): tier1 빈 객체 · tier2 729교', em.projectPromotionExtendedV1(1).count === 0 && em.projectPromotionExtendedV1(2).count === 729 && Object.keys(em.projectPromotionExtendedForIds(1, ['7130106'])).length === 0 && Object.keys(em.projectPromotionExtendedForIds(2, ['7130106'])).length === 1);

  const rsrc = read('supabase/functions/_shared/remote-school-designations-2026.mjs');
  check('mjs(remote designations): Lv.2+ 만([2,3]) — Lv.0·Lv.1 빈 객체', rsrc.includes('if(![2,3].includes(Number(tier))||!Array.isArray(ids))return {};') && rsrc.includes('[2,3].includes(Number(tier))?Object.keys(designationMap):[]'), );
  const rm = loadMjs(rsrc, ['projectRemoteSchoolDesignations2026', 'approvedRemoteSchoolIds2026']);
  const anyId = Object.keys(JSON.parse(rsrc.match(/const designationMap=Object\.freeze\((\{[\s\S]*?\})\);/)[1]))[0];
  check('mjs(remote designations): tier0/1 빈 객체 · tier2 포함 · approved ids tier1 0 / tier2 323', Object.keys(rm.projectRemoteSchoolDesignations2026([anyId], 0)).length === 0 && Object.keys(rm.projectRemoteSchoolDesignations2026([anyId], 1)).length === 0 && Object.keys(rm.projectRemoteSchoolDesignations2026([anyId], 2).remoteSchoolDesignations2026).length === 1 && rm.approvedRemoteSchoolIds2026(1).length === 0 && rm.approvedRemoteSchoolIds2026(2).length === 323);
  check('EXT 729교 데이터 유지(충북·대구·광주 153교 병합)', EXT.count === 729);
}

// ── 3. 클라이언트 모듈 (VM 실행) ─────────────────────────────────────────────────
(async () => {
  const js = read('js/transfer-tier-v1.js');
  check('client: action transfer_tiers · X-Beagu-Session · 엔드포인트 fallback', js.includes("action:'transfer_tiers'") && js.includes("'X-Beagu-Session':t") && js.includes("'https://snvzwrexuqavnfvzgxqj.supabase.co'"));
  check('client: 저장소·캐시 저장 없음(메모리 전용)', !/localStorage\.setItem|sessionStorage\.setItem|indexedDB/i.test(js) && js.includes("root.localStorage.getItem(LEVEL_KEY)") && !js.includes('sessionStorage'));
  check('client: 로그아웃·등급 하락·pagehide·저장소·숨김 때 초기화', ['beagu:level-state-change', 'beagu:participation-logged-out', 'beagu:challenge-access-revoked'].every((e) => js.includes("'" + e + "'")) && js.includes("root.addEventListener('pagehide',clear)") && js.includes("root.addEventListener('storage'") && js.includes("visibilitychange"));
  check('client: accessLevel>=1 카드만 장식 · Lv.0 가드', js.includes('if(level<1||!id)return false;') && js.includes("card.dataset?.accessLevel") && js.includes("card.dataset?.schoolId"));
  check('client: 별도 「전보 급지」 행 · 칩 📍 급지 · 연도 · 규정 링크는 실제 http(s) url 일 때만', js.includes("label.textContent='전보 급지'") && js.includes("'📍 '+tierTextFor(entry)+' · '+String(entry.school_year||'')") && js.includes('function validUrl(u){return typeof u===\'string\'&&/^https?:\\/\\/\\S+$/.test(u);}') && js.includes('function regHref(reg)') && js.includes("if(!reg||!href||!regVerified(reg))return null;"));
  check('client: 툴팁에 학년도 기준·2027 현행 값 아님·별개 제도', js.includes("'학년도 기준이며 2027학년도 현행 값이 아님'") && js.includes("'도서·벽지·승진가산점과 별개의 전보 제도'"));
  check('client: 승진가산점 행(promotion)에는 섞지 않음 — 별도 행을 promotion 앞에 삽입', js.includes("promoRow.parentNode.insertBefore(row,promoRow)") && js.includes("beagu-transfer-tier-meta"));
  check('client: BeaguTransferTier 노출 · transfer-tiers 이벤트', js.includes('root.BeaguTransferTier=Object.freeze(') && js.includes("new CustomEvent('beagu:transfer-tiers'"));
  // v2.02.45b 7가지 수정 — ① 배치 ④ 인라인 링크 삭제 ⑤ 급지 상자 버튼·팝오버
  check('client ①: 전보 급지 행은 행정동 공시가격 바로 아래(order:6) — 승진 가산점(order:7) 앞', js.includes('.beagu-transfer-tier-meta{order:6!important}') && js.includes('promoRow.parentNode.insertBefore(row,promoRow)'));
  check('client ④: 카드·피드에 「전보 규정 →」 인라인 링크 없음(규정 링크는 팝오버 안에만)', !js.includes('beagu-transfer-tier-regulation') && !js.includes("makeLink(doc,rec.region,'transfer'") && js.includes("'전보 규정 원문 보기 →'"));
  check('client ⑤: 급지 상자는 <button> — data-beagu-transfer-tier-badge·school·aria-haspopup=dialog', js.includes("const b=doc.createElement('button');b.type='button';") && js.includes('b.dataset.beaguTransferTierBadge=') && js.includes('b.dataset.beaguTransferTierSchool=') && js.includes("b.setAttribute('aria-haspopup','dialog')"));
  check('client ⑤: 팝오버 내용 — 시도·기준학년도·등급명·2027 현행 값 아님·별개 제도·근거·규정 title·max_years_by_tier·URL', ['[\'시도\',region', '[\'기준학년도\'', '[\'급지\'', '2027학년도 현행 값이 아닙니다.', '도서·벽지·승진가산점과 별개의 전보 제도입니다.', '근거: ', 'reg.max_years_by_tier', '급지별 최대 근무연한: ', 'validUrl(reg.url)?reg.url:(validUrl(reg.source_url)?reg.source_url:\'\')', "setAttribute('role','dialog')"].every((s) => js.includes(s)));
  check('client ⑤: Esc·바깥 클릭·닫기 버튼으로 닫힘 · 권한 하락 시 닫고 제거', js.includes("e.key==='Escape'") && js.includes('if(e.target===backdrop)closePopover(true)') && js.includes("close.addEventListener('click'") && js.includes('function clear(){\n closePopover(false);') && js.includes("backdrop.dataset.beaguTransferTier='popover'"));
  check('client ⑤: 급지 상자 클릭 위임(Lv.1+ 로드 상태에서만) · 같은 버튼 다시 누르면 닫힘', js.includes("addEventListener('click',onTriggerClick,true)") && js.includes('if(!isLoaded())return;') && js.includes('if(popover&&popover.anchor===a){closePopover(true);return;}'));
  // v2.02.45b(추가 예방): tier_text · scope_label 다중 entry · 규정 status 필터
  check('client(추가 예방 1): tier_text 우선 · 없을 때만 tier+급지 폴백', js.includes('function tierTextFor(entry)') && js.includes("const raw=typeof entry.tier_text==='string'?entry.tier_text.trim():'';") && js.includes("return tier?tier+'급지':'';") && js.includes("entry?'📍 '+tierTextFor(entry)+' · '"));
  check('client(추가 예방 1): latestEntries — 최신 학년도 전체 entry · local 우선 대표 · province 폴백', js.includes('function latestEntries(rec)') && js.includes("function latestEntry(rec){const list=latestEntries(rec);return list.find(e=>e&&e.scope==='local')||list[0]||null;}") && js.includes("same.sort((a,b)=>(a.scope==='local'?0:1)-(b.scope==='local'?0:1))") && js.includes('function scopeName(rec,entry)') && js.includes('entry.scope_label') && js.includes('scope_legend') && js.includes('beagu-transfer-popover-scope'));
  check('client(추가 예방 2): 규정 status — verified_official 만 공식 원문 링크 활성 · 비확정은 참고 링크/상태 안내', js.includes('function regVerified(reg)') && js.includes("if(s)return s==='verified_official';return true;") && js.includes('REG_STATUS_LABEL') && js.includes('posted_unverified') && js.includes('cited_or_past') && js.includes('registry_reference') && js.includes("verified?'전보 규정 원문 보기 →':'참고 링크(공식 원문 확정 전) →'") && js.includes('regReference'));

  const TOKEN = 'b'.repeat(64);
  const win = { document: { hidden: false, addEventListener() {}, querySelectorAll() { return []; } }, localStorage: { getItem(k) { return k === 'beagu-level-session-v1' ? TOKEN : ''; } }, addEventListener() {}, dispatchEvent() {} };
  let fetchBody = null, fetchAction = null;
  const sandbox = { window: win, document: win.document, CustomEvent: function CustomEvent(n, i) { this.name = n; this.detail = i && i.detail; }, fetch: async (url, opts) => { fetchBody = JSON.parse(opts.body); fetchAction = opts.headers['X-Beagu-Session']; return { ok: true, json: async () => ({ schools: TT.schools, regulations: TT.regulations, count: TT.count, years: TT.years }) }; }, console };
  vm.runInNewContext(js, sandbox);
  const H = win.BeaguTransferTier;
  check('client VM: 초기 미로딩 · count 0', !!H && H.isLoaded() === false && H.count === 0);
  const ok = await H.load(TOKEN);
  check('client VM: load(token) → transfer_tiers 요청 · 세션 헤더 · 5668교', ok === true && fetchBody && fetchBody.action === 'transfer_tiers' && fetchAction === TOKEN && H.isLoaded() && H.count === 5668);
  const sampleId = Object.keys(TT.schools).find((id) => H.latestEntry(TT.schools[id])?.tier_text === '가급지' && H.latestEntry(TT.schools[id])?.school_year === 2027);
  const lab = H.badges(sampleId);
  check('client VM: 가급지 학교 배지 [📍 가급지 · 2027]', JSON.stringify(lab) === JSON.stringify(['📍 가급지 · 2027']), lab);
  check('client VM: titleFor — 학년도·급지·근거·PDF쪽·현행값 아님', /2027학년도 부산 초등교사 전보 급지 — 가급지/.test(H.titleFor(H.get(sampleId), H.latestEntry(H.get(sampleId)))) && /제7조·제8조·별표3/.test(H.titleFor(H.get(sampleId), H.latestEntry(H.get(sampleId)))) && /2027학년도 현행 값이 아님/.test(H.titleFor(H.get(sampleId), H.latestEntry(H.get(sampleId)))));
  check('client VM: regulation(부산, transfer/promotion) url · 세종 transfer 신규 규정', H.regulation('부산', 'transfer')?.url === TT.regulations['부산'].transfer.url && H.regulation('부산', 'promotion')?.url === TT.regulations['부산'].promotion.url && H.regulation('세종', 'transfer')?.url === TT.regulations['세종'].transfer.url);
  check('client VM: regLink(부산, transfer) → 전보 규정 → · 후보(울산)는 비활성 null', H.regLink('부산', 'transfer')?.label === '전보 규정 →' && H.regLink('울산', 'transfer') === null && H.regLink('서울', 'transfer')?.verified === true);
  check('client VM: 없는 학교 → 빈 배지·get null', H.get('NOPE000') === null && H.badges('NOPE000').length === 0);
  H.clear();
  check('client VM: clear() → 미로딩', H.isLoaded() === false && H.count === 0);
  // v2.02.45b(추가 예방): 대량 후보 데이터 모양(tier_text·scope_label·status) VM 실측
  const CAND = {
    schools: {
      CAND001: { name: '춘천초', region: '강원', office: '춘천교육지원청', entries: [
        { tier: '일반지', tier_text: '일반지', school_year: 2027, scope: 'province', scope_label: '도교육청 관외전보 근무지경력점 급지', source_title: '강원 규정', source_section: '별표2', source_region: '강원' },
        { tier: '1지구', tier_text: '1지구', school_year: 2027, scope: 'local', scope_label: '춘천교육지원청 관내전보 학교 인사지구', source_title: '춘천 지침', source_section: '별표1', source_region: '강원' },
        { tier: '예전', tier_text: '예전급지', school_year: 2025, scope: 'local', scope_label: '옛 기준', source_title: '옛 규정', source_region: '강원' }
      ] },
      CAND002: { name: '인천초', region: '인천', office: '북부교육지원청', entries: [
        { tier: 'Ⅰ구역', tier_text: 'Ⅰ구역', school_year: 2027, scope: 'province', scope_label: '시도 인사구역(관내 학교급지 아님)', source_region: '인천' }
      ] },
      CAND003: { name: '광주초', region: '광주', office: '서부교육지원청', entries: [
        { tier: '동-1', tier_text: '동-1 학교군', school_year: 2027, scope: 'school_group', scope_label: '전보 희망학교 선택용 학교군(급지 아님)', source_region: '광주' }
      ] },
      CAND004: { name: '가평초', region: '경기', office: '가평교육지원청', entries: [
        { tier: '나', school_year: 2027, scope: 'local', scope_label: '관내 급지', source_region: '경기' }
      ] }
    },
    regulations: {
      강원: { transfer: { status: 'verified_official', title: '강원 전보 규정', url: 'https://example.go.kr/gw-transfer.pdf', source_url: 'https://example.go.kr/gw-transfer.pdf' }, promotion: { status: 'verified_official', title: '강원 승진 규정 원문(공식)', url: 'https://example.go.kr/gw-promo.pdf' } },
      경기: { transfer: { status: 'verified_official', title: '경기 전보', url: 'https://example.go.kr/gg-transfer.pdf' }, promotion: { status: 'cited_or_past', url: 'https://example.go.kr/gg-old.pdf' } },
      인천: { promotion: { status: 'posted_unverified', url: 'https://example.go.kr/ic-post' } },
      광주: { promotion: { status: 'registry_reference', title: '2025.8.25 개정 가산점 평정기준', url: 'https://example.go.kr/gj-registry' } },
      충북: { transfer: { status: 'candidate_unverified', title: '충북 후보', url: 'https://example.go.kr/cb-candidate.pdf' } }
    },
    scope_legend: { province: '관외(시·도 단위) 전보용', local: '관내(교육지원청별) 전보용', school_group: '학교군(광주)' },
    count: 4, years: [2025, 2027]
  };
  const win2 = { document: { hidden: false, addEventListener() {}, querySelectorAll() { return []; } }, localStorage: { getItem(k) { return k === 'beagu-level-session-v1' ? TOKEN : ''; } }, addEventListener() {}, dispatchEvent() {} };
  const sandbox2 = { window: win2, document: win2.document, CustomEvent: function CustomEvent(n, i) { this.name = n; this.detail = i && i.detail; }, fetch: async (url, opts) => ({ ok: true, json: async () => CAND }), console };
  vm.runInNewContext(js, sandbox2);
  const H2 = win2.BeaguTransferTier;
  await H2.load(TOKEN);
  const rec1 = H2.get('CAND001');
  check('VM(추가 예방 1): 최신 학년도 2 entry(관외 먼저·관내 나중) → 대표는 local, labelFor 는 tier_text 그대로', H2.latestEntries(rec1).length === 2 && H2.latestEntry(rec1).scope === 'local' && H2.labelFor(H2.latestEntry(rec1)) === '📍 1지구 · 2027' && H2.badges('CAND001')[0] === '📍 1지구 · 2027', { entry: H2.latestEntry(rec1), badge: H2.badges('CAND001') });
  check('VM(추가 예방 1): scope_label 모두 local·province · 2025 옛 entry 는 제외', H2.latestEntries(rec1).length === 2 && H2.latestEntries(rec1)[0].scope_label === '춘천교육지원청 관내전보 학교 인사지구' && H2.latestEntries(rec1)[1].scope_label === '도교육청 관외전보 근무지경력점 급지' && H2.latestEntries(rec1).every(e => e.school_year === 2027), H2.latestEntries(rec1).map(e => [e.school_year, e.scope, e.scope_label]));
  check('VM(추가 예방 1): Ⅰ구역·동-1 학교군·tier_text 없는 경우 — 급지급지/구역급지 없음', H2.labelFor(H2.latestEntry(H2.get('CAND002'))) === '📍 Ⅰ구역 · 2027' && H2.labelFor(H2.latestEntry(H2.get('CAND003'))) === '📍 동-1 학교군 · 2027' && H2.labelFor(H2.latestEntry(H2.get('CAND004'))) === '📍 나급지 · 2027', [H2.badges('CAND002'), H2.badges('CAND003'), H2.badges('CAND004')]);
  check('VM(추가 예방 1): titleFor — tier_text·scope_label 포함', /2027학년도 강원 초등교사 전보 급지 — 1지구/.test(H2.titleFor(rec1, H2.latestEntry(rec1))) && /춘천교육지원청 관내전보 학교 인사지구/.test(H2.titleFor(rec1, H2.latestEntry(rec1))));
  check('VM(추가 예방 2): promotion verified_official 만 활성 링크 · 나머지 status 는 null + 참고 상태 라벨', H2.regLink('강원', 'promotion')?.label === '승진 규정 →' && H2.regLink('강원', 'promotion')?.verified === true && H2.regLink('경기', 'promotion') === null && H2.regLink('인천', 'promotion') === null && H2.regLink('광주', 'promotion') === null && H2.regReference('경기', 'promotion')?.verified === false && H2.regReference('경기', 'promotion')?.statusLabel === '타 문서 인용 · 과거 자료' && H2.regReference('인천', 'promotion')?.statusLabel === '게시 확인 · 본문 미확인' && H2.regReference('광주', 'promotion')?.statusLabel === '규정 목록 참고 링크');
  check('VM(추가 예방 2): transfer verified_official 활성 · candidate_unverified 는 참고(미확인)로 구분', H2.regLink('강원', 'transfer')?.label === '전보 규정 →' && H2.regLink('충북', 'transfer') === null && H2.regReference('충북', 'transfer')?.verified === false && H2.regReference('충북', 'transfer')?.statusLabel === '후보 자료 · 원문 미확인');
  H2.clear();
})();

// ── 4. 3단계 열람 규칙 (정적) ────────────────────────────────────────────────────
{
  const card = read('js/school-search-card-v1.js');
  check('기본카드: 승진 가산점 행은 Lv.2 이상만 — 그 아래는 🔒 LV.2 잠금만', card.includes("if(level<2){\n   promotion.append(lockedValue('glory-fact-value glory-context-value','🔒 LV.2','승진 가산점 · 레벨 2 인증 후 열람'));") && /if\(level<2\)\{\s*promotion\.append\(lockedValue/.test(card));
  check('기본카드: 승진 가산점 정렬·주요값은 Lv.2 미만에서 반환', card.includes("if(level<2&&key==='promotion_designation')return;"));
  check('기본카드: createCard 가 승진 확장·전보 급지 장식 호출', card.includes('window.BeaguPromotionExtended?.decorateCard?.(card)') && card.includes('window.BeaguTransferTier?.decorateCard?.(card)'));
  check('기본카드: 승진 지정 지정태그는 level<2 블록 밖(level>=2 분기 안)에서만', card.indexOf("if(level<2){") < card.indexOf('const designation=promotionDesignation2026(school?.school_id)'));
  // v2.02.45b 7가지 수정 — ②해당 없음 ③문구 삭제 ⑥2026년 기준 ⑦최하단 안내문
  check('기본카드 ③: 「개인별 가산점 인정 기준은 교육청에 확인하세요.」 문구 삭제', !card.includes('개인별 가산점 인정 기준은 교육청에 확인하세요.') && !card.includes("el('small','glory-context-note'"));
  check('기본카드 ⑥: 학생 수 정렬 라벨에 기준연도(2026년 기준) 없음 · 2026년 기준 문자열 0', !card.includes("student_reference_year+'년 기준") && !card.includes('2026년 기준') && card.includes("label='학생 수';value=numeric(school.student_count,'')"));
  check('기본카드 ⑦: 가장 하단 공통 안내문 — survey-limit 뒤에 append', card.includes("const COMMON_NOTICE_TEXT='내용이 잘못되었을 수도 있으니 정확한 내용은 해당 교육청에서 확인하세요.'") && card.includes("el('p','beagu-card-common-notice',COMMON_NOTICE_TEXT)") && card.indexOf("el('p','beagu-survey-limit'") < card.indexOf("card.append(commonNotice)"));

  const ext = read('js/promotion-designation-extended-v1.js');
  check('승진 확장 클라이언트: accessLevel>=2 만 · Lv.2 이상 주석', ext.includes('if(level<2||!id)return false;') && /Lv\.2 이상 회원 전용/.test(ext) && !ext.includes('if(level<1||!id)return false;'));
  // v2.02.45b ②: 확정 배지가 있으면 placeholder(「해당 없음」) 숨김
  check('기본카드 ②: 승진 확장 배지가 있으면 placeholder 숨김(ext 모듈)', ext.includes('if(ph)ph.hidden=true;') && ext.includes("ph.textContent==='확인 중'") && ext.includes("ph.textContent='해당 없음'"));

  const rows = read('js/beagu-home-topic-rows-v1.js');
  check('주제 행: school-promotion-points 는 level>=2 만', rows.includes('if(level>=2&&promotionEntries.length){'));
  check('주제 행: school-promotion-extended/research/practicum 은 level>=2 만 · 문구 Lv.2', rows.includes('if(level>=2&&args.promotionExtended&&typeof args.promotionExtended===\'object\'){') && rows.includes('Lv.2 이상 회원부터 볼 수 있어요.') && !rows.slice(rows.indexOf("if(level>=2&&args.promotionExtended"), rows.indexOf('// v2.02.45(석담님 2027-01-01 22:50 지시): Lv.1 이상 전용 — 전보 급지')).includes('Lv.1 이상 회원부터'));
  check('주제 행: school-transfer-tier 전보급지별 학교 + 급지별 행 — level>=1 만', rows.includes('if(level>=1&&args.transferTiers&&typeof args.transferTiers===\'object\'){') && rows.includes("id:'school-transfer-tier',order:51.5,title:'전보급지별 학교'") && rows.includes("id:'school-transfer-tier-'+tier"));
  check('주제 행: mixPromotion 은 Lv.2 미만 즉시 반환 · 전보급지 행은 섞지 않음', rows.includes('if(level<2)return entries;') && rows.includes("/^school-transfer-tier/.test(topicId)"));
  check('주제 행: 전보급지 설명에 2027 현행 값 아님·Lv.1 이상·별개 제도', rows.includes('전보 급지는 도서·벽지·승진가산점과 다른 제도이고') && rows.includes('2027학년도 현행 값이 아니에요') && rows.includes('Lv.1 이상 회원부터 볼 수 있어요.'));

  const pd = read('js/personal-discovery-ui-v1.js');
  check('추천피드: decoratePromotion 은 level<2 미반환 · mixPromotionRows level<2 차단', pd.includes('if(!row?.id||level<2)return card;') && pd.includes("if(level<2||filter!=='all'||root.BeaguHomeTopicRows?.isActive())return list;"));
  check('추천피드: decorateTransfer(Lv.1+) · mixTransferRows · transfer_tiers 적재', pd.includes('function decorateTransfer(card,row)') && pd.includes('function mixTransferRows(list)') && pd.includes('if(level>=1&&root.BeaguTransferTier)') && pd.includes("root.addEventListener('beagu:transfer-tiers'"));
  check('추천피드: 승진 확장 적재는 level>=2 만 · 이벤트도 level>=2', pd.includes('if(level>=2&&root.BeaguPromotionExtended)') && pd.includes('currentInput.promotionExtended=level>=2&&root.BeaguPromotionExtended?.isLoaded?.()'));
  check('추천피드: currentInput.transferTiers 가 주제 행 args 로 전달', pd.includes('currentInput={directory,basics,historyIndex,honors:awardIndex,likeRanking,promotionExtended,transferTiers}') && pd.includes('protectedMatches:protectedRows.matches,promotionExtended,transferTiers}'));

  const ls = read('js/level-search.js');
  check('검색(Lv.1): 승진 가산점 정렬 min 2 (그룹·전국·지역)', ls.includes('["promotion_designation","승진 가산점",2]') && ls.includes('promotion_designation:2') && !ls.includes('promotion_designation:0') && !ls.includes('promotion_designation:1'));
  check('검색(Lv.1): paintRemoteSchoolDesignation viewerTier!==2 차단', ls.includes("if(viewerTier!==2)return;") && ls.indexOf('if(viewerTier!==2)return;') < ls.indexOf("const local=window.BeaguSchoolSearchCard?.promotionDesignation2026"));
  check('검색(Lv.1): loadPromotionExtended viewerTier<2 차단 · loadTransferTiers viewerTier<1 차단', ls.includes('if(!helper||viewerTier<2||!session)return;') && ls.includes('function loadTransferTiers()') && ls.includes('if(!helper||viewerTier<1||!session)return;') && ls.includes("window.addEventListener('beagu:transfer-tiers',()=>window.BeaguTransferTier?.decorateCards?.(document));"));
  // v2.02.45b ②해당 없음 숨김 ⑥2026년 기준 라벨 삭제 ③개인별 문구 삭제
  check('검색(Lv.1) ②: 확정 배지(🔬/🎓)가 있으면 「해당 없음」 숨김 — 없을 때만 표시', ls.includes("const hasExtended=!!(tags&&tags.querySelector('[data-beagu-promotion-extended]'));") && ls.includes("if(value||hasExtended){placeholder.hidden=true;placeholder.textContent='';}") && ls.includes("else{placeholder.hidden=false;placeholder.textContent=failed&&!local?'조회 실패':'해당 없음';}"));
  check('검색(Lv.1) ⑥: 2026년 기준 라벨 삭제(2026 값은 제거, 이전 연도만 year+년 기준)', ls.includes("if(year===2026){if(source&&typeof source.remove==='function')source.remove();}") && !ls.includes("'2026년 기준'") && ls.includes("known?year+'년 기준':'기준연도 미확인'") && ls.includes('if(item.dataset)item.dataset.factYear=') && !ls.includes('개인별 인정 기준은 교육청에 확인하세요.'));

  const report = read('school-report.html');
  check('상세: 「전보 급지」 항목 (Lv.1+) · 승진 가산점 참고는 Lv.2 만', report.includes("label:'전보 급지'") && report.includes("if(state.tier<1)return {value:'🔒 LV.1'") && report.includes("let promoValue='🔒 LV.2';") && report.includes('if(state.tier>=2){'));
  check('상세: 승진 확장 적재 tier>=2 · 전보 적재 tier>=1 · 이벤트', report.includes('if(state.tier>=2&&state.authToken&&extHelper&&!extHelper.isLoaded?.()){') && report.includes('if(state.tier>=1&&state.authToken&&ttHelper&&!ttHelper.isLoaded?.()){') && report.includes("window.addEventListener('beagu:transfer-tiers',()=>{if(state.school&&state.tier>=1)renderReportReferenceFacts();});") && report.includes("window.addEventListener('beagu:promotion-extended',()=>{if(state.school&&state.tier>=2)renderReportReferenceFacts();});"));
  check('상세: 규정 링크는 reportPromotionReference(tier>=2) · verified_official 만 공식 링크 · 비확정은 참고 안내', report.includes('function reportPromotionReference(){') && report.includes("if(state.tier<2)return {link:null,note:'',reference:null};") && report.includes("helper.regReference?.(region,'promotion')") && report.includes('if(info.verified&&info.href)') && report.includes('reference:info.href?{href:info.href,title:info.title,statusLabel:info.statusLabel}:null') && report.includes("a.className='report-reference-link report-reference-link-reference'") && report.includes('공식 원문 확정 전 참고 자료'));
  // v2.02.45b 7가지 수정(상세조회)
  check('상세 ①: 참고정보 순서 — 0904 참여율→행정동 공시가격→전보 급지→승진 가산점 참고 · 2열 고정', report.includes("const fieldOrder=['0904 참여율','행정동 공시가격','전보 급지','승진 가산점 참고'];") && report.includes('#reportReferenceFacts .report-reference-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}') && report.includes('#reportReferenceFacts .report-reference-item:last-child{grid-column:auto!important}'));
  check('상세 ③④: 개인별 인정 여부 문구 삭제 · 인라인 「전보 규정 →」 링크 삭제', !report.includes('개인별 인정 여부는 교육청 확인 필요') && !report.includes('transfer.link') && !report.includes("regLink?.(region,'transfer')"));
  check('상세 ⑤: 전보 급지 값은 <button>(report-reference-value beagu-transfer-tier-trigger) + trigger 데이터', report.includes("button.className='report-reference-value beagu-transfer-tier-trigger'") && report.includes('button.dataset.beaguTransferTierBadge=String(item.trigger.badge') && report.includes('button.dataset.beaguTransferTierSchool=String(item.trigger.schoolId') && report.includes("button.setAttribute('aria-haspopup','dialog')") && report.includes("trigger:{schoolId:String(schoolId||''),badge:"));
  check('상세 ⑥: 2026년 기준 라벨 없음', !report.includes('2026년 기준'));
  check('상세 ⑦: #reportSchoolBasics 최하단(hero-foot 뒤) 공통 안내문', report.includes('id="reportCommonNotice"') && report.includes('내용이 잘못되었을 수도 있으니 정확한 내용은 해당 교육청에서 확인하세요.') && report.indexOf('class="hero-foot"') > 0 && report.indexOf('id="reportCommonNotice"') > report.indexOf('class="hero-foot"'));

  const rp = read('js/region-personal-feed-v1.js');
  check('지역(교육지원청) 피드: 승진 가산점 정렬 Lv.2 (전국·지역 범위)', rp.includes("['promotion_designation','승진 가산점',2,'',1]") && !rp.includes("['promotion_designation','승진 가산점',0,'',1]") && !rp.includes("['promotion_designation','승진 가산점',1,'',1]"));
  check('지역 피드: 카드는 공용 createCard 사용(전보 배지 자동)', rp.includes("canonical.createCard(full,{level,percentile:panel,sortBy:def[0],directDetail:true,compactFacts:true,feed:true})"));

  const srch = read('search.html');
  check('비회원 검색: 승진 가산점 정렬 옵션 제거 · 문구 Lv.2부터', !srch.includes('<option value="promotion_designation">') && !srch.includes('승진 가산점은 비회원부터 공개') && srch.includes('승진 가산점은 Lv.2부터 공개') && !srch.includes('promotionDesignation2026'));
  const rf = read('region-finder.html');
  check('지역찾기: 승진 가산점 정렬 min 2', rf.includes('promotion_designation:2') && !rf.includes('promotion_designation:0'));
}

// ── 4b. v2.02.45c→v2.02.47 후보: 급지 자료 없는 학교의 「전보 급지 · 미확인」 행 ──────────────
{
  const js = read('js/transfer-tier-v1.js');
  check('클라이언트 v2.02.45c: 자료 로드 전에는 단정하지 않는다(if(!isLoaded()) return false)', js.includes('if(!isLoaded())return false;') && js.includes('if(level<1||!id)return false;'));
  check('클라이언트 v2.02.47 후보: 급지 자료가 없으면 승진 행 옆에 「전보 급지」 행 + 「미확인」 (툴팁 원문 유지)', js.includes("s.className='glory-fact-value glory-context-value beagu-transfer-tier-empty';") && js.includes("s.textContent=text||'미확인';") && js.includes('공개된 전보 급지 자료가 없는 학교입니다') && !js.includes("text||'확인된 자료 없음'"));
  const srReport = read('school-report.html');
  check('상세 v2.02.47 후보: 전보 급지 자료 없음 = 「미확인」 · 학교알리미 기본정보의 「확인된 자료 없음」은 유지', srReport.includes("if(!entry)return {value:'미확인',note:''};") && srReport.includes("lines.push(label+': 확인된 자료 없음')"));
  check('클라이언트 v2.02.45c: 자료 없는 행은 data-beaguTransferTierEmpty=1 · 버튼 없음(강조 텍스트) · 승진 행 앞 삽입', js.includes("row.className='glory-fact glory-context-row beagu-transfer-tier-meta'+(entry?'':' beagu-transfer-tier-meta-empty');") && js.includes("row.dataset.beaguTransferTierEmpty='1';") && js.includes('promoRow.parentNode.insertBefore(row,promoRow);'));
  check('클라이언트 v2.02.45c: 압축 피드 소속 줄 배지는 자료가 있을 때만(if(aff&&entry))', js.includes('if(aff&&entry){'));
}

// ── 5. 캐시 키·포함·산출물 ───────────────────────────────────────────────────────
{
  const must = {
    'home.html': ['js/school-search-card-v1.js?v=' + KEY, 'js/promotion-designation-extended-v1.js?v=' + KEY, 'js/personal-discovery-ui-v1.js?v=' + KEY, 'js/beagu-home-topic-rows-v1.js?v=' + KEY, 'js/transfer-tier-v1.js?v=' + TT_KEY, 'js/region-personal-feed-v1.js?v=' + KEY],
    'search-lv1.html': ['js/school-search-card-v1.js?v=' + KEY, 'js/promotion-designation-extended-v1.js?v=' + KEY, 'js/transfer-tier-v1.js?v=' + TT_KEY, 'js/level-search.js?v=' + KEY, 'js/region-personal-feed-v1.js?v=' + KEY],
    'school-report.html': ['js/school-search-card-v1.js?v=' + KEY, 'js/promotion-designation-extended-v1.js?v=' + KEY, 'js/transfer-tier-v1.js?v=' + TT_KEY],
    'search.html': ['js/school-search-card-v1.js?v=' + KEY, 'js/transfer-tier-v1.js?v=' + TT_KEY, 'js/region-personal-feed-v1.js?v=' + KEY],
    'region-finder.html': ['js/school-search-card-v1.js?v=' + KEY, 'js/transfer-tier-v1.js?v=' + TT_KEY],
    'statistics.html': ['js/school-search-card-v1.js?v=' + KEY],
  };
  for (const [file, tags] of Object.entries(must)) {
    const h = read(file);
    check('캐시 키 ' + KEY + ' — ' + file + ' (' + tags.length + ')', tags.every((t) => h.includes(t) && h.split(t).length === 2), tags.filter((t) => !h.includes(t)));
  }
  const olds = ['js/school-search-card-v1.js?v=20261230-v202238p', 'js/promotion-designation-extended-v1.js?v=20261230-v202238p', 'js/personal-discovery-ui-v1.js?v=20261230-v202238p', 'js/beagu-home-topic-rows-v1.js?v=20261230-v202238p', 'js/level-search.js?v=20270101-rename38', 'js/region-personal-feed-v1.js?v=0f740b320c84', 'js/school-search-card-v1.js?v=20270101-tiers1', 'js/promotion-designation-extended-v1.js?v=20270101-tiers1', 'js/personal-discovery-ui-v1.js?v=20270101-tiers1', 'js/beagu-home-topic-rows-v1.js?v=20270101-tiers1', 'js/level-search.js?v=20270101-tiers1', 'js/region-personal-feed-v1.js?v=20270101-tiers1', 'js/transfer-tier-v1.js?v=20270101-tiers1', 'js/transfer-tier-v1.js?v=20270101-tiers2', 'js/transfer-tier-v1.js?v=20270102-reportfix1'];
  const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  check('옛 캐시 키 잔존 0', !htmlFiles.some((f) => olds.some((o) => read(f).includes(o))), htmlFiles.filter((f) => olds.some((o) => read(f).includes(o))));

  check('스키마 문서: docs/transfer-tiers-schema.md (regulations.transfer/promotion)', fs.existsSync(path.join(root, 'docs/transfer-tiers-schema.md')) && /"transfer"/.test(read('docs/transfer-tiers-schema.md')) && /"promotion"/.test(read('docs/transfer-tiers-schema.md')));
  check('병합 스크립트: scripts/merge-transfer-tiers.py (--archive·--rows·--regulations·--edge)', fs.existsSync(path.join(root, 'scripts/merge-transfer-tiers.py')) && ['--archive', '--rows', '--regulations', '--out', '--edge'].every((f) => read('scripts/merge-transfer-tiers.py').includes(f)));
  check('작업 래퍼: /workspace/work/merge-transfer-tiers.py', fs.existsSync('/workspace/work/merge-transfer-tiers.py'));
  const patch = '/workspace/work/tiers-20270101/edge_patch/beagu-level-api.index.v133.patch';
  check('Edge 패치 초안 존재(hunk 4개: import·whitelist·promotion gate·transfer_tiers)', fs.existsSync(patch) && (() => { const p = fs.readFileSync(patch, 'utf8'); return p.includes("+import { projectTransferTiersV1 } from '../_shared/transfer-tiers-v1.mjs';") && p.includes("body.action !== 'transfer_tiers'") && p.includes('if (Number(session.access_level) < 2)') && p.includes('if (body.action === \'transfer_tiers\')') && p.includes('return send(projectTransferTiersV1(current.access_level), 200, origin);'); })());
  check('Edge 패치 초안에 promotion_extended → Lv.2 반영', (() => { const p = fs.readFileSync(patch, 'utf8'); return p.includes('return send(projectPromotionExtendedV1(2), 200, origin);'); })());

  const newFiles = ['data/transfer-tiers-v1.json', 'supabase/functions/_shared/transfer-tiers-v1.mjs', 'js/transfer-tier-v1.js', 'docs/transfer-tiers-schema.md', 'scripts/merge-transfer-tiers.py'];
  const dataText = JSON.stringify({ title: TT.title, basis: TT.basis, visibility: TT.visibility, scope_legend: TT.scope_legend, coverage: TT.coverage, unmatched: TT.unmatched, regulations: TT.regulations });
  check('명주초·유천초 공개 문구 0 (안내·규정·범례 문구 및 JS·문서)', !/명주초|유천초|7832055|7832070/.test(dataText) && !newFiles.filter((f) => !f.startsWith('data/') && !f.endsWith('transfer-tiers-v1.mjs')).some((f) => /명주초|유천초/.test(read(f))));
}

console.log('PASS v20270101 transfer tiers contract — ' + passed + ' checks');
