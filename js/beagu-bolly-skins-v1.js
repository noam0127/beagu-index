/* v2.02.37g · 볼리 캐릭터 스킨 4종 + 표정 5종 (기본 볼리 포함 모든 볼리에 기본 적용)
 * - 스킨(외형)만 상품이다(표정은 상품이 아니라 기본 세팅).
 * - 가격·보유·적용의 권위는 서버(store_items_v1 kind='bolly_skin' · beagu-level-api)다.
 *   이 파일은 미리보기 SVG와 브라우저 표시(적용된 스킨 id)만 다룬다. 로그인 전/서버 준비 전에는 기본 볼리.
 * - 적용한 스킨은 홈·기본대화(#bolly-avatar), AI대화, 미니볼리 위젯(#beaguBwFab .beagu-bw-anim),
 *   배구 토스 게임(BeaguBollyToss)이 같은 값을 읽어 그린다.
 * - v2.02.38p(로컬 배치 45차 · 석담님 2026-12-30): 안경은 우측 하단 위젯 볼리 전용(스킨·본문·스토어 미리보기에는 없다).
 *   노트북은 '생각 중(thinking)'일 때만 — 왼쪽 앞에 비스듬히(3/4 원근) 놓인 입체 노트북(은색 뚜껑 뒷면 + 배구공 로고
 *   + 오른쪽 키보드 덱·옆면 두께·바닥 그림자). 위젯 FAB/머리 아바타는 widgetSvgString()(안경 + 노트북 요소 포함)으로 그린다.
 */
