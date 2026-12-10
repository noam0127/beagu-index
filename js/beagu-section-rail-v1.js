/* DEV-0632: optional, presentation-only guide for long Baegu Index pages.
 * Never reads private survey values or changes authentication/data flows.
 */
(() => {
  'use strict';

  const page = location.pathname.split('/').pop();
  const pages = {
    'school-report.html': {
      root: 'mainContent',
      topics: [
        ['reportSchoolBasics', '학교 개요'],
        ['reportBasicCard', '배구지수'],
        ['reportSchoolFacts', '2026 학교정보'],
        ['reportSimilarSchools', '닮은 학교'],
        ['schoolAiTools', 'AI 상담'],
        ['reportFacilities', '한눈에 보는 학교'],
        ['reportHistory', '연도별 기록'],
        ['reportSurvey', '문항별 결과']
      ]
    },
    'survey.html': {
      root: 'main-content',
      topics: [
        ['tc-title', '조사 참여'],
        ['tc-collective', '2026 참여 현황'],
        ['tc-region-map-title', '지역별 참여'],
        ['tc-region-stories', '지역별 특징'],
        ['tc-promise', '함께하는 목표'],
        ['tc-date', '조사 기간'],
        ['tc-history', '역대 참여 기록'],
        ['tc-research-section', '교직문화 연구']
      ]
    }
  };
  const config = pages[page];
  if (!config) return;

  function init() {
    const root = document.getElementById(config.root);
    if (!root) return;

    // Transparent fixed text overlay: no toggle, popup, panel or reserved column.
    const rail = document.createElement('nav');
    rail.className = 'beagu-section-rail';
    rail.setAttribute('aria-label', '주제별 안내스크롤');
    rail.hidden = true;
    const list = document.createElement('ol');
    list.className = 'beagu-section-rail-list';
    rail.append(list);
    document.body.append(rail);

    let topics = [];
    let raf = 0;
    let scrollRaf = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const contentFrame = document.querySelector(page === 'school-report.html'
      ? 'main.layout' : '.survey-shell') || root;
    let preferredTopic = null;

    // Honor hidden content (including denied levels) and never list invisible sections.
    function visible(el) {
      return !!(el && el.isConnected && !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
        getComputedStyle(el).visibility === 'visible' && el.getClientRects().length &&
        el.getBoundingClientRect().height > 5);
    }

    function jump(item) {
      if (!visible(item.el)) {
        scheduleRefresh();
        return;
      }
      preferredTopic = item.el;
      // A focused landmark is understandable for keyboard and screen-reader users.
      item.el.classList.add('beagu-section-rail-target');
      if (!item.el.hasAttribute('tabindex')) item.el.setAttribute('tabindex', '-1');
      try { item.el.focus({preventScroll: true}); } catch (_) { item.el.focus(); }
      item.el.scrollIntoView({
        behavior: reducedMotion.matches ? 'auto' : 'smooth',
        block: 'start'
      });
      // The existing page navigation and browser Back behavior are unchanged.
    }

    function renderMenu() {
      const fragment = document.createDocumentFragment();
      topics.forEach((item, index) => {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'beagu-section-rail-link';
        button.textContent = item.label;
        button.setAttribute('aria-label', item.label + ' 위치로 이동');
        button.dataset.topicIndex = String(index);
        button.addEventListener('click', () => jump(item));
        li.append(button);
        fragment.append(li);
      });
      list.replaceChildren(fragment);
    }

    function collectTopics() {
      const result = [];
      for (const [id, label] of config.topics) {
        const el = document.getElementById(id);
        if (visible(el)) {
          let name = label;
          if (id === 'reportSurvey') {
            const title = document.getElementById('reportHeading')?.textContent?.trim() || '';
            const year = title.match(/^(202[3-6])년/);
            if (year) name = year[1] + ' 문항별 결과';
          }
          result.push({el, label:name});
        }
      }
      if (page === 'school-report.html') {
        const groups = document.querySelectorAll('#sections > .category-group');
        groups.forEach((el, index) => {
          if (!visible(el)) return;
          const title = el.querySelector('.group-title');
          const label = Array.from(title?.childNodes || [])
            .filter(node => node.nodeType === 3)
            .map(node => node.textContent.trim()).join(' ').trim();
          if (!label) return;
          if (!el.id) el.id = 'beaguRailGroup' + (index + 1);
          result.push({el, label: label.slice(0, 25)});
        });
      }
      // Keep anchors in the same order as the document.
      result.sort((a, b) => a.el === b.el ? 0 :
        (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1);
      return result;
    }

    function updateActive() {
      if (rail.hidden || !topics.length) return;
      const doc = document.documentElement;
      const scrollMax = Math.max(1, doc.scrollHeight - window.innerHeight);
      const boundary = Math.max(85, Math.min(190, window.innerHeight * 0.28));
      let active = 0;
      for (let i = 0; i < topics.length; i++) {
        if (topics[i].el.getBoundingClientRect().top <= boundary) active = i;
      }
      if (window.scrollY >= scrollMax - 8) active = topics.length - 1;
      // Two subjects can occupy a single desktop grid row; keep a clicked subject selected.
      const chosenIndex = topics.findIndex(item => item.el === preferredTopic);
      if (chosenIndex >= 0 && window.scrollY < scrollMax - 8) {
        const chosenTop = topics[chosenIndex].el.getBoundingClientRect().top;
        const activeTop = topics[active].el.getBoundingClientRect().top;
        if (chosenTop <= boundary && Math.abs(chosenTop - activeTop) <= 18) active = chosenIndex;
        else if (Math.abs(chosenTop - activeTop) > 18) preferredTopic = null;
      }
      const buttons = list.querySelectorAll('button');
      buttons.forEach((button, index) => {
        const isCurrent = index === active;
        button.classList.toggle('is-active', isCurrent);
        if (isCurrent) button.setAttribute('aria-current', 'location');
        else button.removeAttribute('aria-current');
      });
      // Keep the active label visible without moving the underlying page.
      const activeButton = buttons[active];
      if (activeButton && list.scrollHeight > list.clientHeight) {
        const itemRect = activeButton.getBoundingClientRect();
        const listRect = list.getBoundingClientRect();
        if (itemRect.top < listRect.top) list.scrollTop -= listRect.top - itemRect.top;
        else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
      }
    }

    function refresh() {
      // Basic school facts need no floating guide; keep the guide for other
      // long school panels and participation statistics at every viewport.
      if (!visible(root) || (page === 'school-report.html' &&
          (root.dataset.reportPanel || 'basics') === 'basics')) {
        topics = [];
        list.replaceChildren();
        rail.hidden = true;
        return;
      }
      const next = collectTopics();
      const longEnough = document.documentElement.scrollHeight > window.innerHeight * 1.55;
      if (next.length < 3 || !longEnough) {
        topics = [];
        list.replaceChildren();
        rail.hidden = true;
        return;
      }
      const changed = next.length !== topics.length ||
        next.some((item, i) => item.el !== topics[i].el || item.label !== topics[i].label);
      topics = next;
      if (changed) renderMenu();
      rail.hidden = false;
      updateActive();
    }

    function scheduleRefresh() {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        refresh();
      });
    }

    window.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        updateActive();
      });
    }, {passive: true});
    window.addEventListener('resize', scheduleRefresh, {passive: true});
    window.addEventListener('pageshow', scheduleRefresh);

    // Observe only the existing containers that change on year, tier, or data load.
    const observer = new MutationObserver(scheduleRefresh);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['hidden', 'class', 'style', 'data-tier', 'data-ready', 'data-report-panel']
    });
    for (const [id] of config.topics) {
      const el = document.getElementById(id);
      if (el && el !== root) observer.observe(el, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style']
      });
    }
    if (page === 'school-report.html') {
      // The merged facts card is one topic, but its independently authorized
      // child panels may become hidden or visible without a parent mutation.
      for (const id of ['reportPublicBasics2026', 'reportReferenceFacts']) {
        const child = document.getElementById(id);
        if (child) observer.observe(child, {
          attributes: true,
          attributeFilter: ['hidden', 'class', 'style']
        });
      }
      const reportHeading = document.getElementById('reportHeading');
      if (reportHeading) observer.observe(reportHeading, {childList: true, characterData: true, subtree: true});
      const groups = document.getElementById('sections');
      if (groups) observer.observe(groups, {childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'inert', 'style']});
      document.getElementById('questionSearch')?.addEventListener('input', scheduleRefresh);
    } else {
      const map = document.getElementById('tc-region-map');
      if (map) observer.observe(map, {childList: true});
      const dashboard = document.getElementById('tc-dashboard');
      if (dashboard) observer.observe(dashboard, {
        attributes: true,
        attributeFilter: ['hidden', 'class', 'style', 'data-tier', 'data-ready']
      });
    }
    // Actual content height can change on image load or async render without a tab mutation.
    if (typeof ResizeObserver === 'function') {
      const resizeObserver = new ResizeObserver(scheduleRefresh);
      resizeObserver.observe(contentFrame);
      if (contentFrame !== root) resizeObserver.observe(root);
    }
    window.addEventListener('load', scheduleRefresh, {once: true});
    refresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();