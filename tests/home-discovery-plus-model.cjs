'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const plus=require('../js/beagu-home-discovery-plus-v1.js');
const base='https://baeguindex.com/index.html';
// Public index only: reports, newest first, same-site links; QA and
// off-site or malformed entries never surface.
const payload={items:[
 {category:'qa',title:'왜 이름이 배구지수인가요?',url:'https://baeguindex.com/faq.html?article=q001',published_at:'2026-12-02'},
 {category:'report',title:'오래된 리포트',url:'https://baeguindex.com/culture-reports.html?article=r001',published_at:'2026-11-01'},
 {category:'report',title:'새 리포트',url:'https://baeguindex.com/culture-reports.html?article=r002',published_at:'2026-12-01'},
 {category:'report',title:'외부 글',url:'https://example.com/secret',published_at:'2026-12-03'},
 {category:'report',title:'',url:'https://baeguindex.com/culture-reports.html?article=r003',published_at:'2026-12-04'}
]};
const reports=plus.reportItems(payload,base);
assert.deepEqual(reports.map(r=>r.title),['새 리포트','오래된 리포트']);
assert.equal(reports[0].href,'culture-reports.html?article=r002');
assert.equal(plus.publicHref('javascript:alert(1)',base),null);
const magazine=JSON.parse(fs.readFileSync('data/culture-magazine-v1.json','utf8'));
const live=plus.reportItems(JSON.parse(fs.readFileSync('publications/human/index.json','utf8')),base,magazine);
assert.ok(live.length>=10,'public index provides at least ten reports');
assert.ok(live.slice(0,10).every(r=>r.href.startsWith('culture-reports.html?article=')));
// Feed cards must match the articles: same title and canonical link as the
// article file, the article's own teaser as the description, featured first.
assert.deepEqual(live.slice(0,5).map(r=>r.slug),magazine.featured);
for(const r of live){
 const article=JSON.parse(fs.readFileSync('publications/human/'+r.slug+'.json','utf8'));
 assert.equal(r.title,article.title,r.slug+' title matches article');
 assert.equal('https://baeguindex.com/'+r.href,article.canonical_url,r.slug+' link matches article');
 assert.equal(r.description,magazine.teasers[r.slug],r.slug+' description is the article teaser');
 assert.ok(r.description.length>10,r.slug+' teaser present');
}
const menus=plus.menuItems([
 {title:'검색',href:'index.html',current:true},
 {title:'교직문화 리포트',href:'culture-reports.html'},
 {title:'플레이',href:'games.html'},
 {title:'',href:'about.html'}
]);
assert.equal(menus.length,3);
assert.match(menus[1].description,/실전 가이드/);
// Confirmed-search matching covers menu, game and report titles only.
assert.deepEqual(plus.searchMatches('교직문화 리포트',menus,reports).map(m=>m.title),
 ['교직문화 리포트'],'exact menu title ranks first');
assert.ok(plus.searchMatches('리포트',menus,reports).some(m=>m.kind==='교직문화 리포트'));
assert.ok(plus.searchMatches('선생님배구',menus,reports).some(m=>m.title==='선생님배구 1.0'));
assert.ok(plus.searchMatches('험난한',menus,reports).some(m=>m.title==='험난한 교직생활'));
assert.deepEqual(plus.searchMatches('없는검색어',menus,reports),[]);
assert.deepEqual(plus.searchMatches('  ',menus,reports),[]);
// Menu/game recommendations: school-exploration editorial form, shuffled,
// with random feed slots that are never the very top.
const exploration=plus.explorationItems(menus);
assert.ok(exploration.some(i=>i.group==='menu'&&i.href==='culture-reports.html'));
assert.equal(exploration.filter(i=>i.group==='game').length,2);
assert.ok(exploration.every(i=>i.kind.startsWith('배구지수 · ')&&i.title.endsWith('?')&&i.cta&&i.description));
const compare=plus.explorationItems([{title:'학교비교',href:'statistics.html',description:'학교를 나란히 놓고 비교해 보세요.'}])[0];
assert.deepEqual([compare.kind,compare.title,compare.cta],
 ['배구지수 · 학교 탐색','두 학교를 나란히 놓고 볼까요?','학교 비교하기']);
assert.deepEqual(plus.shuffled([1,2,3,4],()=>0),[2,3,4,1],'deterministic shuffle');
assert.deepEqual([...plus.shuffled([1,2,3,4])].sort(),[1,2,3,4],'shuffle keeps every item');
for(const random of [()=>0,()=>0.999999]){
 const slots=plus.placementSlots(random);
 assert.ok(slots.menuAfter>=3&&slots.menuAfter<=7,JSON.stringify(slots));
 assert.ok(slots.gameAfter>slots.menuAfter&&slots.gameAfter<=15,JSON.stringify(slots));
 assert.ok(slots.rowAfter>=1&&slots.rowAfter<=3,JSON.stringify(slots));
 assert.ok(slots.reportAfter>slots.gameAfter&&slots.reportAfter<=23,JSON.stringify(slots));
 assert.ok(slots.reportRowAfter>slots.rowAfter&&slots.reportRowAfter<=6,JSON.stringify(slots));
}
const guideCard=plus.explorationItems([{title:'가이드',href:'guide.html',description:'9편으로 정리한 실전 사용 가이드예요.'}])[0];
assert.deepEqual([guideCard.kind,guideCard.title,guideCard.cta],['배구지수 · 가이드','배구지수, 어디부터 눌러야 할까요?','가이드 모아 보기']);
console.log('HOME DISCOVERY PLUS MODEL PASS: public reports only, menu notes, confirmed-search title matching, exploration-form menu/game recommendations and report row with random feed slots, none fixed at the top');
