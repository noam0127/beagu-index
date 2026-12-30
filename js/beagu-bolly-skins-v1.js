/* v2.02.37g · 볼리 캐릭터 스킨 4종 + 표정 5종 (기본 볼리 포함 모든 볼리에 기본 적용)
 * - 스킨(외형)만 상품이다(표정은 상품이 아니라 기본 세팅).
 * - 가격·보유·적용의 권위는 서버(store_items_v1 kind='bolly_skin' · beagu-level-api)다.
 *   이 파일은 미리보기 SVG와 브라우저 표시(적용된 스킨 id)만 다룬다. 로그인 전/서버 준비 전에는 기본 볼리.
 * - 적용한 스킨은 홈·기본대화(#bolly-avatar), AI대화, 미니볼리 위젯(#beaguBwFab .beagu-bw-anim),
 *   배구 토스 게임(BeaguBollyToss)이 같은 값을 읽어 그린다.
 * - v2.02.37g(석담님 2026-12-30): 비서 볼리 — 모든 스킨·표정에 둥근 안경, 노트북은 피클식 구도
 *   (노트북 뒤에 몸을 살짝 숨기고 눈만 빼꼼히 내밀고 노트북을 내려다본다 · 은색 뚜껑 뒷면 + 오른쪽 키보드 덱).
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
    { id: 'bolly_gold', name: '골드 문라이트 볼리', tagline: '크림·샴페인 골드 · 초승달과 우아한 안경', price_points: 150, body: ['#fffdf5', '#fbefcf', '#efdca4'], stroke: '#e2c97f', stitch: '#d4b561', blush: '#f0c1a6', accent: '#a97f1f', ornament: 'moon', glasses: '#a97f1f' }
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
  // v2.02.37g(석담님 2026-12-30 IMG_7767): 피클식 노트북 — 은색 뚜껑 뒷면이 보이고 오른쪽으로 키보드 덱이 살짝 보인다.
  //  노트북이 볼리 몸 앞을 가려, 뚜껑 윗선(68) 위로 눈·안경만 빼꼼히 내민다. 키보드 줄(.bolly-code-line)은 생각 중에 깜빡인다.
  function laptopSvg(lidFill, wrap) {
    var body = '<g class="beagu-bw-laptop-inner bolly-laptop-inner"><g transform="rotate(3 60 90)">' +
        '<path d="M89 80.5 L104.4 88.7 Q106.3 89.7 105.7 91.7 L101.6 101.2 Q100.6 103.2 98.4 103.2 L89 103.2 Z" fill="#e9edf3" stroke="#4a5b74" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<g fill="none" stroke="#7d8ca2" stroke-width="1.5" stroke-linecap="round">' +
          '<path class="beagu-bw-code-line bolly-code-line b1" d="M96 88.4 l7 3.1"/>' +
          '<path class="beagu-bw-code-line bolly-code-line b2" d="M95.4 91.9 l7.6 3.4"/>' +
          '<path class="beagu-bw-code-line bolly-code-line b3" d="M94.8 95.4 l7.8 3.5"/>' +
        '</g>' +
        '<path d="M33.5 68H86.5Q91.4 68 91.9 72.9L94.6 97.4Q95.1 102.4 90.1 102.4H29.9Q24.9 102.4 25.4 97.4L28.1 72.9Q28.6 68 33.5 68Z" fill="' + lidFill + '" stroke="#4a5b74" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M34.4 71.8H85.6" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity=".85"/>' +
        '<ellipse cx="60" cy="84.6" rx="6.4" ry="3.6" fill="none" stroke="#8c9bb0" stroke-width="1.8"/>' +
        '<path d="M24 102.4H101Q104.6 102.4 105.4 106.4L106.4 109.6Q107.2 113 103 113H17Q12.8 113 13.6 109.6L14.6 106.4Q15.4 102.4 19 102.4Z" fill="#f5f7fa" stroke="#4a5b74" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M52 102.4H68V104.2Q68 106.4 65.8 106.4H54.2Q52 106.4 52 104.2Z" fill="#8c9bb0"/>' +
      '</g></g>';
    if (wrap) body = '<g transform="' + wrap + '">' + body + '</g>';
    return '<g class="bolly-laptop" aria-hidden="true">' +
      '<ellipse cx="60" cy="115.6" rx="33" ry="3" fill="#2f3a4a" opacity=".12"/>' + body + '</g>';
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
  function svgString(skinId, expression) {
    var s = byId(skinId), ex = EXPR[expression] || EXPR.idle;
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="bs-' + s.id + '" cx="38%" cy="30%" r="80%"><stop offset="0%" stop-color="' + s.body[0] + '"/><stop offset="55%" stop-color="' + s.body[1] + '"/><stop offset="100%" stop-color="' + s.body[2] + '"/></radialGradient>' +
      '<linearGradient id="bs-lid-' + s.id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f3f6fa"/><stop offset="55%" stop-color="#d8dee8"/><stop offset="100%" stop-color="#b2bccb"/></linearGradient></defs>' +
      '<circle cx="60" cy="60" r="52" fill="url(#bs-' + s.id + ')"/>' +
      '<path d="M12 42 Q46 58 42 114" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M46 8 Q64 34 108 28" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<ellipse cx="40" cy="34" rx="17" ry="10" fill="#ffffff" opacity=".55" transform="rotate(-24 40 34)"/>' +
      '<circle cx="60" cy="60" r="52" fill="none" stroke="' + s.stroke + '" stroke-width="2"/>' +
      '<ellipse cx="32" cy="61" rx="5.4" ry="3.6" fill="' + s.blush + '" opacity=".8"/>' +
      '<ellipse cx="88" cy="61" rx="5.4" ry="3.6" fill="' + s.blush + '" opacity=".8"/>' +
      eyes(ex.eye) + glasses(s) + ' ' + mouth(ex.mouth) +
      ornament(s) + laptopSvg('url(#bs-lid-' + s.id + ')') + '</svg>';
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
    try { root.dispatchEvent(new Event('beagu-bolly-skins-ready')); } catch (_) {}
  }
})(typeof window !== 'undefined' ? window : globalThis);
