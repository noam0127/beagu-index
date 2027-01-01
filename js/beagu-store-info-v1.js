/* v2.02.45(2027-01-01 · 로컬 후보) · 스토어 상품 요약 설명 팝오버
 * - 석담님 지시: 스토어에 길게 늘어놓던 상시 설명문을 「해당 상품을 클릭하거나 커서를 두면 나오는 설명문」으로 요약해 옮긴다.
 * - 트리거: 상품 카드 이름 옆 ⓘ 버튼([data-store-info]). 그 버튼에
 *     · 마우스를 올리면(pointerover, 데스크탑) / 키보드 포커스(focusin) / 탭·클릭(click, 핀 고정)에
 *     · store.html 의 <template id="storeBollyHint"> 같은 템플릿 내용을 팝오버(#storeInfoPop)로 보여 준다.
 * - 닫기: Esc · 바깥 pointerdown/click · 포커스 이탈 · 포인터가 버튼/팝오버 밖으로 나감(짧은 지연) · 스크롤 · 리사이즈.
 * - 접근성: role="tooltip" · 트리거에 aria-expanded / aria-controls, 열려 있을 때 aria-describedby=storeInfoPop.
 * - 팝오버는 body 끝에 position:fixed 로 붙여 가로 레일 트랙(overflow-x:auto)에 잘리지 않게 한다.
 * - 카드 렌더는 js/beagu-store-v1.js 가 다시 그리므로(표정 칩 클릭·구매 후 load) 여기서는 문서 이벤트 위임만 한다.
 * - 기존 기능(표정 미리보기 · 구매 · 적용 · 가로 레일)은 건드리지 않는다.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;
  var POP_ID = 'storeInfoPop';
  var BTN_SEL = '[data-store-info]';
  var pop = null, currentBtn = null, pinned = false, hideTimer = 0, shownAt = 0;

  function ensurePop() {
    if (pop && pop.isConnected) return pop;
    pop = doc.getElementById(POP_ID);
    if (!pop) {
      pop = doc.createElement('div');
      pop.id = POP_ID;
      pop.className = 'beagu-store-info-pop';
      pop.setAttribute('role', 'tooltip');
      pop.hidden = true;
      doc.body.appendChild(pop);
    }
    return pop;
  }

  function templateFor(id) {
    var node = id ? doc.getElementById(id) : null;
    return node && node.tagName === 'TEMPLATE' ? node : null;
  }

  function fill(btn) {
    var tpl = templateFor(btn.getAttribute('data-store-info'));
    if (!tpl || !tpl.content) return false;
    pop.replaceChildren(tpl.content.cloneNode(true));
    return true;
  }

  function position() {
    if (!pop || pop.hidden || !currentBtn) return;
    if (!currentBtn.isConnected) { close(); return; }
    var rect = currentBtn.getBoundingClientRect();
    var box = pop.getBoundingClientRect();
    var vw = root.innerWidth || doc.documentElement.clientWidth || 0;
    var vh = root.innerHeight || doc.documentElement.clientHeight || 0;
    var pad = 12, gap = 8;
    var left = rect.right - box.width; // 오른쪽 정렬(ⓘ 버튼이 카드 오른쪽 끝)
    if (left < pad) left = pad;
    if (left + box.width > vw - pad) left = Math.max(pad, vw - pad - box.width);
    var top = rect.top - box.height - gap; // 카드 아래쪽 구매 버튼을 가리지 않게 위쪽 우선
    if (top < pad) top = rect.bottom + gap;
    if (top + box.height > vh - pad) top = Math.max(pad, vh - pad - box.height);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function detach(btn) {
    if (!btn) return;
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-describedby');
  }

  function show(btn, pin) {
    if (!btn || !btn.isConnected) return;
    root.clearTimeout(hideTimer);
    hideTimer = 0;
    ensurePop();
    if (currentBtn !== btn) {
      if (currentBtn && currentBtn !== btn) detach(currentBtn);
      if (!fill(btn)) return;
      currentBtn = btn;
      pinned = !!pin;
    } else if (pin) {
      pinned = true;
    }
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-describedby', POP_ID);
    shownAt = Date.now();
    position();
  }

  function close() {
    root.clearTimeout(hideTimer);
    hideTimer = 0;
    pinned = false;
    if (currentBtn) detach(currentBtn);
    currentBtn = null;
    if (pop) pop.hidden = true;
  }

  function hideSoon(delay) {
    root.clearTimeout(hideTimer);
    hideTimer = root.setTimeout(function () {
      hideTimer = 0;
      if (!pinned) close();
    }, delay);
  }

  function triggerOf(target) {
    return target && target.closest ? target.closest(BTN_SEL) : null;
  }

  // ── 마우스 호버(데스크탑). 터치의 pointerover 는 무시하고 click 이 맡는다.
  doc.addEventListener('pointerover', function (event) {
    if (event.pointerType === 'touch') return;
    var btn = triggerOf(event.target);
    if (btn) {
      if (event.relatedTarget && btn.contains(event.relatedTarget)) return;
      if (currentBtn === btn && pop && !pop.hidden) { root.clearTimeout(hideTimer); return; }
      show(btn, false);
      return;
    }
    if (pop && !pop.hidden && pop.contains(event.target)) root.clearTimeout(hideTimer);
  });
  doc.addEventListener('pointerout', function (event) {
    if (event.pointerType === 'touch') return;
    if (pinned || !pop || pop.hidden) return;
    var target = event.target, to = event.relatedTarget;
    var btn = triggerOf(target);
    var onTrigger = !!btn && btn === currentBtn;
    var inPop = !!target && pop.contains(target);
    if (!onTrigger && !inPop) return;
    if (to && ((btn && btn.contains(to)) || pop.contains(to))) return;
    hideSoon(140);
  });

  // ── 키보드 포커스: ⓘ 버튼이 포커스를 받으면 여는 설명(aria-describedby).
  doc.addEventListener('focusin', function (event) {
    var target = event.target;
    var btn = triggerOf(target);
    if (btn) {
      if (currentBtn === btn && pop && !pop.hidden) { root.clearTimeout(hideTimer); return; }
      show(btn, false);
      return;
    }
    if (pop && pop.contains(target)) { root.clearTimeout(hideTimer); return; }
    if (currentBtn) close();
  });
  doc.addEventListener('focusout', function (event) {
    if (!currentBtn || !pop || pop.hidden) return;
    var target = event.target, to = event.relatedTarget;
    var btn = triggerOf(target);
    var inside = (btn && btn === currentBtn) || (target && pop.contains(target));
    if (!inside) return;
    if (to && ((currentBtn && currentBtn.contains(to)) || pop.contains(to))) return;
    close();
  });

  // ── 클릭·탭: 핀 고정 토글. 바깥 클릭은 pointerdown 에서 닫는다.
  doc.addEventListener('pointerdown', function (event) {
    if (!currentBtn) return;
    var target = event.target;
    if (target && target.closest && (target.closest(BTN_SEL) || (pop && pop.contains(target)))) return;
    close();
  }, true);
  doc.addEventListener('click', function (event) {
    var btn = triggerOf(event.target);
    if (btn) {
      if (currentBtn === btn && pinned) { close(); return; }
      show(btn, true);
      return;
    }
    if (currentBtn && !(pop && pop.contains(event.target))) close();
  });

  // ── Esc · 스크롤 · 리사이즈 · 페이지 이탈
  doc.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' && event.key !== 'Esc') return;
    if (!currentBtn) return;
    var btn = currentBtn;
    close();
    try { if (btn.isConnected) btn.focus({ preventScroll: true }); } catch (_) {}
  });
  root.addEventListener('scroll', function () {
    if (!currentBtn) return;
    if (Date.now() - shownAt < 150) return; // 포커스 이동으로 생긴 스크롤은 무시
    close();
  }, true);
  root.addEventListener('resize', function () { if (currentBtn) close(); });
  root.addEventListener('pagehide', function () { if (currentBtn) close(); });

  root.BeaguStoreInfo = Object.freeze({
    close: close,
    current: function () { return currentBtn; },
    isPinned: function () { return pinned; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
