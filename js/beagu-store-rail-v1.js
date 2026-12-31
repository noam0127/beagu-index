/* v2.02.41 · 배구지수 스토어 아이템 종류별 가로 레일 (2026-12-31)
 * - 홈 추천피드 주제 행(js/beagu-home-topic-rows-v1.js)과 같은 사용감의 횡스크롤 레일.
 * - 각 [data-store-rail] 안의 [data-store-rail-track] 을 조작한다:
 *   · 좌우 화살표([data-store-rail-prev]/[data-store-rail-next]): 가로로 스크롤할 내용이 있을 때만
 *     보이고(rail[data-store-rail-scrollable]), 끝에 닿으면 비활성(disabled).
 *   · 키보드: 트랙에 포커스가 있을 때 ←/→/PageUp/PageDown/Home/End.
 *   · 카드 수 배지([data-store-rail-count]): 카드가 2장 이상일 때만 "N종".
 *   · prefers-reduced-motion: 부드러운 스크롤·스냅·전환을 끈다.
 * - 카드 내용·가격·버튼·구매 로직은 js/beagu-store-v1.js 가 그대로 맡는다(여기서는 배치·스크롤만).
 * - 카드가 다시 그려지면(renderDesigns/renderBolly/renderExtras) MutationObserver 로 개수·화살표를 갱신한다.
 */
(function () {
  'use strict';
  var doc = document;
  var rails = Array.prototype.slice.call(doc.querySelectorAll('[data-store-rail]'));
  if (!rails.length) return;

  var reduceMedia = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var mobileMedia = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 639px)') : null;
  function prefersReduced() { return !!(reduceMedia && reduceMedia.matches); }
  function isMobile() { return !!(mobileMedia && mobileMedia.matches); }

  function setup(rail) {
    var track = rail.querySelector('[data-store-rail-track]');
    if (!track) return null;
    var prev = rail.querySelector('[data-store-rail-prev]');
    var next = rail.querySelector('[data-store-rail-next]');
    var countEl = rail.querySelector('[data-store-rail-count]');
    var frame = 0;

    function updateCount() {
      if (!countEl) return;
      var n = track.children.length;
      if (n >= 2) {
        var text = n + '종';
        if (countEl.textContent !== text) countEl.textContent = text;
        countEl.hidden = false;
      } else {
        if (countEl.textContent) countEl.textContent = '';
        countEl.hidden = true;
      }
    }

    function controls() {
      var maximum = Math.max(0, track.scrollWidth - track.clientWidth);
      var left = track.scrollLeft;
      var scrollable = maximum > 2;
      var canLeft = scrollable && left > 2;
      var canRight = scrollable && left < maximum - 2;
      var scrollableFlag = scrollable ? '1' : '0';
      if (rail.dataset.storeRailScrollable !== scrollableFlag) rail.dataset.storeRailScrollable = scrollableFlag;
      var leftFlag = canLeft ? '1' : '0';
      var rightFlag = canRight ? '1' : '0';
      if (track.dataset.canScrollLeft !== leftFlag) track.dataset.canScrollLeft = leftFlag;
      if (track.dataset.canScrollRight !== rightFlag) track.dataset.canScrollRight = rightFlag;
      if (prev) prev.disabled = !canLeft;
      if (next) next.disabled = !canRight;
      // When a focused arrow becomes disabled (reached the end), move focus to the
      // sibling arrow while it is still usable, otherwise to the track.
      var active = doc.activeElement;
      if (prev && active === prev && prev.disabled) (next && !next.disabled ? next : track).focus({ preventScroll: true });
      if (next && active === next && next.disabled) (prev && !prev.disabled ? prev : track).focus({ preventScroll: true });
    }

    function scrollTo(left, smooth) {
      var behavior = smooth && !prefersReduced() ? 'smooth' : 'auto';
      try { track.scrollTo({ left: left, behavior: behavior }); }
      catch (_) { track.scrollLeft = left; }
      controls();
    }

    function move(direction) {
      // One card page at a time (a little less than one viewport so the next card peeks in).
      var amount = Math.max(220, track.clientWidth * 0.9);
      var behavior = prefersReduced() ? 'auto' : 'smooth';
      try { track.scrollBy({ left: direction * amount, behavior: behavior }); }
      catch (_) { track.scrollLeft += direction * amount; }
      controls();
    }

    if (prev) prev.addEventListener('click', function () { move(-1); });
    if (next) next.addEventListener('click', function () { move(1); });
    track.addEventListener('scroll', function () {
      if (frame) return;
      frame = window.requestAnimationFrame(function () { frame = 0; controls(); });
    }, { passive: true });
    track.addEventListener('keydown', function (event) {
      if (event.target !== track || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      var key = event.key;
      if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'PageUp' && key !== 'PageDown' && key !== 'Home' && key !== 'End') return;
      event.preventDefault();
      if (key === 'Home') { scrollTo(0, true); return; }
      if (key === 'End') { scrollTo(track.scrollWidth, true); return; }
      move((key === 'ArrowLeft' || key === 'PageUp') ? -1 : 1);
    });
    if (typeof MutationObserver === 'function') {
      new MutationObserver(function () { updateCount(); controls(); }).observe(track, { childList: true });
    }
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(function () { controls(); }).observe(track);
    }
    window.addEventListener('resize', controls);
    if (reduceMedia && reduceMedia.addEventListener) reduceMedia.addEventListener('change', controls);
    if (mobileMedia && mobileMedia.addEventListener) mobileMedia.addEventListener('change', controls);

    updateCount();
    controls();
    return { rail: rail, track: track, controls: controls };
  }

  var items = rails.map(setup).filter(Boolean);
  function refresh() { for (var i = 0; i < items.length; i++) items[i].controls(); }
  // Re-measure once layout settles (web fonts, width changes after first paint).
  window.requestAnimationFrame(refresh);
  window.addEventListener('load', refresh);
  if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') {
    doc.fonts.ready.then(refresh).catch(function () {});
  }
  window.BeaguStoreRail = Object.freeze({ count: items.length, refresh: refresh, isMobile: isMobile });
})();
