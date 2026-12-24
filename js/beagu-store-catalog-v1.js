/* v2.02.01 · 배구지수 스토어 카탈로그(회원증 디자인 4종 미리보기·PNG 색상 · 전자책 자리)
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
      preview: { level: 'Lv.2', balls: '210개' }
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
    version: 'v2.02.01',
    designs: designs,
    sortedDesigns: sortedDesigns,
    design: design,
    ebooks: ebooks,
    defaultPng: defaultPng
  });
})(typeof window !== 'undefined' ? window : null);
