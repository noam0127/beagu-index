/* v2.02.04 · 크리스마스 브랜드 장식 — 2026-12-25(KST) 하루만.
 * KST 기준 2026-12-26 00:00이 지나면 아무것도 하지 않고, 이미 붙은 장식도 자동으로 떼어 낸다.
 * 페이지마다 브랜드 마크업이 달라도(.bolly-side .brand, .beagu-unified-header .beagu-unified-brand,
 * 사이드바 .beagu-menu-brand, 모바일 서랍 .beagu-pocket-brand) 공통으로 is-xmas 클래스를 붙여
 * 🎄·❄·빨강/초록 장식을 보여 준다. 로고 자산은 바꾸지 않는다. */
(function () {
  'use strict';
  var START = Date.UTC(2026, 11, 24, 15, 0, 0); // 2026-12-25 00:00:00 KST
  var END = Date.UTC(2026, 11, 25, 15, 0, 0);   // 2026-12-26 00:00:00 KST
  var now = Date.now();
  if (!(now >= START && now < END)) return;
  var SELECTOR = '.bolly-side .brand, .beagu-unified-header .beagu-unified-brand, .beagu-unified-brand, .beagu-menu-brand, .beagu-pocket-brand';
  var STYLE_ID = 'beaguChristmasBrandStyle';
  var CSS = [
    '.bolly-side .brand.is-xmas{position:relative;color:#b91c1c!important}',
    '.bolly-side .brand.is-xmas small{color:#15803d!important}',
    '.bolly-side .brand.is-xmas::before{content:"🎄 "}',
    '.bolly-side .brand.is-xmas::after{content:"❄";position:absolute;right:10px;top:10px;font-size:13px;line-height:1;color:#38bdf8;text-shadow:0 0 6px rgba(56,189,248,.55);pointer-events:none;animation:beaguXmasTwinkle 2.4s ease-in-out infinite}',
    'html body :is(.beagu-unified-header,.shell>.top) a.beagu-unified-brand.beagu-wordmark.is-xmas{position:relative;color:#b91c1c!important}',
    'html body :is(.beagu-unified-header,.shell>.top) a.beagu-unified-brand.beagu-wordmark.is-xmas .beagu-unified-name{color:#b91c1c!important}',
    'html body :is(.beagu-unified-header,.shell>.top) a.beagu-unified-brand.beagu-wordmark.is-xmas .beagu-unified-name-accent{color:#15803d!important}',
    '.beagu-unified-brand.is-xmas{position:relative}',
    '.beagu-unified-brand.is-xmas::before{content:"🎄";display:inline-block;margin-right:4px;font-size:.92em;line-height:1;transform:translateY(-1px)}',
    'h1#beaguLandingTitle a.beagu-unified-brand.is-xmas::before{position:absolute;left:-1.05em;top:50%;transform:translateY(-52%);margin:0;font-size:.88em}',
    'h1#beaguLandingTitle a.beagu-unified-brand.is-xmas::after{right:0;top:-3px;font-size:10px}',
    '.beagu-unified-brand.is-xmas::after{content:"❄";position:absolute;top:-7px;right:-13px;font-size:12px;line-height:1;color:#38bdf8;text-shadow:0 0 6px rgba(56,189,248,.55);pointer-events:none;animation:beaguXmasTwinkle 2.4s ease-in-out infinite}',
    'html body #beagu-primary-nav.beagu-home-service-nav > a.beagu-unified-brand.is-xmas{color:#b91c1c!important}',
    'html body #beagu-primary-nav.beagu-home-service-nav > a.beagu-unified-brand.is-xmas .beagu-unified-name{color:#b91c1c!important}',
    'html body #beagu-primary-nav.beagu-home-service-nav > a.beagu-unified-brand.is-xmas .beagu-unified-name-accent{color:#15803d!important}',
    'html body #beagu-primary-nav.beagu-home-service-nav > a.beagu-unified-brand.is-xmas::before{content:"🎄 "!important;display:inline-block!important}',
    'html body #beagu-primary-nav.beagu-home-service-nav > a.beagu-menu-brand.is-xmas::before{content:"🎄 "!important;display:inline-block!important}',
    '.beagu-menu-brand.is-xmas{position:relative}',
    '.beagu-menu-brand.is-xmas strong{color:#b91c1c!important}',
    '.beagu-menu-brand.is-xmas strong::before{content:"🎄 "}',
    '.beagu-menu-brand.is-xmas small{color:#15803d!important}',
    '.beagu-menu-brand.is-xmas::after{content:"❄";position:absolute;right:12px;top:8px;font-size:14px;line-height:1;color:#38bdf8;text-shadow:0 0 6px rgba(56,189,248,.55);pointer-events:none;animation:beaguXmasTwinkle 2.4s ease-in-out infinite}',
    '.beagu-pocket-brand.is-xmas{position:relative}',
    '.beagu-pocket-brand.is-xmas strong{color:#b91c1c!important}',
    '.beagu-pocket-brand.is-xmas strong::before{content:"🎄 "}',
    '.beagu-pocket-brand.is-xmas small{color:#15803d!important}',
    '.beagu-pocket-brand.is-xmas::after{content:"❄";position:absolute;right:14px;top:8px;font-size:14px;line-height:1;color:#38bdf8;text-shadow:0 0 6px rgba(56,189,248,.55);pointer-events:none;animation:beaguXmasTwinkle 2.4s ease-in-out infinite}',
    '@keyframes beaguXmasTwinkle{0%,100%{opacity:.55;transform:scale(.92)}50%{opacity:1;transform:scale(1.12)}}',
    '@media(prefers-reduced-motion:reduce){.is-xmas::after{animation:none!important}}'
  ].join('\n');

  function addStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }
  function mark(el) {
    if (el && el.classList && !el.classList.contains('is-xmas')) el.classList.add('is-xmas');
  }
  function decorate(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var nodes = scope.querySelectorAll(SELECTOR);
    for (var i = 0; i < nodes.length; i++) mark(nodes[i]);
    if (root && root.nodeType === 1 && root.matches && root.matches(SELECTOR)) mark(root);
  }
  function undecorate() {
    var nodes = document.querySelectorAll('.is-xmas');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.remove('is-xmas');
    var style = document.getElementById(STYLE_ID);
    if (style && style.parentNode) style.parentNode.removeChild(style);
  }
  function start() {
    addStyle();
    decorate(document);
    var observer = null;
    if (window.MutationObserver && document.body) {
      observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) if (added[j].nodeType === 1) decorate(added[j]);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
    window.setTimeout(function () {
      if (observer) { try { observer.disconnect(); } catch (_) {} }
      undecorate();
    }, Math.max(0, END - Date.now()));
    window.addEventListener('pagehide', function () { if (observer) { try { observer.disconnect(); } catch (_) {} } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
