/* 배구지수 학교 상세 역대자료 재설계 바탕 (로컬 후보, 운영 미적용)
 *
 * 목적
 *  - 문항 전문·보기는 기본으로 감추고 핵심내용(짧은 라벨 + 우리 학교 결과)을
 *    먼저 보여준다. 자세한 문항·보기는 hover / focus / 탭으로 펼친다.
 *  - '담임교사가 아님'·'모름' 등 내용 이외의 선택지는 보기 목록과 집계에서
 *    모두 제외해 참여자 구성(담임 비율 등) 유추를 막는다.
 *  - 대답이 엇갈리는 정보(분포·비율·소수 의견·공동 최다 등)는 참여자 구성을
 *    유추하게 할 수 있어 표시하지 않는다. 범위마다 대표 보기 하나만 거칠게
 *    보여주고, 숨김은 사유와 무관하게 같은 모양으로 둔다(아래 AVOID_DISPLAY).
 *  - 응답 비교 범위는 우리 학교 · 전국 · 지역명 · 비슷한 규모 평균응답 4종.
 *    기존 축(수직선) 비교 그림은 만들지 않는다.
 *  - 다항목 중복선택 문항만 예외로 범위마다 상위 5개 선택지만 공개한다.
 *    6위 이하 선택지 이름·개수·비율은 반환값과 화면에 넣지 않는다.
 *
 * 레벨별 열람 조건은 이 모듈이 정하지 않는다. 기존 정책(Lv.0 문항 비노출,
 * 역대자료 비교 Lv.1, 2026 비교 Lv.2)을 호출 쪽 게이트가 그대로 적용하고,
 * 이 모듈은 게이트를 통과한 값의 표시 형태만 다룬다.
 *
 * 주의: 클라이언트 필터는 표시 보조일 뿐이다. 실제 적용 시 비내용 선택지
 * 제외·소표본 숨김은 서버 투영 단계에서 먼저 이뤄져야 하며,
 * 숨겨야 할 값은 클라이언트로 보내지 않는 것이 원칙이다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BeaguHistoryQuestion = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* ---------- 지양 표시 목록 (다른 응답 표시 작업에도 적용) ----------
   * 아래 정보는 단독으로도, 분모·연도·다른 범위와 조합해도 참여자 수와
   * 구성을 좁힐 수 있어 화면·반환값·복사문·안내문 어디에도 내지 않는다.
   * 자세한 체크리스트는 decision-sheet.md 참조. */
  const AVOID_DISPLAY = Object.freeze([
    '보기별 응답 수·비율과 분포 그림(막대·축·점 위치)',
    '대표 보기의 비율·비율 구간·과반/만장일치 여부',
    '소수·차순위 보기와 그 크기, 합의·엇갈림 정도를 말하는 문구(다중선택 상위 5개 이름만 예외)',
    '공동 최다·동률 여부와 동률 보기 나열',
    '정확한 평균 숫자·분산·표준편차 등 분포 모양을 드러내는 수치',
    '정확한 분모·분모 구간·응답 학교 수(구간 포함)',
    '비내용 선택지의 제외 건수·제외 비율',
    '숨김 사유·기준 미달 문구 등 숨김 이유를 구분하는 표시',
    '보기 원래 위치·빠진 보기 개수',
    '연도·범위 간 비율·평균의 변화폭(차분으로 좁혀지는 값)',
  ]);

  /* ---------- 소표본 규칙 ----------
   * 아래 수치는 합성자료 미리보기용 임시 매개변수다. 실제 자료 공개 기준이나
   * 서버 투영 공개 범위를 정한 것이 아니며, 그 결정은 이 준비본 범위 밖이다.
   * 비율 구간·평균 반올림·분모 구간 같은 표시 매개변수는 두지 않는다:
   * 그런 수치를 내는 것 자체가 엇갈림·참여자 구성을 드러내기 때문이다. */
  const RULES = Object.freeze({
    // 다항목 중복선택 문항의 공개 상한(2026-12-21 사용자 확정).
    multiSelectTopLimit: 5,
    // 범위별 최소 기준. 분모는 비내용 선택지를 제외한 '내용 응답' 수.
    // 지역(시도) 기준은 응답문항 C 지역우선형 준비본(시도 20개교·30건)과 맞춤.
    minContentResponses: Object.freeze({ school: 5, nation: 100, region: 30, similar: 30 }),
    minSchools: Object.freeze({ school: 1, nation: 50, region: 20, similar: 20 }),
    // 비내용 비율을 이유로 숨기지 않는다: 숨김 여부 자체가 '비담임·모름이
    // 과반'이라는 참여자 구성 정보를 새게 하기 때문이다.
  });

  /* ---------- 비내용 선택지 판정 ---------- */
  // 번호(①, 1점: 등)를 떼고 비교한다. 목록은 문항별 검수가 필요한 초안이며,
  // '운영하지 않는다'·'없다' 같은 내용 선택지는 걸리지 않도록 좁게 잡는다.
  const NON_CONTENT_EXACT = new Set([
    '모름', '잘 모르겠다', '판단하기 어렵다', '해당 없음', '해당하지 않음',
    '해당하지 않거나 판단하기 어렵다', '기타', '무응답', '응답 없음',
    '미정', '미정·잘 모르겠다', '담임교사가 아님', '담임이 아님', '비담임',
    '담임교사가 아닙니다', '담임교사가 아니다', '잘 모르거나 당시 참여하지 않았다',
    '해당 사항 없음', '해당사항 없음', '모르겠다', '알 수 없음',
  ]);
  const NON_CONTENT_PATTERNS = [
    /담임(교사)?(이|가)?\s*(아님|아니다|아닙니다)/, // 담임교사가 아님·아니다 등 (2026 원본 Q23·Q24·Q25·Q34 대조)
    /(^|\s)비담임(\s|$)/,
    /잘 모르겠다$/,                          // 동료교사들의 사용 현황을 잘 모르겠다 등
    /판단하기 어렵다$/,                      // 경험이 없거나 판단하기 어렵다 등
    /^모름$/,
    /^기타(\s*\(.*\))?$/,                  // 기타(직접 입력) 등
  ];

  function bareLabel(value) {
    return String(value == null ? '' : value)
      .replace(/^\s*(?:[①②③④⑤⑥⑦⑧⑨⑩]|\d+\s*점\s*[:：]?|\d+\s*[.)])\s*/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[.。]$/, '');
  }

  function isNonContentOption(value) {
    if (typeof value !== 'string' || !value.trim()) return true; // 빈 값은 표시하지 않음
    const bare = bareLabel(value);
    if (NON_CONTENT_EXACT.has(bare)) return true;
    return NON_CONTENT_PATTERNS.some((re) => re.test(bare));
  }

  // 서버·기존 자료가 준 대표값 문자열이 공동 최다·동률 같은 엇갈림 정보를
  // 담고 있으면 표시하지 않는다(숨김과 같은 모양으로 떨어뜨린다).
  function isDisagreementLabel(value) {
    return typeof value === 'string' && /공동\s*최다|동률/.test(value);
  }

  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';
  // 내용 선택지만 남기고 표시 번호를 ①부터 다시 매긴다.
  // 원래 번호를 유지하면 빠진 선택지의 위치·개수가 드러나므로 재정렬한다.
  function filterContentOptions(options) {
    if (!Array.isArray(options)) return [];
    return options
      .filter((option) => typeof option === 'string' && !isNonContentOption(option))
      .map((option, index) => ({
        label: bareLabel(option),
        display: (CIRCLED[index] || String(index + 1) + '.') + ' ' + bareLabel(option),
        // 원래 위치·개수는 반환하지 않는다(빠진 선택지 유추 방지).
      }));
  }

  /* ---------- 집계: 비내용 제외 후 대표 보기 하나만 ---------- */
  /**
   * 한 범위(우리 학교/전국/지역/비슷한 규모)의 응답을 대표 보기 하나로 바꾼다.
   * 비내용 선택지는 분자·분모에서 모두 제외한다(재정규화).
   * 반환값에는 대표 보기 이름 외의 분포 정보(비율·평균 숫자·분모·소수 보기·
   * 공동 최다·제외 비율·숨김 사유)를 넣지 않는다(AVOID_DISPLAY).
   * 표시/숨김은 반환 키와 모양이 같고, 숨김 사유는 구분되지 않는다.
   * 범주형에서 최다 보기가 여럿이면 어느 한쪽을 임의로 고르지 않고
   * 다른 숨김과 같은 모양으로 둔다.
   *
   * input: { scope, kind: 'ordinal'|'categorical'|'multi', schoolCount, respondentCount?,
   *          counts: [{ label, count, score? }] }
   * score가 없으면 원래 보기 순서를 점수로 쓴다. 비내용 보기가 중간에 있어도
   * 뒤 보기의 점수를 당기지 않는다(척도 간격 보존, 내부 계산에만 사용).
   * 실제 적용 시 점수와 비내용 분류는 문항별 원본 정의에서 확정돼야 하며,
   * 이 텍스트 판정은 화면 쪽 방어일 뿐이다.
   */
  const MULTI_KINDS = new Set(['multi', 'multiple', 'multi-select', 'checkbox']);
  function isMultiSelectKind(kind) { return MULTI_KINDS.has(kind); }

  function aggregateScope(input) {
    const scope = input && input.scope;
    const multi = isMultiSelectKind(input && input.kind);
    const hidden = () => (multi ? {
      scope, visible: false, representativeLabel: null, displayLabel: '비교 자료 없음', topLabels: [],
    } : {
      scope, visible: false, representativeLabel: null, displayLabel: '비교 자료 없음',
    });
    if (!Object.hasOwn(RULES.minContentResponses, scope)) return hidden();
    const counts = Array.isArray(input.counts) ? input.counts : [];

    let contentN = 0;
    const byLabel = new Map();
    counts.forEach((row, index) => {
      const count = Number(row && row.count);
      if (!row || typeof row.label !== 'string' || !Number.isFinite(count) || count < 0) return;
      if (isNonContentOption(row.label)) return; // 분자·분모 모두 제외
      const label = bareLabel(row.label);
      const score = row.score != null && Number.isFinite(Number(row.score)) ? Number(row.score) : index + 1;
      const prev = byLabel.get(label);
      if (prev) {
        if (input.kind === 'ordinal' && prev.score !== score) prev.conflict = true;
        prev.count += count;
      } else {
        byLabel.set(label, { label, count, score, conflict: false, order: index });
      }
      contentN += count;
    });
    const content = [...byLabel.values()];
    if (!content.length || content.some((row) => row.conflict)) return hidden();
    // 중복선택은 선택 건수 합이 응답자 수보다 클 수 있다. 응답자 수가 주어지면
    // 소표본 판정은 선택 건수가 아니라 응답자 수로 한다.
    const respondentCount = Number(input.respondentCount);
    const thresholdN = multi && Number.isFinite(respondentCount) && respondentCount >= 0
      ? respondentCount : contentN;
    if (thresholdN < RULES.minContentResponses[scope]) return hidden();
    const schoolCount = Number(input.schoolCount);
    if (scope !== 'school' && (!Number.isFinite(schoolCount) || schoolCount < RULES.minSchools[scope])) {
      return hidden();
    }

    if (multi) {
      // 상위 5개 선택지만 공개한다. 동률은 원래 보기 순서로 확정해 5개를 넘기지
      // 않으며, 6위 이하 이름·개수·비율·동률 여부는 반환하지 않는다.
      const topLabels = content
        .filter((row) => row.count > 0)
        .sort((a, b) => (b.count - a.count) || (a.order - b.order))
        .slice(0, RULES.multiSelectTopLimit)
        .map((row) => row.label);
      if (!topLabels.length) return hidden();
      return {
        scope, visible: true, representativeLabel: topLabels[0],
        displayLabel: topLabels.join(' · '), topLabels,
      };
    }

    let representativeLabel;
    if (input.kind === 'ordinal') {
      // 평균 숫자는 내지 않고 평균에 가까운 보기 이름만 대표로 둔다.
      const mean = content.reduce((sum, row) => sum + row.score * row.count, 0) / contentN;
      representativeLabel = content.reduce((best, row) =>
        Math.abs(row.score - mean) < Math.abs(best.score - mean) ? row : best, content[0]).label;
    } else {
      const top = content.reduce((best, row) => (row.count > (best ? best.count : -1) ? row : best), null);
      const leaders = content.filter((row) => row.count === top.count);
      if (leaders.length !== 1) return hidden(); // 공동 최다는 나열·언급하지 않음
      representativeLabel = top.label;
    }
    return { scope, visible: true, representativeLabel, displayLabel: representativeLabel };
  }

  /* ---------- 핵심내용 한 줄 ---------- */
  // 기본 화면: 짧은 라벨(핵심내용) + 우리 학교 대표 보기. 숨김이어도 같은
  // 모양(라벨 — 우리 학교: 비교 자료 없음)으로 둬 숨김 자체가 신호가 되지 않게 한다.
  function coreLine(item, schoolSummary) {
    const label = String((item && item.label) || '').trim();
    const value = schoolSummary && schoolSummary.displayLabel
      ? schoolSummary.displayLabel : '비교 자료 없음';
    return label ? label + ' — 우리 학교: ' + value : value;
  }

  /* ---------- 펼침 동작 (hover/focus는 CSS, 탭은 토글) ---------- */
  let revealSeq = 0;
  function attachReveal(row, button, detail) {
    if (!row || !button || typeof button.addEventListener !== 'function') return;
    if (detail) {
      if (!detail.id) { revealSeq += 1; detail.id = 'hq-detail-' + revealSeq; }
      button.setAttribute('aria-controls', detail.id);
    }
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      const open = row.classList.toggle('hq-open');
      button.setAttribute('aria-expanded', String(open));
      const label = button.getAttribute('aria-label');
      if (label) button.setAttribute('aria-label',
        label.replace(open ? '펼치기' : '접기', open ? '접기' : '펼치기'));
    });
  }

  return Object.freeze({
    RULES, AVOID_DISPLAY, bareLabel, isNonContentOption, isDisagreementLabel,
    filterContentOptions, aggregateScope, isMultiSelectKind, coreLine, attachReveal,
  });
});
