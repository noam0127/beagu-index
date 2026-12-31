/* 배구지수 학교 만족도 별점 UI — 로컬 후보(2026-12-31).
 * 승인된 '대표 보기(응답 경향)'를 5점 별점으로 옮겨 보여 줍니다.
 * 응답 수·응답 비율·소수점 평균은 만들거나 추정하지 않습니다.
 * 별점은 높을수록 만족도가 높습니다 — 2026 분야별 지수 8종(높을수록 부담)과 방향이 반대입니다.
 *  · 2026 Q49 첫 행 '전반적으로 현재 학교에서 근무하는 데 만족한다' — 5점 동의 척도(전혀 그렇지 않다 ~ 매우 그렇다)
 *  · 2025 Q17 '학교 만족도' — ① ★★★★★ ~ ⑤ ★☆☆☆☆ 보기
 */
(function (root) {
  'use strict';

  const STAR_PATH = 'M12 1.9l3.08 6.24 6.89.99-4.99 4.86 1.18 6.86L12 17.5l-6.16 3.44L7.02 14 2.03 9.13l6.89-.99z';
  const GOLD_FILL = '#F8DF8A', GOLD_STROKE = '#D2A63C', EMPTY_FILL = '#E8EDF5', EMPTY_STROKE = '#C6D0DE';
  const STAR_STEP = 27; // 24px star + 3px gap
  const VIEW_W = 24 + STAR_STEP * 4;

  // 2026 Q49 첫 행(동의 정도) — 높을수록 만족도가 높다.
  const AGREEMENT = Object.freeze({
    '전혀 그렇지 않다': 1,
    '그렇지 않다': 2,
    '보통이다': 3,
    '그렇다': 4,
    '매우 그렇다': 5
  });

  const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  const clamp = n => Math.max(0, Math.min(5, n));
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let serial = 0;

  // 2026 Q49 첫 행의 승인된 대표 보기 → 별점(1~5). 알려진 동의 보기가 아니면 null.
  function fromAgreement(value) {
    const key = clean(value);
    const rating = AGREEMENT[key];
    return rating ? { value: rating, label: key, source: 'agreement' } : null;
  }

  // 2025 Q17 학교 만족도 보기(★ 5개 중 채워진 별 수) → 별점(5~1). 다른 보기 문구는 null.
  function fromHistorical(value) {
    const text = clean(value);
    const full = (text.match(/★/g) || []).length;
    const empty = (text.match(/☆/g) || []).length;
    if (full + empty !== 5 || full < 1 || empty < 0) return null;
    const label = /매우\s*만족/.test(text) && !/불만족/.test(text) ? '매우 만족'
      : /매우\s*불만족/.test(text) ? '매우 불만족' : null;
    return { value: full, label, source: 'historical' };
  }

  // 별점(0~5, 0.5 단위 등 소수 가능)을 숫자 문자열로 — 항상 한 자리 소수.
  function format(value) {
    const n = Number(value);
    return Number.isFinite(n) ? clamp(n).toFixed(1) : '';
  }

  // 별 5개 SVG. 값이 별 사이에 걸치면(예: 3.5) 별 하나를 채움 비율만큼 부분 채색한다.
  function starsSvg(value, options) {
    const opts = options || {};
    const rating = clamp(Number(value) || 0);
    const id = 'beagu-stars-' + (++serial);
    let defs = '', body = '';
    for (let i = 0; i < 5; i++) {
      const fill = Math.max(0, Math.min(1, rating - i));
      const x = i * STAR_STEP;
      let paint;
      if (fill <= 0) paint = EMPTY_FILL;
      else if (fill >= 1) paint = GOLD_FILL;
      else {
        const gid = id + '-' + i;
        defs += '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="' + fill.toFixed(4) + '" stop-color="' + GOLD_FILL + '"/>' +
          '<stop offset="' + fill.toFixed(4) + '" stop-color="' + EMPTY_FILL + '"/></linearGradient>';
        paint = 'url(#' + gid + ')';
      }
      body += '<path d="' + STAR_PATH + '" transform="translate(' + x + ' 0)" fill="' + paint +
        '" stroke="' + (fill > 0 ? GOLD_STROKE : EMPTY_STROKE) + '" stroke-width="1" stroke-linejoin="round"/>';
    }
    const cls = opts.className ? ' ' + esc(opts.className) : '';
    return '<svg class="beagu-stars-svg' + cls + '" viewBox="0 0 ' + VIEW_W + ' 24" width="' + VIEW_W + '" height="24" aria-hidden="true" focusable="false">' +
      (defs ? '<defs>' + defs + '</defs>' : '') + body + '</svg>';
  }

  // 학교 만족도 별점 블록(2026 종합평가). 숫자는 대표 보기에서 나온 별점이며 평균이 아니다.
  function outcomeMarkup(rating, options) {
    if (!rating || !Number.isFinite(Number(rating.value))) return '';
    const value = clamp(Number(rating.value));
    const name = (options && options.name) || '학교 만족도';
    const label = typeof rating.label === 'string' && rating.label ? rating.label : null;
    const labelText = '5점 만점에 ' + format(value) + '점' + (label ? ', ' + label : '');
    return '<span class="beagu-star-rating" data-beagu-star-rating="' + value + '">' +
      '<span class="beagu-stars" role="img" aria-label="' + esc(name + ' 별점 ' + labelText) + '">' + starsSvg(value) + '</span>' +
      '<span class="beagu-star-score" aria-hidden="true"><b>' + format(value) + '</b><small>/ 5.0</small></span>' +
      (label ? '<span class="beagu-star-caption" aria-hidden="true">응답 경향 · ' + esc(label) + '</span>' : '') +
      '</span>';
  }

  // 작은 별점(2025 Q17 비교표 '우리학교' 칸).
  function cellMarkup(rating, options) {
    if (!rating || !Number.isFinite(Number(rating.value))) return '';
    const value = clamp(Number(rating.value));
    const name = (options && options.name) || '학교 만족도';
    const label = typeof rating.label === 'string' && rating.label ? rating.label : null;
    return '<span class="beagu-star-rating beagu-star-rating--cell" data-beagu-star-rating="' + value + '">' +
      '<span class="beagu-stars" role="img" aria-label="' + esc(name + ' 별점 5점 만점에 ' + format(value) + '점' + (label ? ', ' + label : '')) + '">' + starsSvg(value) + '</span>' +
      '<span class="beagu-star-score beagu-star-score--sm" aria-hidden="true"><b>' + format(value) + '</b></span>' +
      '</span>';
  }

  // 어떤 화면에서도 응답 수(n)를 세거나 보여 주지 않는다. 별점은 대표 보기 하나에서만 나온다.
  const api = Object.freeze({
    fromAgreement: fromAgreement,
    fromHistorical: fromHistorical,
    format: format,
    starsSvg: starsSvg,
    outcomeMarkup: outcomeMarkup,
    cellMarkup: cellMarkup,
    AGREEMENT: AGREEMENT
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BeaguSchoolStars = api;
})(typeof window === 'object' ? window : globalThis);
