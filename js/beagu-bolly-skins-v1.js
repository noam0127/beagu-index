/* v2.02.37g · 볼리 캐릭터 스킨 4종 + 표정 5종 (기본 볼리 포함 모든 볼리에 기본 적용)
 * - 스킨(외형)만 상품이다(표정은 상품이 아니라 기본 세팅).
 * - 가격·보유·적용의 권위는 서버(store_items_v1 kind='bolly_skin' · beagu-level-api)다.
 *   이 파일은 미리보기 SVG와 브라우저 표시(적용된 스킨 id)만 다룬다. 로그인 전/서버 준비 전에는 기본 볼리.
 * - 적용한 스킨은 홈·기본대화(#bolly-avatar), AI대화, 미니볼리 위젯(#beaguBwFab .beagu-bw-anim),
 *   배구 토스 게임(BeaguBollyToss)이 같은 값을 읽어 그린다.
 * - v2.02.38p(로컬 배치 45차 · 석담님 2026-12-30): 안경은 우측 하단 위젯 볼리 전용(스킨·본문·스토어 미리보기에는 없다).
 *   노트북은 '생각 중(thinking)'일 때만 — 뚜껑(화면 뒷판)과 받침(키보드 덱)이 경첩에서 한 덩어리로 이어진 은색 노트북
 *   (배구공 로고 + 키 줄 3개 + 앞·옆 두께 + 바닥 그림자). 위젯 FAB/머리 아바타는 widgetSvgString()(안경 + 노트북 요소 포함)으로 그린다.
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
    if (kind === 'wink') return '<g class="bolly-eye"><circle class="bolly-pupil" cx="47" cy="54" r="4" fill="#4a3f30"/><circle class="bolly-glint" cx="48.6" cy="52.4" r="1.4" fill="#fff"/><path d="M65 55 Q73 47 81 55" fill="none" stroke="#4a3f30" stroke-width="3.4" stroke-linecap="round"/></g>';
    if (kind === 'wide') return '<g class="bolly-eye"><circle class="bolly-pupil" cx="46" cy="53" r="5.2" fill="#4a3f30"/><circle class="bolly-pupil" cx="74" cy="53" r="5.2" fill="#4a3f30"/><circle class="bolly-glint" cx="48" cy="51" r="1.6" fill="#fff"/><circle class="bolly-glint" cx="76" cy="51" r="1.6" fill="#fff"/></g>';
    if (kind === 'think') return '<g class="bolly-eye"><circle cx="44.4" cy="57.0" r="3.5" fill="#4a3f30"/><circle cx="70.4" cy="57.3" r="3.5" fill="#4a3f30"/><circle cx="43.0" cy="55.7" r="1.15" fill="#fff"/><circle cx="69.0" cy="56.0" r="1.15" fill="#fff"/></g><path d="M38.6 40.8 Q45.6 37.0 52.6 39.6" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/><path d="M65.8 39.8 Q72.8 36.6 79.8 40.4" fill="none" stroke="#4a3f30" stroke-width="2.6" stroke-linecap="round"/>';
    return '<g class="bolly-eye"><circle class="bolly-pupil" cx="47" cy="54" r="3.8" fill="#4a3f30"/><circle class="bolly-pupil" cx="73" cy="54" r="3.8" fill="#4a3f30"/><circle class="bolly-glint" cx="48.4" cy="52.5" r="1.3" fill="#fff"/><circle class="bolly-glint" cx="74.4" cy="52.5" r="1.3" fill="#fff"/></g>';
  }
  // v2.02.37g: 비서 볼리 안경 — 모든 스킨 공통. 금테 스킨(bolly_gold)만 금색 테.
  function glasses(skin) {
    var c = skin.glasses || '#2f3a4a';
    return '<g class="bolly-glasses" fill="none" stroke="' + c + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="47" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/>' +
      '<circle cx="73" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/>' +
      '<path d="M57.2 54h5.6"/><path d="M36.8 52.3l-4.6-1.7"/><path d="M83.2 52.3l4.6-1.7"/>' +
      '</g>' +
      '<g class="bolly-glasses-glint" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" opacity=".85"><path d="M42.6 50.4l2.3-2.3"/><path d="M68.6 50.4l2.3-2.3"/></g>';
  }
  // v2.02.43(로컬 배치 47차 · 2026-12-31 석담님 IMG_7767): 피클 노트북과 같은 3/4 은색 알루미늄 노트북 — 밝은 매트 은색 뚜껑(사다리꼴 원근)
  //  · 뚜껑 가운데 동그라미 로고 하나 · 짙은 경첩 · 오른쪽 아래로 비스듬히 뻗은 얇은 받침(어두운 키보드 웨지 + 은색 테두리) · 접지 그림자·뚜껑 그늘·화면 반사광.
  //  · 생각 중(thinking)일 때만 보이고, 그때 eyes('think')·안경은 좌측 하단 노트북을 향한다.
  function laptopSvg(lidFill, onClass) {
    return '<g class="bolly-laptop' + (onClass ? ' ' + onClass : '') + '" aria-hidden="true">' +
      '<ellipse cx="44" cy="62.4" rx="26" ry="5.6" fill="#ffffff" opacity="0.26"/><ellipse cx="46" cy="63.4" rx="17" ry="3.4" fill="#ffffff" opacity="0.24"/><polygon points="71.0,68.6 74.5,103.3 76.7,102.7 73.8,68.4" fill="#3a2c1c" opacity="0.1"/><polygon points="74.5,103.3 98.3,91.7 99.0,93.7 75.0,105.3" fill="#3a2c1c" opacity="0.1"/><polygon points="74.5,103.3 98.3,91.7 99.8,95.9 75.5,107.5" fill="#3a2c1c" opacity="0.07"/><g class="bolly-laptop-inner"><path d="M15.8 95.4 Q14.4 95.2 15.7 94.7 L36.9 86.2 Q38.2 85.7 39.6 85.9 L96.9 93.6 Q98.3 93.7 97.0 94.3 L75.8 102.8 Q74.5 103.3 73.1 103.1 Z" fill="#bcc1c9" stroke="#7c8390" stroke-width="1.2" stroke-linejoin="round"/><path d="M16.4 94.3 Q14.4 95.2 16.6 95.5 L72.3 103.0 Q74.5 103.3 76.5 102.3 L96.3 92.7 Q98.3 91.7 96.1 91.5 L40.4 84.0 Q38.2 83.7 36.2 84.6 Z" fill="#e8eaee" stroke="#7c8390" stroke-width="1.5" stroke-linejoin="round"/><polygon points="21.9,94.2 67.0,100.2 83.7,92.1 38.6,86.1" fill="#40444b" stroke="#2f3238" stroke-width="0.7" stroke-linejoin="round"/><g fill="none" stroke="#c6cbd4" stroke-width="1.35" stroke-linecap="round"><path class="bolly-code-line b1" d="M74.6 93.7 L78.7 91.8"/><path class="bolly-code-line b2" d="M74.7 94.8 L80.5 92.0"/><path class="bolly-code-line b3" d="M74.9 95.8 L82.3 92.3"/></g><path d="M9.5 66.4 Q9.0 63.6 11.8 63.8 L68.2 68.3 Q71.0 68.6 71.3 71.3 L74.2 100.5 Q74.5 103.3 71.7 102.9 L17.2 95.6 Q14.4 95.2 13.9 92.5 Z" fill="LIDFILL" stroke="#7c8390" stroke-width="1.7" stroke-linejoin="round"/><path d="M13.3 66.0 L69.1 70.5" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/><path d="M57.6 101.0 L74.5 103.3" fill="none" stroke="#54565b" stroke-width="2.2" stroke-linecap="round"/><g transform="translate(42.2 82.7) rotate(-3)" fill="none"><circle r="6.0" stroke="#858b95" stroke-width="1.6"/><path d="M-3.8 -3.6 A5.2 5.2 0 0 1 3.4 -4.1" stroke="#ffffff" stroke-width="1.05" stroke-linecap="round" opacity=".65"/></g></g>'.replace('LIDFILL', lidFill) +
      '</g>';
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
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"' + (laptopOn ? ' class="bolly-thinking-on"' : '') + '>' +
      '<defs><radialGradient id="bs-' + s.id + '" cx="38%" cy="30%" r="80%"><stop offset="0%" stop-color="' + s.body[0] + '"/><stop offset="55%" stop-color="' + s.body[1] + '"/><stop offset="100%" stop-color="' + s.body[2] + '"/></radialGradient>' +
      '<linearGradient id="bs-lid-' + s.id + '" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0%" stop-color="#f1f2f4"/><stop offset="48%" stop-color="#cfd2d7"/><stop offset="100%" stop-color="#9aa0aa"/></linearGradient></defs>' +
      // v2.02.43b(로컬 배치 48차 · 석담님 「작업중에는 볼리크기를 조금 줄여」): 몸통·얼굴·장식은 .bolly-body 한 덩어리 — 생각 중(is-thinking·bolly-thinking-on)일 때만
      //   이 묶음을 86% 로 줄여 오른쪽 위로 살짝 후퇴시키고, 노트북(.bolly-laptop)은 묶음 밖에 두어 크기 그대로 앞에 남긴다(노트북=앞, 볼리=뒤).
      '<g class="bolly-body">' +
      '<circle cx="60" cy="60" r="52" fill="url(#bs-' + s.id + ')"/>' +
      '<path d="M12 42 Q46 58 42 114" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M46 8 Q64 34 108 28" fill="none" stroke="' + s.stitch + '" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>' +
      '<ellipse cx="40" cy="34" rx="17" ry="10" fill="#ffffff" opacity=".55" transform="rotate(-24 40 34)"/>' +
      '<circle cx="60" cy="60" r="52" fill="none" stroke="' + s.stroke + '" stroke-width="2"/>' +
      '<ellipse cx="32" cy="61" rx="5.4" ry="3.6" fill="' + s.blush + '" opacity=".8"/>' +
      '<ellipse cx="88" cy="61" rx="5.4" ry="3.6" fill="' + s.blush + '" opacity=".8"/>' +
      eyes(ex.eye) + (showGlasses ? glasses(s) : '') + ' ' + mouth(ex.mouth) +
      ornament(s) + '</g>' + (useLaptop ? laptopSvg('url(#bs-lid-' + s.id + ')', laptopOn) : '') + '</svg>';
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
    // v2.02.43b: 기본 인라인 아바타는 #bolly-face 가 직접 자식이지만, 스킨 조각처럼 몸통이 <g class="bolly-body"> 로 감싸져도 찾도록 querySelector 를 먼저 쓴다.
    if (typeof svgEl.querySelector === 'function') st.use = svgEl.querySelector('#bolly-face');
    for (var i = 0; !st.use && i < st.base.length; i++) {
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
