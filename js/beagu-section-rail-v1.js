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
        ['reportBasicCard', '한눈에 보기'],
        ['reportPublicBasics2026', '2026 학교정보'],
        ['reportSimilarSchools', '닮은 학교'],
        ['reportReferenceFacts', '추가 학교정보'],
        ['schoolAiTools', 'AI 상담'],
        ['reportFacilities', '학교 시설'],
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

  // Follow the live desktop workspace gutter rather than a fixed pixel breakpoint.
  function guidePlacement(viewportWidth, rightGutter, desktopPointer) {
    const width = Math.max(0, Number(viewportWidth) || 0);
    const gutter = Math.max(0, Number(rightGutter) || 0);
    const wide = width >= 1100 && !!desktopPointer && gutter >= 190;
    const railWidth = wide ? 150 : width <= 600 ? 34 : 40;
    const padding = wide ? 18 : 10;
    const right = Math.max(width <= 600 ? 5 : 8, Math.round(gutter - railWidth - padding));
    return {wide, right};
  }

  function init() {
    const root = document.getElementById(config.root);
    if (!root) return;

    const rail = document.createElement('aside');
    rail.className = 'beagu-section-rail';
    rail.setAttribute('aria-label', '주제별 안내스크롤');
    rail.hidden = true;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'beagu-section-rail-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'beaguSectionRailMenu');
    toggle.setAttribute('aria-label', '주제별 목차 열기');
    const toggleIcon = document.createElement('span');
    toggleIcon.className = 'beagu-section-rail-icon';
    toggleIcon.setAttribute('aria-hidden', 'true');
    toggleIcon.textContent = '☷';
    const toggleTitle = document.createElement('span');
    toggleTitle.textContent = '목차';
    const count = document.createElement('span');
    count.className = 'beagu-section-rail-count';
    count.textContent = '1/1';
    const track = document.createElement('span');
    track.className = 'beagu-section-rail-track';
    track.setAttribute('aria-hidden', 'true');
    const trackFill = document.createElement('span');
    trackFill.className = 'beagu-section-rail-track-fill';
    track.append(trackFill);
    toggle.append(toggleIcon, toggleTitle, count, track);

    const panel = document.createElement('nav');
    panel.className = 'beagu-section-rail-panel';
    panel.id = 'beaguSectionRailMenu';
    panel.setAttribute('aria-label', '현재 페이지 주제별 바로가기');
    const heading = document.createElement('strong');
    heading.className = 'beagu-section-rail-heading';
    heading.textContent = '이 페이지의 목차';
    const current = document.createElement('span');
    current.className = 'beagu-section-rail-current';
    current.textContent = '현재 주제';
    const progress = document.createElement('span');
    progress.className = 'beagu-section-rail-progress';
    progress.setAttribute('aria-hidden', 'true');
    const progressFill = document.createElement('span');
    progressFill.className = 'beagu-section-rail-progress-fill';
    progress.append(progressFill);
    const list = document.createElement('ol');
    list.className = 'beagu-section-rail-list';
    panel.append(heading, current, progress, list);
    rail.append(toggle, panel);
    document.body.append(rail);

    let topics = [];
    let raf = 0;
    let scrollRaf = 0;
    let expanded = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const desktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const contentFrame = document.querySelector(page === 'school-report.html'
      ? 'main.layout' : '.survey-shell') || root;
    let preferredTopic = null;

    function placeRail() {
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const rightGutter = viewportWidth - contentFrame.getBoundingClientRect().right;
      const placement = guidePlacement(viewportWidth, rightGutter, desktopPointer.matches);
      const wasWide = rail.dataset.wide === 'true';
      rail.dataset.wide = String(placement.wide);
      rail.style.setProperty('--beagu-guide-right', placement.right + 'px');
      if (wasWide && !placement.wide) collapse();
    }

    // Honor hidden content (including denied levels) and never list invisible sections.
    function visible(el) {
      return !!(el && el.isConnected && !el.closest('[hidden], [inert], [aria-hidden="true"]') &&
        getComputedStyle(el).visibility === 'visible' && el.getClientRects().length &&
        el.getBoundingClientRect().height > 5);
    }

    function collapse() {
      expanded = false;
      rail.dataset.open = 'false';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', '주제별 목차 열기');
    }

    function jump(item) {
      if (!visible(item.el)) {
        scheduleRefresh();
        return;
      }
      collapse();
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
      const percent = Math.max(0, Math.min(100, Math.round(100 * window.scrollY / scrollMax)));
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
      trackFill.style.height = percent + '%';
      progressFill.style.width = percent + '%';
      const buttons = list.querySelectorAll('button');
      buttons.forEach((button, index) => {
        const isCurrent = index === active;
        button.classList.toggle('is-active', isCurrent);
        if (isCurrent) button.setAttribute('aria-current', 'location');
        else button.removeAttribute('aria-current');
      });
      count.textContent = (active + 1) + '/' + topics.length;
      current.textContent = topics[active].label;
      toggle.title = '현재: ' + topics[active].label + ' · 목차 열기';
    }

    function refresh() {
      if (!visible(root)) {
        topics = [];
        list.replaceChildren();
        rail.hidden = true;
        collapse();
        return;
      }
      placeRail();
      const next = collectTopics();
      const longEnough = document.documentElement.scrollHeight > window.innerHeight * 1.55;
      if (next.length < 3 || !longEnough) {
        topics = [];
        list.replaceChildren();
        rail.hidden = true;
        collapse();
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

    toggle.addEventListener('click', () => {
      expanded = !expanded;
      rail.dataset.open = String(expanded);
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', expanded ? '주제별 목차 닫기' : '주제별 목차 열기');
      if (expanded) {
        // Scroll only the guide list, not the underlying document.
        const activeButton = list.querySelector('[aria-current="location"]');
        if (activeButton) list.scrollTop = Math.max(0,
          activeButton.offsetTop - list.offsetTop - list.clientHeight / 2);
      }
    });
    document.addEventListener('pointerdown', event => {
      if (expanded && !rail.contains(event.target)) collapse();
    }, {passive: true});
    rail.addEventListener('keydown', event => {
      if (event.key === 'Escape' && expanded) {
        collapse();
        toggle.focus();
      }
    });
    window.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        updateActive();
      });
    }, {passive: true});
    window.addEventListener('resize', scheduleRefresh, {passive: true});
    if (desktopPointer.addEventListener) desktopPointer.addEventListener('change', scheduleRefresh);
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