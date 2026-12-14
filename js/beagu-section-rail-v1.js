/* Retired right-edge contents guide. Cached older pages may still load this file. */
(() => {
  'use strict';
  const removeGuide = () => {
    document.querySelectorAll('.beagu-section-rail').forEach(rail => rail.remove());
  };
  removeGuide();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', removeGuide, {once: true});
  }
  window.addEventListener('pageshow', removeGuide);
})();
