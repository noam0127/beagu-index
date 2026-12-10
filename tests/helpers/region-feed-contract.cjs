'use strict';
const assert=require('node:assert/strict');
// DEV-0628: a page must satisfy either the original contract or the complete
// replacement contract. Do not infer a passing notice test from a missing node.
function assertRegionFeedPage(html,page){
 const allowed=['search.html','search-lv1.html'].includes(page);
 const hasMarkup=html.includes('id="beaguRegionPersonalFeed"');
 const hasScript=/src="js\/region-personal-feed-v1\.js\?v=[^"]+"/.test(html);
 if(!hasMarkup&&!hasScript)return false;
 // Unified home keeps its own notice/home contract; do not bypass it.
 if(page==='index.html'&&html.includes('id="beaguUnifiedDiscovery"')){require('./unified-discovery-contract.cjs').checkHome(html);return false;}
 assert.ok(allowed,page+' region feed is restricted to regional search');
 assert.ok(hasMarkup&&hasScript,page+' replacement markup and script');
 assert.equal((html.match(/id="beaguRegionPersonalFeed"/g)||[]).length,1,page+' single region feed');
 assert.match(html,/styles\/region-personal-feed-v1\.css\?v=[^"]+/);
 assert.match(html,/src="js\/personal-discovery-v1\.js\?v=[^"]+"/);
 for(const id of ['regionPanel','regionSelect','officeSelect','results','pager','beaguRegionQuery'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,page+' '+id);
 for(const attr of ['data-region-feed-grid','data-region-feed-filters','data-region-feed-more','data-region-feed-sentinel','data-region-query','data-region-legacy'])assert.ok(html.includes(attr),page+' '+attr);
 assert.match(html,html.includes('js/region-personal-feed-v1.js?v=20261210-dev0694-r6')?/예: 강릉, 부산 동래, 강원 전체, 대한민국/:/예: 강릉, 부산 동래, 강원 전체, 전국/);
 assert.match(html,/<p data-region-feed-disclaimer>지역 추천은 최근 탐색 기록과 공개 자료에 기반한 참고 정보이며, 지역별 교직문화의 우열을 뜻하지 않습니다\.<\/p>/,page+' visible recommendation interpretation disclaimer');
 assert.doesNotMatch(html,/id="beaguRegionInterest"|src="js\/beagu-region-interest-v1\.js|data-notice-state=|id="beaguHomeNoticeBody"|id="beaguTierNotice"|src="js\/beagu-home-notice-public-v1\.js|class="beagu-common-footer"/);
 assert.match(html,/js\/beagu-regional-stories-v2\.js/);
 return true;
}
module.exports=assertRegionFeedPage;