(function (root) {
  'use strict';
  if (root.BeaguBollySkins) return;
  var KEY = 'beagu-bolly-skin-v1';
  var EXPRESSIONS = ['idle', 'thinking', 'happy', 'toss', 'comfort'];
  var SKINS = [
    { id: 'bolly_base', name: '기본 볼리', tagline: '크림빛 배구공 볼리 · 무료 기본', price_points: 0, body: ['#fffaf0', '#f7ecd9', '#ecdcc0'], stroke: '#e3d3b4', stitch: '#d9c8a6', blush: '#f4b8c4', accent: 'none', ornament: 'none', glasses: '#2f3a4a' },
    { id: 'bolly_rose', name: '리본 로즈 볼리', tagline: '소프트 핑크 · 미니 리본 · 발그레한 볼', price_points: 60, body: ['#fff5f8', '#ffdfe9', '#f7bfd2'], stroke: '#eeb3c7', stitch: '#e59ab4', blush: '#f28fab', accent: '#d8577f', ornament: 'ribbon', glasses: '#2f3a4a' },
    { id: 'bolly_lavender', name: '라벤더 티타임 볼리', tagline: '파스텔 라벤더 · 진주와 별 반짝임', price_points: 90, body: ['#faf6ff', '#e9dcff', '#d1bbf5'], stroke: '#c6aeea', stitch: '#b394de', blush: '#e6b7e8', accent: '#7a57c2', ornament: 'stars', glasses: '#2f3a4a' },
    { id: 'bolly_sage', name: '세이지 플로럴 볼리', tagline: '차분한 세이지 민트 · 작은 꽃잎과 잎사귀', price_points: 120, body: ['#f5fbf6', '#dcefe1', '#b9dcc6'], stroke: '#a9d1b8', stitch: '#8fbf9f', blush: '#eebfc4', accent: '#4f8c67', ornament: 'floral', glasses: '#2f3a4a' },
    { id: 'bolly_gold', name: '골드 문라이트 볼리', tagline: '크림·샴페인 골드 · 초승달과 반짝임', price_points: 150, body: ['#fffdf5', '#fbefcf', '#efdca4'], stroke: '#e2c97f', stitch: '#d4b561', blush: '#f0c1a6', accent: '#a97f1f', ornament: 'moon', glasses: '#a97f1f' }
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
  // v2.02.37g: 눈높이를 54 로 올려(노트북 뚜껑 윗선 68 살짝 위) 안경까지 온전히 빼꼼히 보이게 했다.
  function eyes(kind) {
    if (kind === 'closed') return '<path d="M38.5 54.5 Q47 60.5 55.5 54.5" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/><path d="M64.5 54.5 Q73 60.5 81.5 54.5" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/>';
    if (kind === 'wink') return '<g class="bolly-eye"><circle cx="47" cy="54" r="4" fill="#4a3f30"/><circle cx="48.6" cy="52.4" r="1.4" fill="#fff"/><path d="M65 55 Q73 47 81 55" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/></g>';
    if (kind === 'wide') return '<g class="bolly-eye"><circle cx="46" cy="53" r="5.2" fill="#4a3f30"/><circle cx="74" cy="53" r="5.2" fill="#4a3f30"/><circle cx="48" cy="51" r="1.6" fill="#fff"/><circle cx="76" cy="51" r="1.6" fill="#fff"/></g>';
    if (kind === 'think') return '<g class="bolly-eye"><circle cx="49" cy="55.4" r="3.8" fill="#4a3f30"/><circle cx="73" cy="55.4" r="3.8" fill="#4a3f30"/></g><path d="M39.5 40 Q46.5 36 53.5 39" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/><path d="M66.5 39 Q73.5 36 80.5 40" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/>';
    return '<g class="bolly-eye"><circle cx="47" cy="54" r="3.8" fill="#4a3f30"/><circle cx="73" cy="54" r="3.8" fill="#4a3f30"/><circle cx="48.4" cy="52.5" r="1.3" fill="#fff"/><circle cx="74.4" cy="52.5" r="1.3" fill="#fff"/></g>';
  }
  // v2.02.37g: 비서 볼리 안경 — 모든 스킨 공통. 금테 스킨(bolly_gold)만 금색 테.
  function glasses(skin) {
    var c = skin.glasses || '#2f3a4a';
    return '<g class="bolly-glasses" fill="none" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="47" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/>' +
      '<circle cx="73" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/>' +
      '<path d="M57.2 54h5.6"/><path d="M36.8 52.3l-4.6-1.7"/><path d="M83.2 52.3l4.6-1.7"/>' +
      '</g>' +
      '<g fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" opacity=".85"><path d="M42.6 50.4l2.3-2.3"/><path d="M68.6 50.4l2.3-2.3"/></g>';
  }
  // v2.02.38p(로컬 배치 45차 · 석담님 IMG_7767): 피클식 입체 노트북 — 왼쪽 앞에 비스듬히(3/4 원근) 놓인 은색 뚜껑 뒷면
  //  (그라데이션 + 은은한 배구공 로고)과 오른쪽 아래로 뻗은 키보드 덱(옆면 두께·바닥 그림자) · 생각 중일 때만 보인다.
  function laptopSvg(lidFill, onClass) {
    return '<g class="bolly-laptop' + (onClass ? ' ' + onClass : '') + '" aria-hidden="true">' +
      '<ellipse cx="54" cy="113.6" rx="42" ry="3.8" fill="#2f3a4a" opacity=".15"/>' +
      '<g class="beagu-bw-laptop-inner bolly-laptop-inner">' +
      '<path d="M75.2 98.6 L103.6 100.6 Q107.4 100.9 108.4 104 L109.4 106.8 Q110.1 109.4 107.4 109.6 L80.6 110.2 Q78 110.2 77 107.6 L72.2 100.6 Z" fill="#eef1f6" stroke="#46566e" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<g fill="none" stroke="#7d8ca2" stroke-width="1.4" stroke-linecap="round">' +
      '<path class="beagu-bw-code-line bolly-code-line b1" d="M81.4 102.2 L98 103.3"/>' +
      '<path class="beagu-bw-code-line bolly-code-line b2" d="M82.6 104.6 L100 105.2"/>' +
      '<path class="beagu-bw-code-line bolly-code-line b3" d="M83.8 107 L101.6 107.2"/></g>' +
      '<path d="M78.2 108.8 L109 108.2 L110.6 109.9 Q112 111.6 110 112 L84.6 114.2 Q81.8 114.4 80.6 112.2 Z" fill="#b8c2d1" stroke="#46566e" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z" fill="' + lidFill + '" stroke="#46566e" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M18.8 65.2 L69.2 71.3" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M70.5 69 L76.5 100.8" fill="none" stroke="#9aa8bc" stroke-width="2.2" opacity=".6"/>' +
      '<g transform="translate(41 85.5) rotate(-7)" fill="none" stroke="#8c9bb0" opacity=".9">' +
      '<circle r="5.4" stroke-width="1.5"/><path d="M-5 -1.4 Q0 -3.5 5 -1 M-4 -2.4 Q-1 0 -1.4 4.8 M4 2.2 Q1.4 0.2 1.4 -4.6" stroke-width="1.1" opacity=".85"/></g>' +
      '</g></g>';
  }
  function mouth(kind) {
    if (kind === 'big') return '<path d="M50 68 Q60 81 70 68 Q60 72 50 68Z" fill="#4a3f30"/>';
    if (kind === 'o') return '<ellipse cx="60" cy="71.5" rx="5" ry="6" fill="#4a3f30"/>';
    if (kind === 'small') return '<path d="M56 70.5 Q60 72.5 64 70.5" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/>';
    if (kind === 'soft') return '<path d="M52 69.5 Q60 75.5 68 69.5" fill="none" stroke="#4a3f30" stroke-width="2.8" stroke-linecap="round"/>';
    return '<path d="M54 69 Q60 74.5 66 69" fill="none" stroke="#4a3f30" stroke-width="2.8" stroke-linecap="round"/>';
  }
  function ornament(skin) {
    var a = skin.accent;
    if (skin.ornament === 'ribbon') return '<path d="M60 12 Q46 2 38 12 Q46 18 60 18 Q74 18 82 12 Q74 2 60 12Z" fill="' + a + '" opacity=".9"/><circle cx="60" cy="16" r="4" fill="' + a + '"/>';
    if (skin.ornament === 'stars') return '<path d="M22 24 l3 6 6 1 -4.5 4.5 1 6-5.5-3-5.5 3 1-6L13 31l6-1z" fill="' + a + '" opacity=".85"/><path d="M98 30 l2.4 5 5 .8 -3.6 3.6 .8 5-4.6-2.4-4.6 2.4 .8-5-3.6-3.6 5-.8z" fill="' + a + '" opacity=".8"/><circle cx="96" cy="18" r="3" fill="' + a + '" opacity=".7"/>';
    if (skin.ornament === 'floral') return '<g fill="' + a + '" opacity=".85"><circle cx="25" cy="26" r="4"/><circle cx="32" cy="21" r="3"/><circle cx="29" cy="33" r="2.6"/><circle cx="95" cy="35" r="3.6"/><circle cx="89" cy="41" r="2.5"/><circle cx="98" cy="44" r="2"/></g><path d="M21 46 Q28 39 36 43" fill="none" stroke="' + a + '" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>';
    if (skin.ornament === 'moon') return '<path d="M92 20 A12 12 0 1 0 104 36 A9.5 9.5 0 1 1 92 20Z" fill="' + a + '" opacity=".9"/><circle cx="21" cy="44" r="2.2" fill="' + a + '"/><circle cx="30" cy="24" r="1.4" fill="' + a + '"/>';
    return '';
  }
  // opts: { glasses: true → 위젯 전용 안경, laptop: 'always' | 'thinking'(기본) | 'never' }
  //  · 기본(스킨·본문·스토어 미리보기): 안경 없음, 노트북은 thinking 표정일 때만(bolly-laptop--on 으로 표시).
  //  · 위젯 FAB(widgetSvgString): 안경 + 노트북 요소를 항상 넣되 CSS 로 is-thinking 일 때만 노트북을 보여 준다.
  function svgString(skinId, expression, opts) {
    var s = byId(skinId), ex = EXPR[expression] || EXPR.idle;
    var o = opts || {};
    var expr = expression || 'idle';
    var showGlasses = o.glasses === true;
    var laptopMode = o.laptop || 'thinking';
    var useLaptop = laptopMode === 'always' || (laptopMode === 'thinking' && expr === 'thinking');
    var laptopOn = useLaptop && laptopMode === 'thinking' && expr === 'thinking' ? 'bolly-laptop--on' : '';
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="bs-' + s.id + '" cx="38%" cy="30%" r="80%"><stop offset="0%" stop-color="' + s.body[0] + '"/><stop offset="55%" stop-color="' + s.body[1] + '"/><stop offset="100%" stop-color="' + s.body[2] + '"/></radialGradient>' +
      '<linearGradient id="bs-lid-' + s.id + '" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0%" stop-color="#f6f8fb"/><stop offset="45%" stop-color="#dbe1ea"/><stop offset="100%" stop-color="#aeb9c9"/></linearGradient></defs>' +
      '<circle cx="60" cy="60" r="52" fill="url(#bs-' + s.id + ')"/>' +
      '<path d="M12 42 Q46 58 42 114" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M46 8 Q64 34 108 28" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<ellipse cx="40" cy="34" rx="17" ry="10" fill="#ffffff" opacity=".55" transform="rotate(-24 40 34)"/>' +
      '<circle cx="60" cy="60" r="52" fill="none" stroke="' + s.stroke + '" stroke-width="2"/>' +
      '<ellipse cx="32" cy="61" rx="5.4" ry="3.6" fill="' + s.blush + '" opacity=".8"/>' +
      '<ellipse cx="88" cy="61" rx="5.4" ry="3.6" fill="' + s.blush + '" opacity=".8"/>' +
      eyes(ex.eye) + (showGlasses ? glasses(s) : '') + ' ' + mouth(ex.mouth) +
      ornament(s) + (useLaptop ? laptopSvg('url(#bs-lid-' + s.id + ')', laptopOn) : '') + '</svg>';
  }
  function widgetSvgString(skinId, expression) {
    return svgString(skinId, expression || 'idle', { glasses: true, laptop: 'always' });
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
    // v2.02.38p(로컬 배치 45차): 위젯 FAB(우측 하단 위젯 볼리)만 안경을 쓰고, 노트북 요소는 is-thinking 일 때만 CSS 로 보인다.
    if (fabAnim) { fabAnim.innerHTML = widgetSvgString(skin === 'bolly_base' ? 'bolly_base' : skin, 'idle'); fabAnim.dataset.bollySkin = skin; }
    d.documentElement.dataset.bollySkin = skin;
    try { root.dispatchEvent(new CustomEvent('beagu:bolly-skin-applied', { detail: { id: skin } })); } catch (_) {}
  }
  root.BeaguBollySkins = Object.freeze({
    EXPRESSIONS: EXPRESSIONS, SKINS: SKINS, byId: byId, current: current, setSkin: setSkin,
    svgString: svgString, widgetSvgString: widgetSvgString, glasses: glasses, svg: svg, applyToDocument: applyToDocument, expressionFromFace: expressionFromFace
  });
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { applyToDocument(); });
    else applyToDocument();
    try { root.dispatchEvent(new Event('beagu-bolly-skins-ready')); } catch (_) {}
  }
})(typeof window !== 'undefined' ? window : globalThis);
