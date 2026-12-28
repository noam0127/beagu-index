/* v2.02.33b(로컬 배치 33차) · 모두의 피드 카드 꾸미기 적용기 (은은한 리본 / 반짝임 / 샴페인 골드 · 7일)
 * - 스토어에서 산 꾸미기를 고른 학교에 적용하면 서버(feed_card_deco_placements_v1)가 7일간 들고 있고,
 *   이 스크립트는 beagu-level-api public_feed_card_decos 로 그 학교들의 활성 꾸미기만 읽어
 *   피드카드·기본카드(article.school-card[data-school-id])와 상세카드(#reportSchoolBasics)에 data-card-deco 를 붙인다.
 * - 모양은 styles/beagu-feed-card-deco-v1.css 가 그린다(텍스트 이모지 아님 — 카드 상자·학교명 왼쪽 그래픽).
 * - 글자·수치·순위는 건드리지 않는다. 조회 실패는 조용히 넘어간다(꾸미기만 안 보임).
 */
(function () {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  var API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  var DECOS = { feed_deco_ribbon: 1, feed_deco_sparkle: 1, feed_deco_gold: 1 };
  var map = {};          // school_id -> { deco_id, expires_at }
  var asked = {};        // 이미 서버에 물어본 school_id
  var pending = [];      // 아직 안 물어본 school_id
  var timer = 0;
  var fetching = false;
  var DETAIL_PAGE = /school-report\.html$/i.test(String(window.location.pathname || ''));

  function isSchoolId(v) { return typeof v === 'string' && /^[A-Z0-9]{7}$/.test(v); }
  function isDeco(v) { return typeof v === 'string' && DECOS[v] === 1; }
  function notExpired(d) { return !d || !d.expires_at || Date.parse(d.expires_at) > Date.now(); }
  function detailSchoolId() {
    try { return new URLSearchParams(window.location.search).get('school_id') || ''; } catch (_) { return ''; }
  }
  function decorate(card, id) {
    var d = map[id];
    if (d && isDeco(d.deco_id) && notExpired(d)) {
      if (card.getAttribute('data-card-deco') !== d.deco_id) card.setAttribute('data-card-deco', d.deco_id);
      var span = card.querySelector(':scope > .beagu-card-deco');
      if (!span) {
        span = document.createElement('span');
        span.className = 'beagu-card-deco';
        span.setAttribute('aria-hidden', 'true');
        card.appendChild(span);
      }
    } else if (card.hasAttribute('data-card-deco')) {
      card.removeAttribute('data-card-deco');
      var old = card.querySelector(':scope > .beagu-card-deco');
      if (old && old.parentNode === card) card.removeChild(old);
    }
  }
  function scan() {
    var cards = document.querySelectorAll('article.school-card[data-school-id], [data-feed-card="school"][data-school-id], #reportSchoolBasics');
    var need = [];
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var id = card.id === 'reportSchoolBasics' ? detailSchoolId() : card.getAttribute('data-school-id');
      if (!isSchoolId(id)) continue;
      if (map[id]) { decorate(card, id); continue; }
      if (!asked[id] && need.indexOf(id) < 0) need.push(id);
    }
    if (need.length) enqueue(need);
  }
  function enqueue(ids) {
    for (var i = 0; i < ids.length; i++) {
      if (asked[ids[i]] || pending.indexOf(ids[i]) >= 0) continue;
      pending.push(ids[i]);
    }
    if (!timer) timer = window.setTimeout(flush, 60);
  }
  function flush() {
    timer = 0;
    if (fetching || !pending.length) return;
    var ids = pending.splice(0, 40);
    for (var i = 0; i < ids.length; i++) asked[ids[i]] = 1;
    fetching = true;
    fetch(API, {
      method: 'POST', cache: 'no-store', credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'public_feed_card_decos', school_ids: ids })
    }).then(function (res) { return res.json().catch(function () { return null; }); }).then(function (data) {
      fetching = false;
      if (data && data.ok !== false && Array.isArray(data.decos)) {
        for (var j = 0; j < data.decos.length; j++) {
          var row = data.decos[j];
          if (row && isSchoolId(row.school_id) && isDeco(row.deco_id)) {
            map[row.school_id] = { deco_id: row.deco_id, expires_at: row.expires_at || null };
          }
        }
        scan();
      }
      if (pending.length) timer = window.setTimeout(flush, 30);
    }).catch(function () {
      fetching = false;
      // 실패한 학교는 다음 스캔에서 다시 물어볼 수 있게 열어 둔다(꾸미기만 안 보이고 화면은 그대로).
      for (var k = 0; k < ids.length; k++) delete asked[ids[k]];
      if (pending.length) timer = window.setTimeout(flush, 1500);
    });
  }
  var scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    window.setTimeout(function () { scheduled = false; scan(); }, 90);
  }
  if (typeof MutationObserver === 'function') {
    var observer = new MutationObserver(scheduleScan);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleScan);
  else scheduleScan();
  window.addEventListener('pageshow', scheduleScan);
  window.BeaguFeedCardDeco = {
    refresh: scan,
    decorations: function () { return map; },
    // 시험·미리보기용(저장 없음): 이 화면에서만 꾸미기를 입힌다.
    preview: function (schoolId, decoId) {
      if (isSchoolId(schoolId) && isDeco(decoId)) { map[schoolId] = { deco_id: decoId, expires_at: null }; scan(); }
    }
  };
})();
