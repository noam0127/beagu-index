/* v2.02.43(2027-01-01) · 볼리 캐릭터 스킨 공용 연결 — 스토어에서 적용한 볼리 스킨을 games 카드·대화 위젯·토스 게임 공에 잇는다.
 * - 스킨 그림의 원천은 js/beagu-bolly-skins-v1.js(BeaguBollySkins) 하나다.
 * - 스킨 상태의 단일 원천은 스토어 적용값(beagu-level-api action=store_summary → equipped_bolly_skin)이다.
 *   로그인 세션이 있으면 페이지마다 한 번(탭 세션에 5분 기억) 확인해 localStorage 에 반영(setSkin)한다.
 * - 비로그인·스킨 없음·서버 실패면 기본 볼리(bolly_base) 그대로다.
 * - data-bolly-art 요소에는 현재 스킨의 볼리 그림(SVG)을 그린다(표정은 data-bolly-art 값, 없으면 idle).
 */
(function (root) {
  'use strict';
  if (!root || root.BeaguBollySkinBridge) return;
  var API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  var SYNC_KEY = 'beagu-bolly-skin-sync-v1';
  var SYNC_TTL = 5 * 60 * 1000;
  function skins() { return root.BeaguBollySkins || null; }
  function sessionToken() {
    try {
      var t = root.localStorage.getItem('beagu-level-session-v1') || root.localStorage.getItem('beagu-member-login-session-v2') || '';
      return /^[a-f0-9]{64}$/.test(t) ? t : '';
    } catch (_) { return ''; }
  }
  function validId(id) {
    var s = skins();
    if (!s || !Array.isArray(s.SKINS) || typeof id !== 'string') return false;
    for (var i = 0; i < s.SKINS.length; i++) if (s.SKINS[i] && s.SKINS[i].id === id) return true;
    return false;
  }
  function current() { var s = skins(); return s && typeof s.current === 'function' ? s.current() : 'bolly_base'; }
  function svgString(id, expression) {
    var s = skins();
    if (!s || typeof s.svgString !== 'function') return '';
    return s.svgString(validId(id) ? id : current(), expression || 'idle');
  }
  var syncInFlight = false, syncPromise = null;
  function syncFromServer(force) {
    if (syncInFlight) return syncPromise || Promise.resolve(false);
    if (syncPromise && !force) return syncPromise;
    var s = skins(), token = sessionToken();
    if (!s || typeof s.setSkin !== 'function' || !token || typeof root.fetch !== 'function') return Promise.resolve(false);
    var now = Date.now();
    if (!force) {
      try {
        var c = JSON.parse(root.sessionStorage.getItem(SYNC_KEY) || 'null');
        if (c && typeof c.at === 'number' && now - c.at < SYNC_TTL) return Promise.resolve(false);
      } catch (_) {}
    }
    syncInFlight = true;
    syncPromise = root.fetch(API, {
      method: 'POST', cache: 'no-store', credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
      body: JSON.stringify({ action: 'store_summary' })
    })
      .then(function (res) { if (!res || !res.ok) throw 0; return res.json(); })
      .then(function (data) {
        var raw = data && typeof data.equipped_bolly_skin === 'string' ? data.equipped_bolly_skin : '';
        var eq = validId(raw) ? raw : 'bolly_base';
        try { root.sessionStorage.setItem(SYNC_KEY, JSON.stringify({ at: Date.now(), eq: eq })); } catch (_) {}
        if (eq !== current()) { try { s.setSkin(eq); return true; } catch (_) {} }
        return false;
      })
      .catch(function () { return false; })
      .then(function (value) { syncInFlight = false; return value; });
    return syncPromise;
  }
  function paintArt(el) {
    if (!el) return;
    var expr = el.getAttribute('data-bolly-art') || 'idle';
    var html = svgString(current(), expr);
    var doc = root.document;
    var slotMode = typeof el.querySelector === 'function' && doc && typeof doc.createElement === 'function';
    var slot = null;
    if (slotMode) { try { slot = el.querySelector('[data-bolly-art-slot]'); } catch (_) { slot = null; } }
    if (!html) { // 스킨 모듈이 없을 때만 옛 배구 이모지 폴백 — 레벨 잠금 아이콘 등 다른 자식은 건드리지 않는다.
      if (slotMode) {
        if (!slot) { slot = doc.createElement('span'); slot.className = 'beagu-bolly-art-slot'; slot.setAttribute('data-bolly-art-slot', ''); el.appendChild(slot); }
        slot.textContent = '🏐';
      } else el.textContent = '🏐';
      return;
    }
    if (slotMode) {
      // 볼리 그림은 전용 슬롯 안에만 그린다(다른 스크립트가 .playground-art 에 붙이는 🔒 잠금 아이콘을 지우지 않게).
      if (!slot) {
        slot = doc.createElement('span'); slot.className = 'beagu-bolly-art-slot'; slot.setAttribute('data-bolly-art-slot', '');
        if (el.firstChild && typeof el.insertBefore === 'function') el.insertBefore(slot, el.firstChild); else el.appendChild(slot);
      }
      slot.innerHTML = html;
    } else el.innerHTML = html;
    el.setAttribute('data-bolly-skin', current());
  }
  function paintAll() {
    try {
      var list = root.document ? root.document.querySelectorAll('[data-bolly-art]') : [];
      for (var i = 0; i < list.length; i++) paintArt(list[i]);
    } catch (_) {}
  }
  function mountArt(el) { if (!el) return null; paintArt(el); return { paint: function () { paintArt(el); } }; }
  try {
    root.addEventListener('beagu:bolly-skin-change', paintAll);
    root.addEventListener('beagu:bolly-skins-ready', paintAll);
  } catch (_) {}
  function boot() {
    paintAll();
    syncFromServer(false).then(function (changed) { if (changed) paintAll(); });
  }
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
  root.BeaguBollySkinBridge = Object.freeze({ current: current, svgString: svgString, mountArt: mountArt, paintAll: paintAll, syncFromServer: syncFromServer, validId: validId });
})(typeof window !== 'undefined' ? window : globalThis);
