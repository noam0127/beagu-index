'use strict';
const assert=require('node:assert/strict');
const deltas=[
  [
    "<div id=\"beaguUnifiedToolbar\" data-home-filter-rail=\"mode\" data-home-navigation=\"single\" role=\"group\" aria-label=\"홈 피드\"><button type=\"button\" data-discovery-mode=\"all\" aria-pressed=\"true\" aria-describedby=\"beaguHomeNavigationHint\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m16.5 7.5-3 6-6 3 3-6Z\"/><path d=\"m16.5 7.5-3 6-3-3Z\" fill=\"currentColor\" stroke=\"none\"/></svg><span>발견</span></button><button type=\"button\" data-discovery-mode=\"school\" aria-pressed=\"false\" aria-describedby=\"beaguHomeNavigationHint\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m3 10 9-7 9 7v11H3ZM9 21v-7h6v7M6 12h.01M18 12h.01\"/><circle cx=\"12\" cy=\"9\" r=\"1\"/></svg><span>학교</span></button><button type=\"button\" data-discovery-mode=\"region\" aria-pressed=\"false\" aria-describedby=\"beaguHomeNavigationHint\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/></svg><span>지역</span></button></div><p id=\"beaguHomeNavigationHint\" class=\"beagu-sr-only\">선택한 메뉴를 다시 누르면 새 추천을 볼 수 있습니다.</p>",
    "<div id=\"beaguUnifiedToolbar\" data-home-filter-rail=\"mode\" role=\"group\" aria-label=\"찾기 유형\"><button type=\"button\" data-discovery-mode=\"all\" aria-pressed=\"true\">전체</button><button type=\"button\" data-discovery-mode=\"school\" aria-pressed=\"false\">학교</button><button type=\"button\" data-discovery-mode=\"region\" aria-pressed=\"false\">지역</button></div>"
  ],
  [
    "<div class=\"unified-discovery-title\"><h2 id=\"beaguUnifiedHeading\">다른 학교 살펴보기</h2></div>",
    "<div class=\"unified-discovery-title\"><h2 id=\"beaguUnifiedHeading\">다른 학교 살펴보기</h2><button id=\"beaguUnifiedRefresh\" class=\"unified-recommendations-refresh\" type=\"button\" aria-label=\"학교·지역 추천 새로고침\" title=\"학교·지역 추천 새로고침\" aria-controls=\"beaguUnifiedCards\" aria-disabled=\"true\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m16.5 7.5-3 6-6 3 3-6Z\"/><path d=\"m16.5 7.5-3 6-3-3Z\" fill=\"currentColor\" stroke=\"none\"/></svg></button></div>"
  ],
  [
    "<div id=\"beaguUnifiedSubfilters\" hidden>",
    "<div id=\"beaguUnifiedSubfilters\">"
  ],
  [
    "<script defer src=\"js/beagu-home-navigation-v1.js?v=20261215-discovery-r5\"></script>",
    "<script defer src=\"js/beagu-quiet-home-v1.js?v=20261214-feed-first-r1\"></script>"
  ],
  [
    "\n<link rel=\"stylesheet\" href=\"styles/beagu-home-navigation-v1.css?v=20261215-discovery-r5\">",
    ""
  ],
  [
    "js/unified-discovery-v1.js?v=20261215-discovery-r5\"",
    "js/unified-discovery-v1.js?v=20261214-recommendation-refresh-r1\""
  ],
  [
    "js/personal-discovery-ui-v1.js?v=20261215-discovery-r5\"",
    "js/personal-discovery-ui-v1.js?v=20261215-compact-feed-r4\""
  ],
  [
    "js/region-personal-feed-v1.js?v=20261215-discovery-r5\"",
    "js/region-personal-feed-v1.js?v=20261215-compact-feed-r2\""
  ],
  [
    "js/beagu-mixed-home-feed-v1.js?v=20261215-discovery-r5\"",
    "js/beagu-mixed-home-feed-v1.js?v=20261215-discovery-r4\""
  ],
  [
    "js/beagu-home-topic-rows-v1.js?v=20261215-discovery-r5\"",
    "js/beagu-home-topic-rows-v1.js?v=20261214-topic-rows-r1\""
  ],
  [
    "styles/beagu-home-topic-rows-v1.css?v=20261215-discovery-r5\"",
    "styles/beagu-home-topic-rows-v1.css?v=20261214-recommendation-refresh-r1\""
  ],
  [
    "styles/beagu-home-feed-card-v1.css?v=20261215-discovery-r5\"",
    "styles/beagu-home-feed-card-v1.css?v=20261215-compact-feed-r3\""
  ]
];
module.exports=function restoreHomeNavigation(h){
 if(!h.includes('data-home-navigation="single"'))return h;
 for(const [next,prior] of deltas){
  assert.equal(h.split(next).length,2,'exact reviewed single-menu home delta: '+next.slice(0,100));
  h=h.replace(next,()=>prior);
 }
 assert.doesNotMatch(h,/beagu-home-navigation-v1|20261215-discovery-r5|data-home-navigation=|beaguHomeNavigationHint/,'no unreviewed navigation delta');
 return h;
};
