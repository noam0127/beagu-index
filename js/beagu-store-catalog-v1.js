/* v2.02.37g · 배구지수 스토어 카탈로그(회원증 디자인 4종 미리보기·PNG 색상 · 전자책 자리 · 볼리 스킨 4종)
 * - 가격·보유·적용 여부의 권위는 서버(DB beagu_private.store_items_v1 · beagu-level-api)다.
 * - 이 파일은 미리보기 그림과 PNG 저장 색상, 화면 진열 순서(가격 내림차순)만 담는다.
 * - 골든 마스터는 출시하지 않는다(석담님 지시): 회원증 디자인 4종만 진열한다.
 */
(function (root) {
  'use strict';
  var designs = [
    {
      id: 'card_champion',
      name: '챔피언 에디션',
      tagline: '프리미엄 스페셜 에디션 · 가장 빛나는 회원증',
      price_points: 150,
      png: { bg: ['#1a1230', '#8c6414'], accent: '#ffe08a', text: '#fff6dc', sub: '#e9d49a', ink: '#2a1f09' },
      preview: { level: 'Lv.2', balls: '240개' }
    },
    {
      id: 'card_neon_smash',
      name: '네온 스매시',
      tagline: '네온 스트라이프가 흐르는 코트 스타일',
      price_points: 120,
      png: { bg: ['#0b0b26', '#4c1687'], accent: '#7df9ff', text: '#eafcff', sub: '#b7eefc', ink: '#16062b' },
      // v2.02.31a: 네온 스매시는 Lv.3(경험치 400 EXP)부터 구매·적용할 수 있다(서버 LEVEL3_REQUIRED 게이트).
      preview: { level: 'Lv.3', balls: '210개' }
    },
    {
      id: 'card_court_classic',
      name: '코트 클래식',
      tagline: '초록 코트의 정석, 클래식 회원증',
      price_points: 90,
      png: { bg: ['#0f3b2a', '#2f8a57'], accent: '#d9f2c7', text: '#f3fff0', sub: '#d2eccb', ink: '#0b2a1d' },
      preview: { level: 'Lv.1', balls: '120개' }
    },
    {
      id: 'card_sky_court',
      name: '스카이 코트',
      tagline: '맑은 하늘빛 데일리 회원증',
      price_points: 60,
      png: { bg: ['#e8f6ff', '#6ebdf7'], accent: '#0b2f53', text: '#0e2a44', sub: '#1f4468', ink: '#e8f6ff' },
      preview: { level: 'Lv.1', balls: '100개' }
    }
  ];
  var ebooks = [
    { id: 'ebook-school-choice', title: '학교선택 실전가이드북', price: '10,000원' },
    { id: 'ebook-baegu-thoughts', title: '배구지수의 생각', price: '20,000원' },
    { id: 'ebook-culture-report', title: '17개 시·도 교직문화 분석 보고서', price: '30,000원' },
    { id: 'ebook-school-choice-law', title: '선생님들이 선택하는 학교가 되는 법', price: '10,000원' }
  ];
  // v2.02.28 볼리 캐릭터 스킨 4종(외형 상품 · 표정은 상품 아님) — 회원증 디자인과 같은 가격대(60/90/120/150).
  var bollySkins = (root.BeaguBollySkins && root.BeaguBollySkins.SKINS ? root.BeaguBollySkins.SKINS : [
    { id: 'bolly_base', name: '기본 볼리', tagline: '크림빛 배구공 볼리 · 무료 기본', price_points: 0 },
    { id: 'bolly_rose', name: '리본 로즈 볼리', tagline: '소프트 핑크 · 미니 리본 · 발그레한 볼', price_points: 60 },
    { id: 'bolly_lavender', name: '라벤더 티타임 볼리', tagline: '파스텔 라벤더 · 진주와 별 반짝임', price_points: 90 },
    { id: 'bolly_sage', name: '세이지 플로럴 볼리', tagline: '차분한 세이지 민트 · 작은 꽃잎과 잎사귀', price_points: 120 },
    { id: 'bolly_gold', name: '골드 문라이트 볼리', tagline: '크림·샴페인 골드 · 초승달과 우아한 안경', price_points: 150 }
  ]).filter(function (x) { return x && x.id; }).map(function (x) { return { id: x.id, name: x.name, tagline: x.tagline, price_points: x.price_points }; });
  // v2.02.33b(로컬 배치 33차) 신규 스토어 3종 — 가격·보유·적용의 권위는 서버(store_items_v1).
  //  ① 비교 칸 확장권(공용 · 2→5칸 · 1칸 80개 · 최대 3회)  ② 볼리 질문권(보관형 · +5회 · 30개)
  //  ③ 피드카드 은은한 꾸미기 3종(7일 · 50/50/80개) — 2차 은은한 시안(card-deco-preview-subtle.png) 기준.
  var compareSlot = { id: 'compare_slot', kind: 'compare_slot', name: '비교 칸 확장권', tagline: '학교·지역 비교 공용 · +1칸씩 최대 5칸', price_points: 80, max_unlocks: 3 };
  var questionTicket = { id: 'question_ticket', kind: 'question_ticket', name: '볼리 질문권', tagline: '보관 후 사용 · 오늘 볼리 질문 한도 +5회', price_points: 30, bonus: 5 };
  var feedDecos = [
    { id: 'feed_deco_ribbon', kind: 'feed_card_deco', name: '은은한 리본', tagline: '모두의 피드 카드 모서리에 얇은 새틴 리본 · 7일', price_points: 50, days: 7, previewTitle: '은은한 리본' },
    { id: 'feed_deco_sparkle', kind: 'feed_card_deco', name: '은은한 반짝임', tagline: '작은 별 포인트와 미세한 빛 결 테두리 · 7일', price_points: 50, days: 7, previewTitle: '은은한 반짝임' },
    { id: 'feed_deco_gold', kind: 'feed_card_deco', name: '은은한 샴페인 골드', tagline: '리본과 빛 결을 함께 · 모두의 피드 7일', price_points: 80, days: 7, previewTitle: '은은한 샴페인 골드' }
  ];
  function feedDeco(id) { for (var i = 0; i < feedDecos.length; i++) if (feedDecos[i].id === id) return feedDecos[i]; return null; }
  function sortedBollySkins() { return bollySkins.slice().sort(function (a, b) { return b.price_points - a.price_points; }); }
  function bollySkin(id) { for (var i = 0; i < bollySkins.length; i++) if (bollySkins[i].id === id) return bollySkins[i]; return null; }
  var byId = {};
  designs.forEach(function (d) { byId[d.id] = d; });
  function design(id) { return (typeof id === 'string' && byId[id]) ? byId[id] : null; }
  function sortedDesigns() {
    return designs.slice().sort(function (a, b) { return b.price_points - a.price_points; });
  }
  // 기본 디자인(구매 없이 쓰는 기존 회원증) PNG 색상 — Lv.1은 파랑, Lv.2는 먹빛 금테.
  function defaultPng(level) {
    var premium = Number(level) >= 2;
    return {
      bg: premium ? ['#13273e', '#304767'] : ['#17305a', '#2b62b3'],
      accent: '#ffe09a', text: '#ffffff', sub: '#ffffffcc', ink: premium ? '#13273e' : '#17305a',
      name: '기본 디자인'
    };
  }
  root.BeaguStoreCatalog = Object.freeze({
    version: 'v2.02.37g',
    designs: designs,
    sortedDesigns: sortedDesigns,
    design: design,
    bollySkins: bollySkins,
    sortedBollySkins: sortedBollySkins,
    bollySkin: bollySkin,
    compareSlot: compareSlot,
    questionTicket: questionTicket,
    feedDecos: feedDecos,
    feedDeco: feedDeco,
    ebooks: ebooks,
    defaultPng: defaultPng
  });
})(typeof window !== 'undefined' ? window : null);
