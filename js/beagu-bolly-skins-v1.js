/* v2.02.28 · 볼리 캐릭터 스킨 4종 + 표정 5종 (기본 볼리 포함 모든 볼리에 기본 적용)
 * - 스킨(외형)만 상품이다(표정은 상품이 아니라 기본 세팅).
 * - 가격·보유·적용의 권위는 서버(store_items_v1 kind='bolly_skin' · beagu-level-api)다.
 *   이 파일은 미리보기 SVG와 브라우저 표시(적용된 스킨 id)만 다룬다. 로그인 전/서버 준비 전에는 기본 볼리.
 * - 적용한 스킨은 홈·기본대화(#bolly-avatar), AI대화, 미니볼리 위젯(#beaguBwFab .beagu-bw-anim),
 *   배구 토스 게임(BeaguBollyToss)이 같은 값을 읽어 그린다.
 */
(function (root) {
  'use strict';
  if (root.BeaguBollySkins) return;
  var KEY = 'beagu-bolly-skin-v1';
  var EXPRESSIONS = ['idle', 'thinking', 'happy', 'toss', 'comfort'];
  var SKINS = [
    { id: 'bolly_base', name: '기본 볼리', tagline: '크림빛 배구공 볼리 · 무료 기본', price_points: 0, body: ['#fffaf0', '#f7ecd9', '#ecdcc0'], stroke: '#e3d3b4', stitch: '#d9c8a6', blush: '#f4b8c4', accent: 'none', ornament: 'none' },
    { id: 'bolly_rose', name: '리본 로즈 볼리', tagline: '소프트 핑크 · 미니 리본 · 발그레한 볼', price_points: 60, body: ['#fff5f8', '#ffdfe9', '#f7bfd2'], stroke: '#eeb3c7', stitch: '#e59ab4', blush: '#f28fab', accent: '#d8577f', ornament: 'ribbon' },
    { id: 'bolly_lavender', name: '라벤더 티타임 볼리', tagline: '파스텔 라벤더 · 진주와 별 반짝임', price_points: 90, body: ['#faf6ff', '#e9dcff', '#d1bbf5'], stroke: '#c6aeea', stitch: '#b394de', blush: '#e6b7e8', accent: '#7a57c2', ornament: 'stars' },
    { id: 'bolly_sage', name: '세이지 플로럴 볼리', tagline: '차분한 세이지 민트 · 작은 꽃잎과 잎사귀', price_points: 120, body: ['#f5fbf6', '#dcefe1', '#b9dcc6'], stroke: '#a9d1b8', stitch: '#8fbf9f', blush: '#eebfc4', accent: '#4f8c67', ornament: 'floral' },
    { id: 'bolly_gold', name: '골드 문라이트 볼리', tagline: '크림·샴페인 골드 · 초승달과 우아한 안경', price_points: 150, body: ['#fffdf5', '#fbefcf', '#efdca4'], stroke: '#e2c97f', stitch: '#d4b561', blush: '#f0c1a6', accent: '#a97f1f', ornament: 'moon' }
  ];
  function byId(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }
  function setSkin(id) {
    if (!/^[a-z0-9_]{3,40}$/.test(String(id || ''))) id = 'bolly_base';
    try { root.localStorage.setItem(KEY, id); } catch (_) {}
    applyToDocument();
    try { root.dispatchEvent(new CustomEvent('beagu:bolly-skin-change', { detail: { id: id } })); } catch (_) {}
    return id;
  }
  function current() {
    try { var v = root.localStorage.getItem(KEY); if (v) return byId(v).id; } catch (_) {}
    return 'bolly_base';
  }
  var EXPR = {
    idle: { eye: 'open', mouth: 'smile' },
    thinking: { eye: 'think', mouth: 'small' },
    happy: { eye: 'wink', mouth: 'big' },
    toss: { eye: 'wide', mouth: 'o' },
    comfort: { eye: 'closed', mouth: 'soft' }
  };
  function eyes(kind, accent) {
    if (kind === 'closed') return '<path d="M38 58 Q47 64 56 58" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/><path d="M64 58 Q73 64 82 58" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/>';
    if (kind === 'wink') return '<g class="bolly-eye"><circle cx="47" cy="59" r="4" fill="#4a3f30"/><circle cx="48.6" cy="57.4" r="1.4" fill="#fff"/><path d="M65 60 Q73 52 81 60" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/></g>';
    if (kind === 'wide') return '<g class="bolly-eye"><circle cx="46" cy="58" r="5.2" fill="#4a3f30"/><circle cx="74" cy="58" r="5.2" fill="#4a3f30"/><circle cx="48" cy="56" r="1.6" fill="#fff"/><circle cx="76" cy="56" r="1.6" fill="#fff"/></g>';
    if (kind === 'think') return '<g class="bolly-eye"><circle cx="49" cy="59" r="3.8" fill="#4a3f30"/><circle cx="73" cy="59" r="3.8" fill="#4a3f30"/></g><path d="M40 46 Q47 42 54 45" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/><path d="M68 45 Q75 42 82 46" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/>';
    return '<g class="bolly-eye"><circle cx="47" cy="59" r="3.8" fill="#4a3f30"/><circle cx="73" cy="59" r="3.8" fill="#4a3f30"/><circle cx="48.4" cy="57.5" r="1.3" fill="#fff"/><circle cx="74.4" cy="57.5" r="1.3" fill="#fff"/></g>';
  }
  // v2.02.32b(석담님 2026-12-28 IMG_7755): 생각 중(is-thinking / bolly-thinking)에만 펼쳐지는 작은 노트북 — 기본 볼리·스킨 모두 같은 모양.
  var LAPTOP_SVG = '<g class="bolly-laptop" aria-hidden="true"><g class="beagu-bw-laptop-inner bolly-laptop-inner"><path d="M36.5 66h47a5 5 0 0 1 4.9 4.3l5.6 26.1a4 4 0 0 1-3.9 4.9H31.9a4 4 0 0 1-3.9-4.9l5.6-26.1A5 5 0 0 1 36.5 66z" fill="#3b5578" stroke="#17325c" stroke-width="2.2" stroke-linejoin="round"/><g fill="none" stroke="#8fc4ff" stroke-width="2" stroke-linecap="round"><path class="beagu-bw-code-line bolly-code-line b1" d="M45 72.5h11"/><path class="beagu-bw-code-line bolly-code-line b2" d="M45 76.5h18"/><path class="beagu-bw-code-line bolly-code-line b3" d="M45 80.5h7"/></g><circle cx="65" cy="91" r="5.2" fill="#eef3fa" stroke="#17325c" stroke-width="1.4"/><path d="M60 89.6c3.3 2.3 6.7 2.3 10 0M65 86.2c-1.5 3.1-1.5 6.2 0 9.3" fill="none" stroke="#3b5578" stroke-width="1.2" stroke-linecap="round"/><path d="M29.5 99.5h61l5.2 6.3a2.3 2.3 0 0 1-1.8 3.8H26.1a2.3 2.3 0 0 1-1.8-3.8z" fill="#eef3fa" stroke="#17325c" stroke-width="2" stroke-linejoin="round"/></g></g>';
  function mouth(kind) {
    if (kind === 'big') return '<path d="M50 70 Q60 83 70 70 Q60 74 50 70Z" fill="#4a3f30"/>';
    if (kind === 'o') return '<ellipse cx="60" cy="73" rx="5" ry="6" fill="#4a3f30"/>';
    if (kind === 'small') return '<path d="M56 72 Q60 74 64 72" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/>';
    if (kind === 'soft') return '<path d="M52 71 Q60 77 68 71" fill="none" stroke="#4a3f30" stroke-width="2.8" stroke-linecap="round"/>';
    return '<path d="M54 70 Q60 75.5 66 70" fill="none" stroke="#4a3f30" stroke-width="2.8" stroke-linecap="round"/>';
  }
  function ornament(skin) {
    var a = skin.accent;
    if (skin.ornament === 'ribbon') return '<path d="M60 12 Q46 2 38 12 Q46 18 60 18 Q74 18 82 12 Q74 2 60 12Z" fill="' + a + '" opacity=".9"/><circle cx="60" cy="16" r="4" fill="' + a + '"/>';
    if (skin.ornament === 'stars') return '<path d="M22 24 l3 6 6 1 -4.5 4.5 1 6-5.5-3-5.5 3 1-6L13 31l6-1z" fill="' + a + '" opacity=".85"/><path d="M98 30 l2.4 5 5 .8 -3.6 3.6 .8 5-4.6-2.4-4.6 2.4 .8-5-3.6-3.6 5-.8z" fill="' + a + '" opacity=".8"/><circle cx="96" cy="18" r="3" fill="' + a + '" opacity=".7"/>';
    if (skin.ornament === 'floral') return '<g fill="' + a + '" opacity=".85"><circle cx="26" cy="24" r="4"/><circle cx="33" cy="20" r="3"/><circle cx="30" cy="30" r="2.6"/><circle cx="96" cy="88" r="4"/><circle cx="89" cy="94" r="2.8"/></g><path d="M30 96 Q42 88 50 96" fill="none" stroke="' + a + '" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>';
    if (skin.ornament === 'moon') return '<path d="M92 20 A12 12 0 1 0 104 36 A9.5 9.5 0 1 1 92 20Z" fill="' + a + '" opacity=".9"/><circle cx="24" cy="88" r="2.2" fill="' + a + '"/><circle cx="34" cy="96" r="1.4" fill="' + a + '"/>';
    return '';
  }
  function svgString(skinId, expression) {
    var s = byId(skinId), ex = EXPR[expression] || EXPR.idle;
    var glasses = s.ornament === 'moon' ? '<g fill="none" stroke="' + s.accent + '" stroke-width="2.4"><circle cx="47" cy="59" r="10"/><circle cx="73" cy="59" r="10"/><path d="M57 59 h6"/></g>' : '';
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="bs-' + s.id + '" cx="38%" cy="30%" r="80%"><stop offset="0%" stop-color="' + s.body[0] + '"/><stop offset="55%" stop-color="' + s.body[1] + '"/><stop offset="100%" stop-color="' + s.body[2] + '"/></radialGradient></defs>' +
      '<circle cx="60" cy="60" r="52" fill="url(#bs-' + s.id + ')"/>' +
      '<path d="M12 42 Q46 58 42 114" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M46 8 Q64 34 108 28" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<ellipse cx="40" cy="34" rx="17" ry="10" fill="#ffffff" opacity=".55" transform="rotate(-24 40 34)"/>' +
      '<circle cx="60" cy="60" r="52" fill="none" stroke="' + s.stroke + '" stroke-width="2"/>' +
      eyes(ex.eye, s.accent) + glasses + mouth(ex.mouth) +
      '<ellipse cx="37" cy="68" rx="6" ry="4" fill="' + s.blush + '" opacity=".8"/>' +
      '<ellipse cx="83" cy="68" rx="6" ry="4" fill="' + s.blush + '" opacity=".8"/>' +
      ornament(s) + LAPTOP_SVG + '</svg>';
  }
  function svg(skinId, expression) {
    var d = root.document; if (!d) return null;
    var box = d.createElement('span'); box.className = 'beagu-bolly-svg';
    box.innerHTML = svgString(skinId, expression);
    return box.firstChild;
  }
  function expressionFromFace(href) {
    var h = String(href || '');
    if (/think/.test(h)) return 'thinking';
    if (/happy|wink|spark|laugh/.test(h)) return 'happy';
    if (/comfort|hug|soft/.test(h)) return 'comfort';
    if (/toss/.test(h)) return 'toss';
    return 'idle';
  }
  var applied = new WeakSet();
  // v2.02.34a(로컬 배치 37차): 스킨 적용 시 페이지의 <svg> 안에 <svg>를 다시 넣으면(중첩 svg)
  // 스케일이 한 번 더 먹어 아바타가 작게 어긋나 그려진다. svgString()의 바깥 <svg>는 벗겨 내고
  // 안쪽 그림만 페이지 <svg>(viewBox 0 0 120 120)에 옮겨 그린다. 표정(#bolly-face href 변경)은
  // 원래 use 노드를 MutationObserver로 지켜보다가 다시 그리고, 기본 볼리로 돌아오면 원래 노드를 그대로 되돌린다.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var avatarStates = typeof WeakMap === 'function' ? new WeakMap() : null;
  function skinFragment(d, skinId, expression) {
    var holder = d.createElementNS(SVG_NS, 'svg');
    holder.innerHTML = svgString(skinId, expression);
    var rootSvg = holder.firstChild, frag = d.createDocumentFragment();
    while (rootSvg && rootSvg.firstChild) frag.appendChild(rootSvg.firstChild);
    return frag;
  }
  function bindAvatar(svgEl) {
    if (!svgEl || !avatarStates) return null;
    var st = avatarStates.get(svgEl);
    if (st) return st;
    st = { base: Array.prototype.slice.call(svgEl.childNodes), use: null, observer: null, rendered: null };
    for (var i = 0; i < st.base.length; i++) {
      var n = st.base[i];
      if (n && n.nodeType === 1 && n.id === 'bolly-face') { st.use = n; break; }
    }
    avatarStates.set(svgEl, st);
    if (st.use && typeof MutationObserver === 'function') {
      st.observer = new MutationObserver(function () {
        var sk = current();
        if (sk === 'bolly_base') return;
        paintAvatar(svgEl, st, sk, expressionFromFace(st.use.getAttribute('href')));
      });
      st.observer.observe(st.use, { attributes: true, attributeFilter: ['href'] });
    }
    return st;
  }
  function paintAvatar(svgEl, st, skin, expression) {
    svgEl.textContent = '';
    svgEl.appendChild(skinFragment(root.document, skin, expression));
    st.rendered = skin;
    svgEl.classList.add('beagu-bolly-skin-active');
  }
  function restoreAvatar(svgEl, st) {
    svgEl.textContent = '';
    for (var i = 0; i < st.base.length; i++) svgEl.appendChild(st.base[i]);
    st.rendered = null;
    svgEl.classList.remove('beagu-bolly-skin-active');
  }
  function applyAvatar(svgEl, host) {
    if (!svgEl || !svgEl.parentNode) return;
    if (host && applied.has(host)) return;
    if (host) applied.add(host);
    var skin = current();
    if (skin === 'bolly_base') return;
    var use = svgEl.querySelector('#bolly-face') || svgEl.querySelector('use[id="bolly-face"]');
    var expr = expressionFromFace(use ? use.getAttribute('href') : '');
    svgEl.innerHTML = svgString(skin, expr);
    if (use && typeof MutationObserver === 'function') {
      var ob = new MutationObserver(function () {
        var e = expressionFromFace(use.getAttribute('href'));
        svgEl.innerHTML = svgString(current(), e);
      });
      ob.observe(use, { attributes: true, attributeFilter: ['href'] });
    }
  }
  function applyToDocument() {
    var d = root.document; if (!d) return;
    var skin = current();
    var avatarSvg = d.querySelector('#bolly-avatar > svg');
    if (avatarSvg) {
      var st = bindAvatar(avatarSvg);
      if (skin === 'bolly_base') {
        if (st) restoreAvatar(avatarSvg, st);
        else avatarSvg.classList.remove('beagu-bolly-skin-active');
      } else if (st) {
        paintAvatar(avatarSvg, st, skin, expressionFromFace(st.use ? st.use.getAttribute('href') : ''));
      } else {
        avatarSvg.textContent = '';
        avatarSvg.appendChild(skinFragment(d, skin, 'idle'));
        avatarSvg.classList.add('beagu-bolly-skin-active');
      }
    }
    var fabAnim = d.querySelector('#beaguBwFab .beagu-bw-anim');
    if (fabAnim) { fabAnim.innerHTML = svgString(skin === 'bolly_base' ? 'bolly_base' : skin, 'idle'); fabAnim.dataset.bollySkin = skin; }
    d.documentElement.dataset.bollySkin = skin;
    try { root.dispatchEvent(new CustomEvent('beagu:bolly-skin-applied', { detail: { id: skin } })); } catch (_) {}
  }
  root.BeaguBollySkins = Object.freeze({
    EXPRESSIONS: EXPRESSIONS, SKINS: SKINS, byId: byId, current: current, setSkin: setSkin,
    svgString: svgString, svg: svg, applyToDocument: applyToDocument, expressionFromFace: expressionFromFace
  });
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { applyToDocument(); });
    else applyToDocument();
    try { root.dispatchEvent(new Event('beagu:bolly-skins-ready')); } catch (_) {}
  }
})(typeof window !== 'undefined' ? window : globalThis);
