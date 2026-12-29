/* v2.02.33b(로컬 배치 33차) · 비교 칸 공용 상태 (기본 2칸 · 스토어 「비교 칸 확장권」으로 최대 5칸)
 * - 학교 비교(statistics-compare.js)와 지역 비교(beagu-region-compare-v1.js)가 함께 쓴다(공용).
 * - 스토어(beagu-store-v1.js)가 확장권을 구매하면 store_summary.compare_slots 가 늘고, 이 모듈이 다시 읽어
 *   「beagu:compare-slots」 이벤트로 알린다.
 * - 비회원·확인 전·조회 실패는 기본 2칸으로 닫아 둔다(fail-closed to base).
 * - 읽기 전용: store_summary 만 호출한다(쓰기·구매 없음).
 */
(function (root) {
  'use strict';
  if (!root) return;
  var API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  var KEYS = ['beagu-level-session-v1', 'beagu-member-login-session-v2'];
  var BASE = 2, MAX = 5;
  var state = { slots: BASE, unlocks: 0, status: 'idle', token: '', seq: 0 };
  var listeners = [];
  function readToken() {
    try {
      for (var i = 0; i < KEYS.length; i++) {
        var t = root.localStorage ? (root.localStorage.getItem(KEYS[i]) || '') : '';
        if (/^[a-f0-9]{64}$/.test(t)) return t;
      }
    } catch (_) {}
    return '';
  }
  function clampSlots(n) {
    var v = Number(n);
    if (!isFinite(v)) return BASE;
    return Math.max(BASE, Math.min(MAX, Math.floor(v)));
  }
  function clampUnlocks(n, slots) {
    var v = Number(n);
    if (!isFinite(v)) v = (slots || BASE) - BASE;
    return Math.max(0, Math.min(MAX - BASE, Math.floor(v)));
  }
  function emit() {
    var detail = { slots: state.slots, unlocks: state.unlocks, base: BASE, max: MAX };
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](detail); } catch (_) {} }
    try { root.dispatchEvent(new CustomEvent('beagu:compare-slots', { detail: detail })); } catch (_) {}
  }
  function apply(slots, unlocks) {
    var next = clampSlots(slots);
    var nextUnlocks = clampUnlocks(unlocks, next);
    var changed = next !== state.slots || nextUnlocks !== state.unlocks;
    state.slots = next;
    state.unlocks = nextUnlocks;
    if (changed) emit();
    return state.slots;
  }
  function refresh() {
    var token = readToken();
    state.token = token;
    var seq = ++state.seq;
    if (!token) {
      state.status = 'guest';
      apply(BASE, 0);
      return Promise.resolve(state.slots);
    }
    state.status = 'loading';
    return fetch(API, {
      method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
      body: JSON.stringify({ action: 'store_summary' })
    }).then(function (res) { return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (r) {
        if (seq !== state.seq) return state.slots;
        if (r.ok && r.data && r.data.ok !== false) {
          var unlocks = typeof r.data.compare_slot_unlocks === 'number' ? r.data.compare_slot_unlocks : null;
          var slots = typeof r.data.compare_slots === 'number' ? r.data.compare_slots : (unlocks !== null ? BASE + unlocks : BASE);
          state.status = 'ready';
          return apply(slots, unlocks);
        }
        state.status = 'error';
        return apply(BASE, 0);
      })
      .catch(function () {
        if (seq === state.seq) { state.status = 'error'; apply(BASE, 0); }
        return state.slots;
      });
  }
  root.BeaguCompareSlots = {
    BASE: BASE, MAX: MAX,
    get slots() { return state.slots; },
    get unlocks() { return state.unlocks; },
    get status() { return state.status; },
    refresh: refresh,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    setForTest: function (slots, unlocks) { state.status = 'ready'; return apply(slots, unlocks); }
  };
  root.BeaguCompareSlots.ready = refresh();
  root.addEventListener('beagu:level-state-change', function () { void refresh(); });
  root.addEventListener('beagu:participation-authenticated', function () { void refresh(); });
  root.addEventListener('beagu:participation-logged-out', function () { state.seq++; state.status = 'guest'; apply(BASE, 0); });
  root.addEventListener('storage', function (e) {
    if (!e || e.key === null || KEYS.indexOf(e.key) >= 0) void refresh();
  });
})(typeof window !== 'undefined' ? window : null);
